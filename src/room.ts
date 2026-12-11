// Room Durable Object: one per debate (newUniqueId()).
// Topic + roles, 5 s reveal, timed debate, voting. Timers use the alarm API.
// mode 'ai': slot 0 is the person, slot 1 is the labeled AI opponent (bot.ts). It has no socket, can't be
// reported and doesn't vote.
import { DurableObject } from 'cloudflare:workers';
import { AI_COUNTRY, AI_MAX_REPLIES, botReply, typingDelay, type Turn } from './bot';
import { logEnd, logMessage, logResult, logStart } from './chatlog';
import { H, num, secret, track, type Env } from './env';
import { assignRoles, RateWindow, resolveVotes, toAbsVote, type AbsVote } from './matchmaker';
import { filterMessage, LIMITS, sanitizeCountry, verifyRoomToken } from './moderation';
import { TYPING_INTERVAL_MS, VOTE_SECONDS, type ClientRoomMsg, type EndReason, type Role, type ServerMsg } from './protocol';

type Slot = 0 | 1;
type Phase = 'waiting' | 'reveal' | 'debate' | 'vote' | 'done';
type Player = { ipHash: string; country: string; ref: string };

type Mode = 'match' | 'invite' | 'ai';

type RoomState = {
  mode: Mode;
  topic: string;
  roles: [Role, Role];
  phase: Phase;
  phaseEndsAt: number;
  used: [boolean, boolean];
  players: [Player | null, Player | null];
  votes: [AbsVote, AbsVote];
  reported: [boolean, boolean];
  /** The debate phase started and its row is in the chat log (see chatlog.ts). */
  logged?: boolean;
  /** AI debates only: the conversation so far, bot messages sent, and the opening made at init. */
  ai?: { history: Turn[]; replies: number; opening: string };
};

type Attachment = { slot: Slot };

const other = (s: Slot): Slot => (s === 0 ? 1 : 0);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const NUDGE_MS = 30_000;
const HISTORY_KEEP = 24;

export class Room extends DurableObject<Env> {
  private state: RoomState | null | undefined; // undefined = not loaded yet
  private limits = new Map<Slot, { sec: RateWindow; min: RateWindow; lastTyping: number }>();
  private botBusy = false;
  private botAgain = false;
  private nudge: ReturnType<typeof setTimeout> | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private async load(): Promise<RoomState | null> {
    if (this.state === undefined) this.state = (await this.ctx.storage.get<RoomState>('s')) ?? null;
    return this.state;
  }

  private async save(): Promise<void> {
    if (this.state) await this.ctx.storage.put('s', this.state);
  }

  private socket(slot: Slot): WebSocket | undefined {
    return this.ctx.getWebSockets(`s${slot}`).find((w) => w.readyState === WebSocket.OPEN);
  }

  private send(slot: Slot, m: ServerMsg): void {
    const ws = this.socket(slot);
    if (!ws) return;
    try {
      ws.send(JSON.stringify(m));
    } catch {
      /* gone */
    }
  }

  // ---------- HTTP entry ----------

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);

    if (url.pathname === '/init' && req.method === 'POST') {
      const body = (await req.json()) as { mode: Mode; topic: string; waitUntil: number };
      const st: RoomState = {
        mode: body.mode,
        topic: body.topic,
        roles: assignRoles(),
        phase: 'waiting',
        phaseEndsAt: body.waitUntil,
        used: [false, false],
        players: [null, null],
        votes: [null, null],
        reported: [false, false],
      };
      if (st.mode === 'ai') {
        // The bot's opening doubles as a check that the AI works: if it doesn't, the person stays in the queue.
        const opening = await botReply(this.env, st.topic, st.roles[1], []);
        if (!opening) return new Response('ai unavailable', { status: 503 });
        st.players[1] = { ipHash: '', country: AI_COUNTRY, ref: '' };
        st.used[1] = true;
        st.ai = { history: [], replies: 0, opening };
      }
      this.state = st;
      await this.save();
      await this.ctx.storage.setAlarm(body.waitUntil);
      return new Response('ok');
    }

    if (url.pathname !== '/ws') return new Response('not found', { status: 404 });
    const st = await this.load();
    if (!st || st.phase !== 'waiting') return new Response('expired', { status: 410 });

    const roomId = this.ctx.id.toString();
    const token = url.searchParams.get('token');
    let slot: Slot | null = null;
    if (token) slot = await verifyRoomToken(secret(this.env), roomId, token, Date.now());
    else if (st.mode === 'invite') slot = 1; // the invited friend joins via /r/<roomId> without a token
    if (slot === null) return new Response('forbidden', { status: 403 });
    if (st.used[slot]) return new Response('full', { status: 409 });

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server, [`s${slot}`]);
    server.serializeAttachment({ slot } satisfies Attachment);
    st.used[slot] = true;
    st.players[slot] = {
      ipHash: req.headers.get(H.ipHash) || '',
      country: sanitizeCountry(req.headers.get(H.country)),
      ref: req.headers.get(H.ref) || '',
    };
    if (st.mode === 'invite' && slot === 1) track(this.env, this.ctx, 'invite_join', st.players[1]!.ref, st.players[1]!.country);

    if (st.used[0] && st.used[1]) {
      await this.startReveal(st);
    } else {
      await this.save();
      if (st.mode === 'invite') queueMicrotask(() => this.send(0, { t: 'waiting_friend', expiresAt: st.phaseEndsAt }));
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---------- phases ----------

  private async startReveal(st: RoomState): Promise<void> {
    const revealMs = num(this.env.REVEAL_SECONDS, 5) * 1000;
    st.phase = 'reveal';
    st.phaseEndsAt = Date.now() + revealMs;
    await this.save();
    await this.ctx.storage.setAlarm(st.phaseEndsAt);
    // Send after the 101 response so the client socket is open.
    queueMicrotask(() => {
      for (const s of [0, 1] as const) {
        const opp = st.players[other(s)]!;
        this.send(s, {
          t: 'reveal',
          topic: st.topic,
          role: st.roles[s],
          endsAt: st.phaseEndsAt,
          opponentCountry: opp.country,
          opponentId: opp.ipHash,
          ai: st.mode === 'ai',
          now: Date.now(),
        });
      }
    });
  }

  async alarm(): Promise<void> {
    const st = await this.load();
    if (!st) return;
    const now = Date.now();
    switch (st.phase) {
      case 'waiting':
        // Someone never showed up: cancel; the connected player goes back to the queue.
        for (const s of [0, 1] as const) this.send(s, { t: 'cancelled' });
        await this.finish();
        return;
      case 'reveal':
        st.phase = 'debate';
        st.phaseEndsAt = now + num(this.env.DEBATE_SECONDS, 120) * 1000;
        st.logged = true;
        logStart(this.env, this.ctx, {
          id: this.ctx.id.toString(),
          startedAt: now,
          mode: st.mode,
          topic: st.topic,
          roles: st.roles,
          countries: [st.players[0]?.country ?? 'XX', st.players[1]?.country ?? 'XX'],
        });
        await this.save();
        await this.ctx.storage.setAlarm(st.phaseEndsAt);
        for (const s of [0, 1] as const) this.send(s, { t: 'start', endsAt: st.phaseEndsAt });
        if (st.ai) void this.botTurn(st.ai.opening);
        return;
      case 'debate':
        st.phase = 'vote';
        st.phaseEndsAt = now + VOTE_SECONDS * 1000;
        await this.save();
        await this.ctx.storage.setAlarm(st.phaseEndsAt);
        if (st.logged) logEnd(this.env, this.ctx, { id: this.ctx.id.toString(), endedAt: now, reason: 'time' });
        for (const s of [0, 1] as const) {
          this.send(s, { t: 'end', reason: 'time', voteEndsAt: st.phaseEndsAt });
          const p = st.players[s];
          if (p && !(st.ai && s === 1)) track(this.env, this.ctx, 'debate_finish', p.ref, p.country);
        }
        return;
      case 'vote':
        await this.sendResult(st);
        return;
      case 'done':
        await this.finish();
        return;
    }
  }

  private async sendResult(st: RoomState): Promise<void> {
    const outcomes = resolveVotes(st.votes[0], st.votes[1]);
    for (const s of [0, 1] as const) this.send(s, { t: 'result', outcome: outcomes[s], topic: st.topic, role: st.roles[s] });
    if (st.logged) logResult(this.env, this.ctx, { id: this.ctx.id.toString(), outcomes, reported: st.reported });
    await this.finish();
  }

  /** A player skipped/left/disconnected before the vote. */
  private async earlyEnd(st: RoomState, slot: Slot, reason: EndReason): Promise<void> {
    const opp = other(slot);
    if (st.phase === 'waiting') {
      this.send(opp, { t: 'cancelled' });
    } else {
      this.send(opp, { t: 'end', reason });
      // Walking out mid-debate forfeits: the one who stayed wins (and gets a share card).
      if (st.phase === 'debate') this.send(opp, { t: 'result', outcome: 'win', topic: st.topic, role: st.roles[opp], forfeit: true });
      if (st.phase === 'debate' && st.logged) {
        const id = this.ctx.id.toString();
        logEnd(this.env, this.ctx, { id, endedAt: Date.now(), reason, by: slot });
        const outcomes: ['win' | null, 'win' | null] = [null, null];
        outcomes[opp] = 'win';
        logResult(this.env, this.ctx, { id, outcomes, reported: st.reported });
      }
    }
    await this.finish();
  }

  private async finish(): Promise<void> {
    if (this.nudge !== undefined) clearTimeout(this.nudge);
    if (this.state) this.state.phase = 'done';
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1000, 'room closed');
      } catch {
        /* already closed */
      }
    }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.state = null;
  }

  // ---------- AI opponent ----------

  /**
   * One bot message (the given text, or a fresh model reply), shown after a human-like typing delay. One at a time:
   * messages that arrive meanwhile make it answer again once it's done. If the AI fails, it simply stays quiet.
   */
  private async botTurn(preset?: string): Promise<void> {
    if (this.botBusy) {
      this.botAgain = true;
      return;
    }
    this.botBusy = true;
    if (this.nudge !== undefined) clearTimeout(this.nudge);
    try {
      let text = preset ?? null;
      for (;;) {
        const st = this.state;
        if (!st?.ai || st.phase !== 'debate' || st.ai.replies >= AI_MAX_REPLIES) return;
        this.botAgain = false;
        const started = Date.now();
        this.send(0, { t: 'typing' });
        const reply = text ?? (await botReply(this.env, st.topic, st.roles[1], st.ai.history));
        text = null;
        if (reply) {
          let left = typingDelay(reply) - (Date.now() - started);
          while (left > 0 && this.state === st && st.phase === 'debate') {
            const step = Math.min(left, 2500);
            await sleep(step);
            left -= step;
            if (left > 0) this.send(0, { t: 'typing' });
          }
          if (this.state !== st || st.phase !== 'debate') return;
          const now = Date.now();
          this.send(0, { t: 'msg', from: 'them', text: reply, ts: now });
          st.ai.history = [...st.ai.history, { bot: true, text: reply }].slice(-HISTORY_KEEP);
          st.ai.replies++;
          await this.save();
          if (st.logged) logMessage(this.env, this.ctx, { id: this.ctx.id.toString(), ts: now, slot: 1, text: reply });
        }
        if (!this.botAgain) break;
      }
      this.armNudge();
    } finally {
      this.botBusy = false;
    }
  }

  /** If the person goes quiet, the bot adds one more point (never more than two in a row). */
  private armNudge(): void {
    if (this.nudge !== undefined) clearTimeout(this.nudge);
    this.nudge = setTimeout(() => {
      const h = this.state?.ai?.history ?? [];
      if (this.state?.phase === 'debate' && !(h.length >= 2 && h[h.length - 1]!.bot && h[h.length - 2]!.bot)) void this.botTurn();
    }, NUDGE_MS);
  }

  // ---------- WebSocket (hibernation API) ----------

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string' || raw.length > 4096) return;
    const st = await this.load();
    if (!st || st.phase === 'done') return;
    const { slot } = ws.deserializeAttachment() as Attachment;
    let m: ClientRoomMsg;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    const now = Date.now();
    let lim = this.limits.get(slot);
    if (!lim) {
      lim = { sec: new RateWindow(LIMITS.msgPerSecond, 1000), min: new RateWindow(LIMITS.msgPerMinute, 60_000), lastTyping: 0 };
      this.limits.set(slot, lim);
    }

    switch (m.t) {
      case 'msg': {
        if (st.phase !== 'debate' || typeof m.text !== 'string') return this.send(slot, { t: 'err', code: 'invalid' });
        const f = filterMessage(m.text);
        if (!f.ok) {
          if (f.reason === 'contact') this.send(slot, { t: 'err', code: 'filtered' });
          return;
        }
        if (!lim.sec.hit(now) || !lim.min.hit(now)) return this.send(slot, { t: 'err', code: 'rate' });
        this.send(slot, { t: 'msg', from: 'me', text: f.text, ts: now });
        this.send(other(slot), { t: 'msg', from: 'them', text: f.text, ts: now });
        if (st.logged) logMessage(this.env, this.ctx, { id: this.ctx.id.toString(), ts: now, slot, text: f.text });
        if (st.ai) {
          st.ai.history = [...st.ai.history, { bot: false, text: f.text }].slice(-HISTORY_KEEP);
          await this.save();
          void this.botTurn();
        }
        return;
      }
      case 'typing':
        if (st.phase !== 'debate' || now - lim.lastTyping < TYPING_INTERVAL_MS - 500) return;
        lim.lastTyping = now;
        this.send(other(slot), { t: 'typing' });
        return;
      case 'skip':
      case 'leave':
        if (st.phase === 'vote') return; // their vote simply stays empty
        return this.earlyEnd(st, slot, m.t === 'skip' ? 'skip' : 'left');
      case 'report': {
        if (st.ai) return; // the AI can't be reported (or banned): ignored
        if (st.reported[slot]) return;
        st.reported[slot] = true;
        await this.save();
        const target = st.players[other(slot)]?.ipHash;
        const reporter = st.players[slot]?.ipHash;
        this.send(slot, { t: 'reported' });
        track(this.env, this.ctx, 'report', st.players[slot]?.ref ?? '', st.players[slot]?.country ?? '');
        if (target && reporter) {
          const lobby = this.env.LOBBY.get(this.env.LOBBY.idFromName('lobby'));
          this.ctx.waitUntil(
            lobby
              .fetch('https://lobby/report', { method: 'POST', body: JSON.stringify({ target, reporter }) })
              .catch((e) => console.error('report forward failed', e)),
          );
        }
        return;
      }
      case 'vote': {
        if (st.phase !== 'vote' || st.votes[slot] !== null) return;
        if (m.winner !== 'me' && m.winner !== 'them' && m.winner !== 'draw') return;
        st.votes[slot] = toAbsVote(slot, m.winner);
        await this.save();
        // The AI doesn't vote: the person's vote decides.
        if ((st.votes[0] !== null && st.votes[1] !== null) || st.ai) await this.sendResult(st);
        return;
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const st = await this.load();
    if (!st || st.phase === 'done' || st.phase === 'vote') return;
    const { slot } = ws.deserializeAttachment() as Attachment;
    if (st.phase === 'waiting' && st.mode === 'invite' && slot === 1) {
      // The friend bailed before the debate: let someone else use the link.
      st.used[1] = false;
      st.players[1] = null;
      await this.save();
      return;
    }
    await this.earlyEnd(st, slot, 'left');
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }
}
