// Lobby Durable Object (single instance, idFromName("lobby")):
// queue, matchmaking, online count, reports and bans, and the labeled AI opponent for quiet hours (bot.ts).
import { DurableObject } from 'cloudflare:workers';
import { AI_DAILY_CAP, AI_RETRY_AFTER_MS, aiAllowed, dueForAi, nextAiCheck } from './bot';
import { H, num, secret, track, trDay, type Env } from './env';
import { FEEDBACK_PER_HOUR, logFeedback, parseFeedback } from './feedback';
import { findMatch, onlineNow, normalizePref, pickTopic, pushRecent, RateWindow, type SeekerInfo } from './matchmaker';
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
  /** Open debates (room id → people in it, start time), reported by the rooms; mirrored in storage under live:<id>. */
  private live: Map<string, { people: number; at: number }> | undefined;
  private recent: number[] | null = null;
  private joinLimits = new Map<string, RateWindow>();
  private feedbackLimits = new Map<string, RateWindow>();
  /** AI debates today: { day (Turkey time), n }. undefined = not loaded from storage yet. */
  private aiCount: { day: string; n: number } | null | undefined;
  /** A failed AI call pauses AI matches until then. */
  private aiDownUntil = 0;
  /** Sockets whose AI room is being set up; a 'leave' meanwhile removes them. */
  private aiPending = new Set<WebSocket>();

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
        return Response.json({ online: await this.online() });
      case '/room-live': {
        // From a Room when its debate starts / ends (src/room.ts). Not reachable from outside: the Worker never forwards it.
        const b = (await req.json()) as { id: string; people: number };
        const live = await this.loadLive();
        const v = { people: b.people === 1 ? 1 : 2, at: Date.now() };
        live.set(b.id, v);
        await this.ctx.storage.put(`live:${b.id}`, v);
        return new Response('ok');
      }
      case '/room-done': {
        const b = (await req.json()) as { id: string };
        (await this.loadLive()).delete(b.id);
        await this.ctx.storage.delete(`live:${b.id}`);
        return new Response('ok');
      }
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
      case '/feedback': {
        const p = parseFeedback(await req.json().catch(() => null));
        if (!p.ok) return Response.json({ err: p.code }, { status: 400 });
        if (!ipHash || !this.allowFeedback(ipHash)) return Response.json({ err: 'rate' }, { status: 429 });
        logFeedback(this.env, this.ctx, { ...p.fb, ts: Date.now(), country, ref });
        track(this.env, this.ctx, 'feedback', ref, country);
        return new Response(null, { status: 204 });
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
      this.aiPending.delete(ws);
      ws.serializeAttachment({ ...att, joined: false });
      return;
    }
    if (m.t !== 'join' || this.aiPending.has(ws)) return;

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
    const ai = await this.aiAvailable();
    send(ws, { t: 'queue', online: await this.online(), ai, aiResting: !ai && !!this.env.AI && !(await this.aiUnderCap()) });
    await this.tryMatch(ws, next);
    await this.scheduleAi();
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    this.aiPending.delete(ws);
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
      track(this.env, this.ctx, 'match', att.ref, att.country);
      track(this.env, this.ctx, 'match', other.att.ref, other.att.country);
    } catch (e) {
      console.error('room init failed', e);
      send(ws, { t: 'busy' });
      send(other.ws, { t: 'busy' });
    }
  }

  // ---------- AI opponent (quiet hours) ----------

  /** The alarm fires when someone in the queue has waited AI_WAIT_MS: give them the AI unless a human is around. */
  async alarm(): Promise<void> {
    for (const s of dueForAi(this.queue(), Date.now())) {
      const now = s.ws.deserializeAttachment() as Attachment | null;
      if (!now?.joined || s.ws.readyState !== WebSocket.OPEN) continue;
      if (!(await this.aiAvailable())) break;
      await this.aiMatch({ ...s, att: now });
    }
    await this.scheduleAi();
  }

  private async loadAiCount(): Promise<{ day: string; n: number } | null> {
    if (this.aiCount === undefined) this.aiCount = (await this.ctx.storage.get<{ day: string; n: number }>('aiCount')) ?? null;
    return this.aiCount;
  }

  private async aiAvailable(): Promise<boolean> {
    if (!this.env.AI || Date.now() < this.aiDownUntil) return false;
    return this.aiUnderCap();
  }

  private async aiUnderCap(): Promise<boolean> {
    return aiAllowed(await this.loadAiCount(), trDay(Date.now()), AI_DAILY_CAP);
  }

  private async scheduleAi(): Promise<void> {
    if (!(await this.aiAvailable())) return;
    const at = nextAiCheck(this.queue(), Date.now());
    if (at === null) return;
    const cur = await this.ctx.storage.getAlarm();
    if (cur === null || cur > at) await this.ctx.storage.setAlarm(at);
  }

  private async aiMatch(s: Seeker): Promise<void> {
    const { ws, att } = s;
    // Out of the queue before any await, like a human match.
    ws.serializeAttachment({ ...att, joined: false });
    this.aiPending.add(ws);
    try {
      const roomId = this.env.ROOM.newUniqueId().toString();
      await this.initRoom(roomId, 'ai', Date.now() + 10_000); // the room fails (503) if the AI does not answer
      if (!this.aiPending.has(ws) || ws.readyState !== WebSocket.OPEN) return; // they left meanwhile; the room expires
      const token = await signRoomToken(secret(this.env), roomId, 0, Date.now() + MATCH_TOKEN_TTL_MS);
      send(ws, { t: 'matched', roomId, token, ai: true });
      const day = trDay(Date.now());
      const c = await this.loadAiCount();
      this.aiCount = { day, n: c && c.day === day ? c.n + 1 : 1 };
      await this.ctx.storage.put('aiCount', this.aiCount);
      track(this.env, this.ctx, 'ai_match', att.ref, att.country);
    } catch (e) {
      console.error('AI match failed', e);
      this.aiDownUntil = Date.now() + AI_RETRY_AFTER_MS;
      if (this.aiPending.has(ws) && ws.readyState === WebSocket.OPEN) {
        // Back in the queue at the same place: they keep waiting for a human.
        ws.serializeAttachment({ ...att, joined: true });
        this.aiPending.delete(ws);
        await this.tryMatch(ws, { ...att, joined: true });
      }
    } finally {
      this.aiPending.delete(ws);
    }
  }

  private async initRoom(roomId: string, mode: 'match' | 'invite' | 'ai', waitUntil: number): Promise<void> {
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

  private async loadLive(): Promise<Map<string, { people: number; at: number }>> {
    if (!this.live) {
      this.live = new Map();
      for (const [k, v] of await this.ctx.storage.list<{ people: number; at: number }>({ prefix: 'live:' })) this.live.set(k.slice(5), v);
    }
    return this.live;
  }

  /** Real count, no padding: queue + people in open debates. */
  private async online(): Promise<number> {
    const now = Date.now();
    const maxAge = num(this.env.DEBATE_SECONDS, 120) * 1000 + 3 * 60_000; // reveal, vote, reconnect grace, margin
    const live = await this.loadLive();
    for (const [id, r] of live) {
      if (now - r.at >= maxAge) {
        live.delete(id);
        await this.ctx.storage.delete(`live:${id}`);
      }
    }
    return onlineNow(this.queue().length, live.values(), now, maxAge);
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

  private allowFeedback(ipHash: string): boolean {
    let w = this.feedbackLimits.get(ipHash);
    if (!w) {
      if (this.feedbackLimits.size > 20_000) this.feedbackLimits.clear();
      w = new RateWindow(FEEDBACK_PER_HOUR, 60 * 60_000);
      this.feedbackLimits.set(ipHash, w);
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
