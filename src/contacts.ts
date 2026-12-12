// Contacts Durable Object (single instance, idFromName("contacts")): "Past debates" presence and requests.
//
// - Rooms create a link per human debate (/link): two random keys, one per player, plus the topic. No IP, IP hash,
//   name or other identifier is stored with it. Links expire after 30 days (contactrules.ts LINK_TTL_MS).
// - A page that has past debates opens one WebSocket here and registers its keys ('hello'). That is the whole
//   presence system: the other person is "online" while a page holding the other key of the pair is open.
//   No polling: status is asked for over the open socket, which costs no Worker requests.
// - 'request' asks the other person for a chat or a rematch; nothing starts until they accept. They can decline
//   or block ("don't let them contact me"). Banned users can't send requests. Limits in contactrules.ts.
import { DurableObject } from 'cloudflare:workers';
import {
  canRequest,
  CHAT_SECONDS,
  cleanKeys,
  isKey,
  isKind,
  LINK_TTL_MS,
  liveState,
  REQUEST_TTL_MS,
  REQUESTS_PER_HOUR,
  type PastRequest,
  type RequestKind,
  type RequestState,
} from './contactrules';
import { H, secret, type Env } from './env';
import { pickTopic, RateWindow } from './matchmaker';
import { signRoomToken } from './moderation';
import { newKey } from './presence';
import type { ClientContactsMsg, ContactsMsg } from './protocol';
import { TOPICS } from './topics';

type Attachment = { sid: string; ipHash: string; banned: boolean };
type Link = { id: string; k0: string; k1: string; topic: string; created: number; blk0: number; blk1: number };
type Req = { id: string; link: string; side: number; kind: RequestKind; ts: number; state: RequestState };

const TOKEN_TTL_MS = 30_000;

function send(ws: WebSocket, m: ContactsMsg): void {
  try {
    ws.send(JSON.stringify(m));
  } catch {
    /* gone */
  }
}

export class Contacts extends DurableObject<Env> {
  private sql: SqlStorage;
  private sent = new Map<string, RateWindow>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS links (
      id TEXT PRIMARY KEY, k0 TEXT NOT NULL UNIQUE, k1 TEXT NOT NULL UNIQUE, topic TEXT NOT NULL,
      created INTEGER NOT NULL, blk0 INTEGER NOT NULL DEFAULT 0, blk1 INTEGER NOT NULL DEFAULT 0)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS links_created ON links (created)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS presence (sid TEXT NOT NULL, key TEXT NOT NULL)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS presence_key ON presence (key)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS presence_sid ON presence (sid)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS reqs (
      id TEXT PRIMARY KEY, link TEXT NOT NULL, side INTEGER NOT NULL, kind TEXT NOT NULL, ts INTEGER NOT NULL, state TEXT NOT NULL)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS reqs_link ON reqs (link, ts)`);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    // Pages whose sockets vanished without a close (the object was restarted) are no longer present.
    const live = new Set(ctx.getWebSockets().map((ws) => (ws.deserializeAttachment() as Attachment | null)?.sid).filter(Boolean));
    for (const { sid } of this.sql.exec<{ sid: string }>(`SELECT DISTINCT sid FROM presence`).toArray()) {
      if (!live.has(sid)) this.sql.exec(`DELETE FROM presence WHERE sid = ?`, sid);
    }
  }

  // ---------- HTTP entry (Worker / Rooms) ----------

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/link' && req.method === 'POST') {
      // From a Room when a human debate starts. Never forwarded from outside by the Worker.
      const b = (await req.json()) as { topic?: string };
      const now = Date.now();
      this.sql.exec(`DELETE FROM links WHERE created < ?`, now - LINK_TTL_MS);
      this.sql.exec(`DELETE FROM reqs WHERE ts < ?`, now - 86_400_000);
      const link = { id: newKey(), k0: newKey(), k1: newKey() };
      this.sql.exec(
        `INSERT INTO links (id, k0, k1, topic, created) VALUES (?, ?, ?, ?, ?)`,
        link.id,
        link.k0,
        link.k1,
        String(b.topic ?? '').slice(0, 300),
        now,
      );
      return Response.json(link);
    }
    if (url.pathname === '/ws') {
      const pair = new WebSocketPair();
      const [client, server] = [pair[0], pair[1]];
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({
        sid: newKey(),
        ipHash: req.headers.get(H.ipHash) || '',
        banned: req.headers.get('x-banned') === '1',
      } satisfies Attachment);
      return new Response(null, { status: 101, webSocket: client });
    }
    return new Response('not found', { status: 404 });
  }

  // ---------- lookups ----------

  private linkByKey(key: string): { link: Link; side: 0 | 1 } | null {
    const l = this.sql.exec<Link>(`SELECT * FROM links WHERE k0 = ? OR k1 = ?`, key, key).toArray()[0];
    if (!l || Date.now() - l.created > LINK_TTL_MS) return null;
    return { link: l, side: l.k0 === key ? 0 : 1 };
  }

  private keyOf(l: Link, side: number): string {
    return side === 0 ? l.k0 : l.k1;
  }

  private socketsWithKey(key: string): WebSocket[] {
    const sids = new Set(this.sql.exec<{ sid: string }>(`SELECT sid FROM presence WHERE key = ?`, key).toArray().map((r) => r.sid));
    if (!sids.size) return [];
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN && sids.has((ws.deserializeAttachment() as Attachment).sid));
  }

  private ownsKey(att: Attachment, key: string): boolean {
    return this.sql.exec(`SELECT 1 FROM presence WHERE sid = ? AND key = ?`, att.sid, key).toArray().length > 0;
  }

  /** Own keys whose partner has a page open (and hasn't blocked this person), and keys that no longer exist. */
  private status(att: Attachment): ContactsMsg {
    const online: string[] = [];
    const gone: string[] = [];
    for (const { key } of this.sql.exec<{ key: string }>(`SELECT key FROM presence WHERE sid = ?`, att.sid).toArray()) {
      const f = this.linkByKey(key);
      if (!f) {
        gone.push(key);
        continue;
      }
      const other = f.side === 0 ? 1 : 0;
      const blockedByOther = (other === 0 ? f.link.blk0 : f.link.blk1) === 1;
      if (!blockedByOther && this.socketsWithKey(this.keyOf(f.link, other)).length) online.push(key);
    }
    return { t: 'status', online, gone };
  }

  private req(id: unknown): Req | null {
    if (!isKey(id)) return null;
    return this.sql.exec<Req>(`SELECT * FROM reqs WHERE id = ?`, id).toArray()[0] ?? null;
  }

  private setState(id: string, state: RequestState): void {
    this.sql.exec(`UPDATE reqs SET state = ? WHERE id = ?`, state, id);
  }

  private allowSend(ipHash: string): boolean {
    let w = this.sent.get(ipHash);
    if (!w) {
      if (this.sent.size > 20_000) this.sent.clear();
      w = new RateWindow(REQUESTS_PER_HOUR, 3_600_000);
      this.sent.set(ipHash, w);
    }
    return w.hit(Date.now());
  }

  // ---------- WebSocket (hibernation API) ----------

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string' || raw.length > 8192) return;
    let m: ClientContactsMsg;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    const att = ws.deserializeAttachment() as Attachment;
    const now = Date.now();

    switch (m.t) {
      case 'hello': {
        this.sql.exec(`DELETE FROM presence WHERE sid = ?`, att.sid);
        for (const key of cleanKeys(m.keys)) if (this.linkByKey(key)) this.sql.exec(`INSERT INTO presence (sid, key) VALUES (?, ?)`, att.sid, key);
        send(ws, this.status(att));
        return;
      }
      case 'status':
        send(ws, this.status(att));
        return;

      case 'request': {
        if (!isKey(m.key) || !isKind(m.kind)) return;
        const f = this.ownsKey(att, m.key) ? this.linkByKey(m.key) : null;
        const other = f ? (f.side === 0 ? 1 : 0) : 0;
        const otherKey = f ? this.keyOf(f.link, other) : '';
        const recent: PastRequest[] = f
          ? this.sql
              .exec<{ ts: number; state: RequestState }>(`SELECT ts, state FROM reqs WHERE link = ? AND ts > ?`, f.link.id, now - 86_400_000)
              .toArray()
              .map((r) => ({ ts: r.ts, state: liveState(r, now) }))
          : [];
        const why = canRequest({
          now,
          banned: att.banned,
          linkCreated: f ? f.link.created : null,
          blockedByOther: f ? (other === 0 ? f.link.blk0 : f.link.blk1) === 1 : false,
          otherOnline: f ? this.socketsWithKey(otherKey).length > 0 : false,
          recent,
          sentLastHour: 0,
        });
        if (why || !f) return send(ws, { t: 'req', key: m.key, state: 'refused', why: why ?? 'unknown' });
        if (!this.allowSend(att.ipHash || att.sid)) return send(ws, { t: 'req', key: m.key, state: 'refused', why: 'limit' });
        const id = newKey();
        this.sql.exec(`INSERT INTO reqs (id, link, side, kind, ts, state) VALUES (?, ?, ?, ?, ?, 'pending')`, id, f.link.id, f.side, m.kind, now);
        for (const s of this.socketsWithKey(otherKey)) send(s, { t: 'incoming', id, key: otherKey, kind: m.kind, expiresIn: REQUEST_TTL_MS });
        send(ws, { t: 'req', id, key: m.key, state: 'pending', expiresIn: REQUEST_TTL_MS });
        return;
      }

      case 'cancel': {
        const r = this.req(m.id);
        if (!r || liveState(r, now) !== 'pending') return;
        const l = this.sql.exec<Link>(`SELECT * FROM links WHERE id = ?`, r.link).toArray()[0];
        if (!l || !this.ownsKey(att, this.keyOf(l, r.side))) return;
        this.setState(r.id, 'cancelled');
        for (const s of this.socketsWithKey(this.keyOf(l, r.side === 0 ? 1 : 0))) send(s, { t: 'closed', id: r.id });
        return;
      }

      case 'answer': {
        const r = this.req(m.id);
        if (!r) return;
        const l = this.sql.exec<Link>(`SELECT * FROM links WHERE id = ?`, r.link).toArray()[0];
        const answerSide = r.side === 0 ? 1 : 0;
        if (!l || !this.ownsKey(att, this.keyOf(l, answerSide))) return;
        const fromKey = this.keyOf(l, r.side);
        const toKey = this.keyOf(l, answerSide);
        const closeOthers = () => {
          for (const s of this.socketsWithKey(toKey)) if (s !== ws) send(s, { t: 'closed', id: r.id });
        };
        if (m.block) {
          this.sql.exec(answerSide === 0 ? `UPDATE links SET blk0 = 1 WHERE id = ?` : `UPDATE links SET blk1 = 1 WHERE id = ?`, l.id);
        }
        if (liveState(r, now) !== 'pending') {
          send(ws, { t: 'req', id: r.id, key: toKey, state: 'gone' });
          return closeOthers();
        }
        if (!m.accept) {
          this.setState(r.id, 'declined');
          closeOthers();
          for (const s of this.socketsWithKey(fromKey)) send(s, { t: 'req', id: r.id, key: fromKey, state: 'declined' });
          return;
        }
        const asker = this.socketsWithKey(fromKey)[0];
        if (!asker) {
          this.setState(r.id, 'expired');
          send(ws, { t: 'req', id: r.id, key: toKey, state: 'gone' });
          return closeOthers();
        }
        this.setState(r.id, 'accepted');
        closeOthers();
        try {
          const roomId = this.env.ROOM.newUniqueId().toString();
          const topic = r.kind === 'chat' ? l.topic : this.rematchTopic(l.topic);
          const res = await this.env.ROOM.get(this.env.ROOM.idFromString(roomId)).fetch('https://room/init', {
            method: 'POST',
            body: JSON.stringify({ mode: r.kind, topic, waitUntil: now + TOKEN_TTL_MS, chatSeconds: CHAT_SECONDS }),
          });
          if (!res.ok) throw new Error(`room init ${res.status}`);
          const s = secret(this.env);
          const exp = now + TOKEN_TTL_MS;
          send(asker, { t: 'go', roomId, token: await signRoomToken(s, roomId, 0, exp), kind: r.kind, key: fromKey });
          send(ws, { t: 'go', roomId, token: await signRoomToken(s, roomId, 1, exp), kind: r.kind, key: toKey });
        } catch (e) {
          console.error('contact room failed', e);
          send(asker, { t: 'req', id: r.id, key: fromKey, state: 'gone' });
          send(ws, { t: 'req', id: r.id, key: toKey, state: 'gone' });
        }
        return;
      }

      case 'block': {
        // "Don't let them contact me": from the Past debates list, for one pairing.
        if (!isKey(m.key) || !this.ownsKey(att, m.key)) return;
        const f = this.linkByKey(m.key);
        if (!f) return;
        this.sql.exec(f.side === 0 ? `UPDATE links SET blk0 = 1 WHERE id = ?` : `UPDATE links SET blk1 = 1 WHERE id = ?`, f.link.id);
        return;
      }
    }
  }

  /** A fresh random topic for a rematch (not the one they just argued). */
  private rematchTopic(previous: string): string {
    const prevIdx = TOPICS.findIndex((t) => t.text === previous);
    return TOPICS[pickTopic(TOPICS.length, prevIdx >= 0 ? [prevIdx] : [])]!.text;
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    const att = ws.deserializeAttachment() as Attachment | null;
    if (att) this.sql.exec(`DELETE FROM presence WHERE sid = ?`, att.sid);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye');
    } catch {
      /* already closed */
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1011);
  }
}
