// Lobby Durable Object (single instance, idFromName("lobby")):
// queue, matchmaking, online count, reports and bans.
import { DurableObject } from 'cloudflare:workers';
import { H, num, secret, track, type Env } from './env';
import { estimateOnline, findMatch, normalizePref, pickTopic, pushRecent, RateWindow, type SeekerInfo } from './matchmaker';
import { LIMITS, sanitizeCountry, signRoomToken } from './moderation';
import type { ClientLobbyMsg, Gender, Pref, ServerMsg } from './protocol';
import { TOPICS } from './topics';

/** Serialized onto each lobby WebSocket so the queue survives hibernation. */
type Attachment = {
  ipHash: string;
  ipHashPrev: string;
  country: string;
  ref: string;
  joined: boolean;
  gender: Gender;
  pref: Pref;
  blocked: string[];
  joinedAt: number;
};

type Seeker = SeekerInfo & { ws: WebSocket; att: Attachment };

const MATCH_TOKEN_TTL_MS = 30_000;
const INVITE_TTL_MS = 10 * 60_000;

function send(ws: WebSocket, m: ServerMsg): void {
  try {
    ws.send(JSON.stringify(m));
  } catch {
    /* socket already gone */
  }
}

export class Lobby extends DurableObject<Env> {
  private sql: SqlStorage;
  private matchTimes: number[] = [];
  private recent: number[] | null = null;
  private joinLimits = new Map<string, RateWindow>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS bans (hash TEXT PRIMARY KEY, until INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS reports (target TEXT NOT NULL, reporter TEXT NOT NULL, ts INTEGER NOT NULL)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS reports_target ON reports (target, ts)`);
    // Keep-alive pings are answered without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // ---------- HTTP entry (called by the Worker / Rooms) ----------

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const ipHash = req.headers.get(H.ipHash) || '';
    const ipHashPrev = req.headers.get(H.ipHashPrev) || '';
    const country = sanitizeCountry(req.headers.get(H.country));
    const ref = req.headers.get(H.ref) || '';

    switch (url.pathname) {
      case '/ws': {
        const pair = new WebSocketPair();
        const [client, server] = [pair[0], pair[1]];
        this.ctx.acceptWebSocket(server);
        const att: Attachment = { ipHash, ipHashPrev, country, ref, joined: false, gender: 'x', pref: 'any', blocked: [], joinedAt: 0 };
        server.serializeAttachment(att);
        const until = this.bannedUntil(ipHash, ipHashPrev);
        if (until) {
          send(server, { t: 'banned', until });
          server.close(4003, 'banned');
        }
        return new Response(null, { status: 101, webSocket: client });
      }
      case '/online':
        return Response.json({ online: this.online() });
      case '/banned':
        return Response.json({ until: this.bannedUntil(ipHash, ipHashPrev) });
      case '/invite': {
        const until = this.bannedUntil(ipHash, ipHashPrev);
        if (until) return Response.json({ t: 'banned', until });
        if (!this.allowJoin(ipHash)) return new Response('rate', { status: 429 });
        const roomId = this.env.ROOM.newUniqueId().toString();
        await this.initRoom(roomId, 'invite', Date.now() + INVITE_TTL_MS);
        const token = await signRoomToken(secret(this.env), roomId, 0, Date.now() + INVITE_TTL_MS);
        track(this.env, this.ctx, 'invite_create', ref, country);
        return Response.json({ roomId, token });
      }
      case '/report': {
        const body = (await req.json()) as { target?: string; reporter?: string };
        if (body.target && body.reporter) this.report(body.target, body.reporter);
        return new Response('ok');
      }
    }
    return new Response('not found', { status: 404 });
  }

  // ---------- WebSocket (hibernation API) ----------

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string' || raw.length > 4096) return;
    let m: ClientLobbyMsg;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    const att = ws.deserializeAttachment() as Attachment;

    if (m.t === 'leave') {
      ws.serializeAttachment({ ...att, joined: false });
      return;
    }
    if (m.t !== 'join') return;

    if (!this.allowJoin(att.ipHash)) {
      send(ws, { t: 'err', code: 'rate' });
      return;
    }
    const until = this.bannedUntil(att.ipHash, att.ipHashPrev);
    if (until) {
      send(ws, { t: 'banned', until });
      ws.close(4003, 'banned');
      return;
    }
    const gender: Gender = m.gender === 'm' || m.gender === 'f' ? m.gender : 'x';
    const pref: Pref = normalizePref(gender, m.pref === 'same' ? 'same' : 'any');
    const blocked = Array.isArray(m.blocked)
      ? m.blocked.filter((b): b is string => typeof b === 'string' && /^[0-9a-f]{32}$/.test(b)).slice(0, 50)
      : [];
    // Re-joining (e.g. relaxing the gender filter) keeps the original place in the queue.
    const joinedAt = att.joined ? att.joinedAt : Date.now();
    const next: Attachment = { ...att, joined: true, gender, pref, blocked, joinedAt };
    ws.serializeAttachment(next);
    if (!att.joined) track(this.env, this.ctx, 'queue_join', att.ref, att.country);
    send(ws, { t: 'queue', online: this.online() });
    await this.tryMatch(ws, next);
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 ? 1000 : code, 'bye');
    } catch {
      /* already closed */
    }
  }

  async webSocketError(): Promise<void> {}

  // ---------- matchmaking ----------

  private queue(): Seeker[] {
    const out: Seeker[] = [];
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const att = ws.deserializeAttachment() as Attachment | null;
      if (!att?.joined) continue;
      out.push({ ...att, ws, att });
    }
    return out;
  }

  private async tryMatch(ws: WebSocket, att: Attachment): Promise<void> {
    const queue = this.queue();
    const me = queue.find((s) => s.ws === ws);
    if (!me) return;
    const other = findMatch(me, queue);
    if (!other) return;

    // Take both out of the queue before any await so nobody else grabs them.
    ws.serializeAttachment({ ...att, joined: false });
    other.ws.serializeAttachment({ ...other.att, joined: false });

    try {
      const roomId = this.env.ROOM.newUniqueId().toString();
      await this.initRoom(roomId, 'match', Date.now() + 10_000);
      const exp = Date.now() + MATCH_TOKEN_TTL_MS;
      const s = secret(this.env);
      // The older seeker gets slot 0; it doesn't matter for roles (random in the room).
      send(other.ws, { t: 'matched', roomId, token: await signRoomToken(s, roomId, 0, exp) });
      send(ws, { t: 'matched', roomId, token: await signRoomToken(s, roomId, 1, exp) });
      this.matchTimes.push(Date.now());
      if (this.matchTimes.length > 5000) this.matchTimes.splice(0, this.matchTimes.length - 5000);
      track(this.env, this.ctx, 'match', att.ref, att.country);
      track(this.env, this.ctx, 'match', other.att.ref, other.att.country);
    } catch (e) {
      console.error('room init failed', e);
      send(ws, { t: 'busy' });
      send(other.ws, { t: 'busy' });
    }
  }

  private async initRoom(roomId: string, mode: 'match' | 'invite', waitUntil: number): Promise<void> {
    this.recent ??= ((await this.ctx.storage.get<number[]>('recentTopics')) ?? []).filter((i) => i < TOPICS.length);
    const idx = pickTopic(TOPICS.length, this.recent);
    this.recent = pushRecent(this.recent, idx, 50);
    await this.ctx.storage.put('recentTopics', this.recent);
    const stub = this.env.ROOM.get(this.env.ROOM.idFromString(roomId));
    const res = await stub.fetch('https://room/init', {
      method: 'POST',
      body: JSON.stringify({ mode, topic: TOPICS[idx]!.text, waitUntil }),
    });
    if (!res.ok) throw new Error(`room init ${res.status}`);
  }

  private online(): number {
    const now = Date.now();
    this.matchTimes = this.matchTimes.filter((t) => now - t < 10 * 60_000);
    return estimateOnline(this.queue().length, this.matchTimes, now, num(this.env.DEBATE_SECONDS, 120) * 1000);
  }

  private allowJoin(ipHash: string): boolean {
    let w = this.joinLimits.get(ipHash);
    if (!w) {
      if (this.joinLimits.size > 20_000) this.joinLimits.clear();
      w = new RateWindow(LIMITS.joinPerMinute, 60_000);
      this.joinLimits.set(ipHash, w);
    }
    return w.hit(Date.now());
  }

  // ---------- moderation ----------

  private bannedUntil(ipHash: string, ipHashPrev: string): number {
    if (!ipHash) return 0;
    const row = this.sql
      .exec<{ until: number }>(`SELECT MAX(until) AS until FROM bans WHERE hash IN (?, ?) AND until > ?`, ipHash, ipHashPrev || ipHash, Date.now())
      .toArray()[0];
    return row?.until ?? 0;
  }

  private report(target: string, reporter: string): void {
    const now = Date.now();
    this.sql.exec(`DELETE FROM reports WHERE ts < ?`, now - LIMITS.reportWindowMs);
    this.sql.exec(`DELETE FROM bans WHERE until < ?`, now);
    this.sql.exec(`INSERT INTO reports (target, reporter, ts) VALUES (?, ?, ?)`, target, reporter, now);
    const n =
      this.sql.exec<{ n: number }>(`SELECT COUNT(DISTINCT reporter) AS n FROM reports WHERE target = ?`, target).toArray()[0]?.n ?? 0;
    if (n < num(this.env.REPORT_BAN_THRESHOLD, 3)) return;

    const until = now + LIMITS.banMs;
    this.sql.exec(`INSERT OR REPLACE INTO bans (hash, until) VALUES (?, ?)`, target, until);
    track(this.env, this.ctx, 'ban', '', '');
    // Kick the banned user out of the queue if they're waiting.
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as Attachment | null;
      if (att && (att.ipHash === target || att.ipHashPrev === target)) {
        send(ws, { t: 'banned', until });
        ws.close(4003, 'banned');
      }
    }
  }
}
