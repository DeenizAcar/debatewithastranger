// App controller: screens + WebSocket state machine.
import './styles.css';
import {
  LAST_OPPONENT_BLOCK_MS,
  RELAX_PREF_AFTER_MS,
  type ClientLobbyMsg,
  type ClientRoomMsg,
  type Gender,
  type Pref,
  type Role,
  type ServerMsg,
} from '../../src/protocol';
import { renderDebate } from './screens/debate';
import { renderHome } from './screens/home';
import { renderInvite, renderQueue } from './screens/queue';
import { renderReveal } from './screens/reveal';
import { renderInfo, renderResult, renderVote } from './screens/result';
import { confirmDiscard, feedbackLine, hasUnsentFeedback } from './feedback';
import { shareCard } from './share-card';
import { block, blockedIds, captureRef, loadPrefs, loadStreak, recordStreak, savePrefs } from './store';
import { streakEvent } from './streak';
import { confirmDialog, h, loader, mount, toast } from './ui';

type Phase = 'home' | 'queue' | 'invite' | 'joining' | 'reveal' | 'debate' | 'vote' | 'result' | 'info';

const ref = captureRef();
const devip = new URLSearchParams(location.search).get('devip') || '';
const REPORT_BLOCK_MS = 24 * 60 * 60 * 1000;
const ACTIVE: ReadonlySet<Phase> = new Set(['queue', 'invite', 'joining', 'reveal', 'debate', 'vote']);

let phase: Phase = 'home';
let choice: { gender: Gender; pref: Pref } | null = null;
let lobbyWs: WebSocket | null = null;
let roomWs: WebSocket | null = null;
let isInviteHost = false;
let lobbyRetries = 0;
let stopScreen: (() => void) | null = null;
let skew = 0; // serverClock - localClock
let opponentId = '';
let lastRoomId: string | null = null;
let current: { topic: string; role: Role; country: string; ai: boolean } | null = null;
let debateView: ReturnType<typeof renderDebate> | null = null;
let queueView: ReturnType<typeof renderQueue> | null = null;

// ---------- helpers ----------

function wsUrl(path: string, extra: Record<string, string> = {}): string {
  const u = new URL(path, location.href);
  u.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  if (ref) u.searchParams.set('ref', ref);
  if (devip) u.searchParams.set('devip', devip);
  for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
  return u.toString();
}

function apiUrl(path: string): string {
  const u = new URL(path, location.href);
  if (ref) u.searchParams.set('ref', ref);
  if (devip) u.searchParams.set('devip', devip);
  return u.toString();
}

function show(el: HTMLElement, next: Phase, stop?: () => void): void {
  stopScreen?.();
  stopScreen = stop ?? null;
  phase = next;
  mount(el);
}

function event(e: 'page_view' | 'card_share'): void {
  try {
    navigator.sendBeacon('/api/e', new Blob([JSON.stringify({ e, ref })], { type: 'application/json' }));
  } catch {
    /* ignore */
  }
}

function sendLobby(m: ClientLobbyMsg): void {
  if (lobbyWs?.readyState === WebSocket.OPEN) lobbyWs.send(JSON.stringify(m));
}
function sendRoom(m: ClientRoomMsg): void {
  if (roomWs?.readyState === WebSocket.OPEN) roomWs.send(JSON.stringify(m));
}

function keepAlive(ws: WebSocket): () => void {
  // Answered by the Durable Object's auto-response without waking it up.
  const t = window.setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), 25_000);
  return () => clearInterval(t);
}

function closeLobby(): void {
  const ws = lobbyWs;
  lobbyWs = null; // first, so onclose doesn't try to reconnect
  ws?.close(1000);
}
function closeRoom(): void {
  const ws = roomWs;
  roomWs = null;
  ws?.close(1000);
}

async function fetchOnline(): Promise<number | null> {
  try {
    const r = await fetch('/api/online', { cache: 'no-store' });
    if (!r.ok) return null;
    return ((await r.json()) as { online: number }).online;
  } catch {
    return null;
  }
}

function inviteRoomFromPath(): string | null {
  const m = location.pathname.match(/^\/r\/([0-9a-f]{64})\/?$/);
  return m ? m[1]! : null;
}

// ---------- screens ----------

async function goHome(): Promise<void> {
  closeLobby();
  closeRoom();
  const invited = inviteRoomFromPath();
  const draw = (online: number | null) =>
    renderHome({
      prefs: loadPrefs(),
      streak: loadStreak().cur,
      online,
      invited: !!invited,
      onStart: (c) => {
        choice = c;
        savePrefs({ gender: c.gender, pref: c.pref });
        if (invited) joinInvite(invited);
        else startQueue();
      },
      onChallenge: (c) => {
        choice = c;
        savePrefs({ gender: c.gender, pref: c.pref });
        void createInvite();
      },
    });
  show(draw(null), 'home');
  if (invited) return;
  const online = await fetchOnline();
  if (phase === 'home' && online !== null && online >= 10) show(draw(online), 'home');
}

function showInfo(badge: string, title: string, body: string, actions: { label: string; primary?: boolean; onClick: () => void }[]): void {
  closeLobby();
  closeRoom();
  show(renderInfo({ badge, title, body, actions }), 'info');
}

const newDebate = { label: 'Find a new opponent', primary: true, onClick: () => startQueue() };
const home = { label: 'Home', onClick: () => void goHome() };

function showBusy(): void {
  showInfo('!', 'We’re really busy right now', 'Too many debates at once. Give it a minute and try again.', [
    { label: 'Try again', primary: true, onClick: () => startQueue() },
    home,
  ]);
}

function showBanned(until: number): void {
  const hours = Math.max(1, Math.ceil((until - Date.now()) / 3_600_000));
  showInfo('X', 'You’re temporarily banned', `Several people reported you. You can debate again in about ${hours} hour${hours === 1 ? '' : 's'}.`, [
    { label: 'Read the rules', primary: true, onClick: () => (location.href = '/rules') },
  ]);
}

// ---------- lobby / queue ----------

function startQueue(): void {
  if (!choice) {
    void goHome();
    return;
  }
  closeRoom();
  closeLobby();
  history.replaceState(null, '', '/' + location.search);
  let onlineTimer = 0;
  let relaxTimer = 0;
  queueView = renderQueue({
    onCancel: () => void goHome(),
    onChallenge: () => {
      closeLobby();
      void createInvite();
    },
    onRelax: () => {
      if (!choice) return;
      choice = { ...choice, pref: 'any' }; // only for this search; the saved preference stays
      sendLobby({ t: 'join', gender: choice.gender, pref: 'any', blocked: blockedIds() });
    },
  });
  show(queueView.el, 'queue', () => {
    clearInterval(onlineTimer);
    clearTimeout(relaxTimer);
    queueView = null;
  });
  lobbyRetries = 0;
  connectLobby();
  // Poll instead of push: saves requests on the Free plan.
  onlineTimer = window.setInterval(async () => queueView?.setOnline(await fetchOnline()), 15_000);
  if (choice.pref === 'same') relaxTimer = window.setTimeout(() => queueView?.showRelax(), RELAX_PREF_AFTER_MS);
}

function connectLobby(): void {
  const ws = new WebSocket(wsUrl('/ws/lobby'));
  lobbyWs = ws;
  let opened = false;
  let stopPing = () => {};
  ws.onopen = () => {
    opened = true;
    lobbyRetries = 0;
    stopPing = keepAlive(ws);
    queueView?.setStatus('Topics and sides are random. Be ready for anything.');
    sendLobby({ t: 'join', gender: choice!.gender, pref: choice!.pref, blocked: blockedIds() });
  };
  ws.onmessage = (e) => {
    if (typeof e.data !== 'string' || e.data === 'pong') return;
    handleLobby(JSON.parse(e.data) as ServerMsg);
  };
  ws.onclose = () => {
    stopPing();
    if (lobbyWs !== ws) return; // closed on purpose
    lobbyWs = null;
    if (phase !== 'queue') return;
    lobbyRetries++;
    queueView?.setStatus('Connection lost. Reconnecting…');
    if (!opened && lobbyRetries >= 3) {
      void checkBusy(() => connectLobby());
      return;
    }
    window.setTimeout(() => phase === 'queue' && !lobbyWs && connectLobby(), Math.min(1000 * 2 ** lobbyRetries, 8000));
  };
}

/** Repeated connection failures: quota exhausted (busy) or offline? */
async function checkBusy(retry: () => void): Promise<void> {
  try {
    const r = await fetch('/api/online', { cache: 'no-store' });
    if (r.status >= 500 || r.status === 429) return showBusy();
    lobbyRetries = 0;
    window.setTimeout(retry, 2000);
  } catch {
    showInfo('!', 'You’re offline', 'Check your connection and try again.', [{ label: 'Try again', primary: true, onClick: () => startQueue() }, home]);
  }
}

function handleLobby(m: ServerMsg): void {
  switch (m.t) {
    case 'queue':
      queueView?.setOnline(m.online);
      queueView?.setAi(!!m.ai);
      return;
    case 'matched':
      closeLobby();
      isInviteHost = false;
      joinRoom(m.roomId, m.token);
      return;
    case 'banned':
      return showBanned(m.until);
    case 'busy':
      return showBusy();
    case 'err':
      if (m.code === 'rate') toast('Slow down a little');
      return;
  }
}

// ---------- invites ----------

async function createInvite(): Promise<void> {
  closeLobby();
  show(h('main', { class: 'screen info' }, loader(), h('p', { class: 'sub' }, 'Creating your challenge link…')), 'joining');
  try {
    const r = await fetch(apiUrl('/api/invite'), { method: 'POST' });
    if (r.status === 429) {
      toast('Slow down a little');
      return void goHome();
    }
    if (!r.ok) return showBusy();
    const data = (await r.json()) as { roomId?: string; token?: string; t?: string; until?: number };
    if (data.t === 'banned') return showBanned(data.until ?? 0);
    const link = `${location.origin}/r/${data.roomId}?ref=invite`;
    isInviteHost = true;
    show(
      renderInvite({
        link,
        onCancel: () => {
          sendRoom({ t: 'leave' });
          void goHome();
        },
      }),
      'invite',
    );
    joinRoom(data.roomId!, data.token!);
  } catch {
    showBusy();
  }
}

function joinInvite(roomId: string): void {
  isInviteHost = false;
  show(h('main', { class: 'screen info' }, loader(), h('p', { class: 'sub' }, 'Joining your friend…')), 'joining');
  joinRoom(roomId);
}

// ---------- room ----------

function joinRoom(roomId: string, token?: string): void {
  lastRoomId = roomId;
  const ws = new WebSocket(wsUrl(`/ws/room/${roomId}`, token ? { token } : {}));
  roomWs = ws;
  let got = false;
  const stopPing = keepAlive(ws);
  ws.onmessage = (e) => {
    if (typeof e.data !== 'string' || e.data === 'pong') return;
    got = true;
    handleRoom(JSON.parse(e.data) as ServerMsg);
  };
  ws.onclose = () => {
    stopPing();
    if (roomWs !== ws) return;
    roomWs = null;
    if (!got && !token) {
      history.replaceState(null, '', '/');
      return showInfo('–', 'This challenge has expired', 'The link is too old or the debate already started. Start a new one!', [newDebate, home]);
    }
    if (!got && !isInviteHost) return startQueue(); // room vanished before we got in: back to the queue
    if (phase === 'invite') return showInfo('–', 'Your challenge expired', 'Your friend didn’t show up in time.', [newDebate, home]);
    if (phase === 'reveal' || phase === 'debate' || phase === 'vote' || phase === 'joining') {
      showInfo('!', 'Connection lost', 'The debate ended because the connection dropped.', [newDebate, home]);
    }
  };
}

function handleRoom(m: ServerMsg): void {
  switch (m.t) {
    case 'waiting_friend':
      return;
    case 'reveal': {
      history.replaceState(null, '', '/');
      skew = m.now - Date.now();
      opponentId = m.opponentId;
      current = { topic: m.topic, role: m.role, country: m.opponentCountry, ai: !!m.ai };
      const v = renderReveal({ ...current, endsAt: m.endsAt - skew });
      show(v.el, 'reveal', v.stop);
      return;
    }
    case 'start': {
      if (!current) return;
      const v = renderDebate({
        ...current,
        endsAt: m.endsAt - skew,
        onSend: (text) => sendRoom({ t: 'msg', text }),
        onTyping: () => sendRoom({ t: 'typing' }),
        onSkip: () => {
          if (!current?.ai) recordStreak('quit'); // walking out of a debate with a person ends the streak
          sendRoom({ t: 'skip' });
          block(opponentId, LAST_OPPONENT_BLOCK_MS);
          startQueue();
        },
        onReport: async () => {
          const ok = await confirmDialog({
            title: 'Report this person?',
            body: 'The debate ends and you will never be matched with them again.',
            ok: 'Report',
            danger: true,
          });
          if (!ok || phase !== 'debate') return;
          sendRoom({ t: 'report', reason: 'abuse' });
          sendRoom({ t: 'skip' });
          block(opponentId, REPORT_BLOCK_MS);
          toast('Thanks, reported. Finding you someone new.');
          startQueue();
        },
        onLeave: async () => {
          const ok = await confirmDialog({ title: 'Leave this debate?', body: current?.ai ? 'The AI wins by forfeit.' : 'Your opponent wins by forfeit.', ok: 'Leave', cancel: 'Stay', danger: true });
          if (!ok || phase !== 'debate') return;
          if (!current?.ai) recordStreak('quit');
          sendRoom({ t: 'leave' });
          block(opponentId, LAST_OPPONENT_BLOCK_MS);
          void goHome();
        },
      });
      debateView = v;
      show(v.el, 'debate', () => {
        v.stop();
        debateView = null;
      });
      if (current.ai) v.notice('You’re debating an AI because no one else is online. It argues the other side.');
      v.notice(current.role === 'pro' ? 'Go! You agree with the statement. Opening argument?' : 'Go! You disagree with the statement. Hit them with your best shot.');
      v.focus();
      return;
    }
    case 'msg':
      debateView?.addMsg(m.from, m.text);
      return;
    case 'typing':
      debateView?.showTyping();
      return;
    case 'end': {
      block(opponentId, LAST_OPPONENT_BLOCK_MS);
      if (m.reason === 'time' && current) {
        const v = renderVote({ topic: current.topic, ai: current.ai, voteEndsAt: (m.voteEndsAt ?? Date.now() + 15_000) - skew, onVote: (winner) => sendRoom({ t: 'vote', winner }) });
        show(v.el, 'vote', v.stop);
        return;
      }
      if (phase === 'debate') {
        // A forfeit result follows right away.
        debateView?.notice('Your opponent left.');
        debateView?.lock();
        return;
      }
      showInfo('–', 'Your opponent left', 'They bailed before the debate started.', [newDebate, home]);
      return;
    }
    case 'result': {
      block(opponentId, LAST_OPPONENT_BLOCK_MS);
      const r = { outcome: m.outcome, topic: m.topic, role: m.role, forfeit: !!m.forfeit, country: current?.country ?? 'XX', ai: !!current?.ai };
      roomWs = null; // the room closes now; that's expected
      const before = loadStreak().cur;
      const streak = recordStreak(streakEvent(r));
      const fb = feedbackLine(lastRoomId);
      /** Unsent feedback on the result screen: ask before leaving it. */
      const leave = (go: () => void) => async () => {
        if (fb.isDirty() && !(await confirmDiscard())) return;
        go();
      };
      show(
        renderResult({
          ...r,
          feedback: fb.el,
          streak,
          streakBefore: before,
          onShare: async () => {
            try {
              // The card shows the streak only on a win that has one (2+).
              const how = await shareCard({ ...r, streak: r.outcome === 'win' ? streak.cur : 0 });
              if (how !== 'cancelled') event('card_share');
              if (how === 'downloaded') toast('Card saved. Post it and tag a friend!');
            } catch {
              toast('Couldn’t create the card on this device.');
            }
          },
          onNew: leave(() => startQueue()),
          onHome: leave(() => void goHome()),
        }),
        'result',
        fb.stop,
      );
      return;
    }
    case 'cancelled':
      if (isInviteHost) return showInfo('–', 'Your challenge expired', 'Your friend didn’t show up in time.', [newDebate, home]);
      toast('Your opponent didn’t connect. Back in the queue.');
      return startQueue();
    case 'reported':
      return;
    case 'err':
      if (m.code === 'rate') toast('Slow down a little');
      if (m.code === 'filtered') toast('Links, emails, phone numbers and @handles aren’t allowed.', 3500);
      return;
    case 'banned':
      return showBanned(m.until);
    case 'busy':
      return showBusy();
  }
}

// ---------- boot ----------

// Leaving the page mid-queue/debate asks for confirmation.
window.addEventListener('beforeunload', (e) => {
  // ...and so does closing it with unsent feedback.
  if (ACTIVE.has(phase) || hasUnsentFeedback()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

const beacon = import.meta.env.VITE_CF_BEACON_TOKEN as string | undefined;
if (beacon) {
  const s = document.createElement('script');
  s.defer = true;
  s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
  s.dataset.cfBeacon = JSON.stringify({ token: beacon });
  document.head.append(s);
}

event('page_view');
void goHome();
