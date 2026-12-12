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
import { startContacts, type ContactsLink } from './contacts';
import { addDebate, addMsg, contactKeys, setEnd, updateDebate, type PastDebate, type PastEnd } from './history';
import { renderDebate } from './screens/debate';
import { renderPast } from './screens/past';
import { LIVE_COUNT_CLASS, renderHome } from './screens/home';
import { renderInvite, renderQueue } from './screens/queue';
import { renderReveal } from './screens/reveal';
import { renderInfo, renderResult, renderVote } from './screens/result';
import { confirmDiscard, feedbackLine, hasUnsentFeedback } from './feedback';
import { shareCard } from './share-card';
import { block, blockedIds, captureRef, editHistory, loadHistory, loadPrefs, loadStreak, recordStreak, savePrefs } from './store';
import { streakEvent } from './streak';
import { confirmDialog, h, loader, mount, onlineText, openDialog, toast } from './ui';

type Phase = 'home' | 'queue' | 'invite' | 'joining' | 'reveal' | 'debate' | 'vote' | 'result' | 'info' | 'past';
/** Screens where an incoming chat / rematch request may pop up (not in the middle of something). */
const IDLE: ReadonlySet<Phase> = new Set(['home', 'result', 'info', 'past']);

const ref = captureRef();
const devip = new URLSearchParams(location.search).get('devip') || '';
const REPORT_BLOCK_MS = 24 * 60 * 60 * 1000;
const ACTIVE: ReadonlySet<Phase> = new Set(['queue', 'invite', 'joining', 'reveal', 'debate', 'vote']);

let phase: Phase = 'home';
let choice: { gender: Gender; pref: Pref } | null = null;
let lobbyWs: WebSocket | null = null;
let roomWs: WebSocket | null = null;
let isInviteHost = false;
let isInvitee = false; // joined through a friend's /r/ link
/** Reconnect state: the room's resume key, the newest message seen, and the retry window while reconnecting. */
let seat: { roomId: string; key: string } | null = null;
let lastMsgTs = 0;
let resumeUntil: number | null = null;
let resumeTries = 0;
let resumeTimer = 0;
const RESUME_WINDOW_MS = 25_000; // a little over the server's grace (presence.ts GRACE_MS)
const INVITE_RESUME_WINDOW_MS = 10 * 60_000; // the invite link's lifetime
let lobbyRetries = 0;
/** Rounds of lobby sockets that never opened while plain HTTP works: some in-app browsers block WebSockets. */
let wsFailRounds = 0;
let stopScreen: (() => void) | null = null;
let skew = 0; // serverClock - localClock
let opponentId = '';
let lastRoomId: string | null = null;
let current: { topic: string; role: Role; country: string; ai: boolean; chat?: boolean } | null = null;
let debateView: ReturnType<typeof renderDebate> | null = null;
let queueView: ReturnType<typeof renderQueue> | null = null;
/** Past debates: the history entry receiving this room's messages, and where a request-started room came from. */
let entryId: string | null = null;
let fromPast: { kind: 'chat' | 'rematch'; key: string } | null = null;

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
  if (IDLE.has(next)) queueMicrotask(showIncoming);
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

/**
 * Ping every 25 s (answered by the Durable Object's auto-response without waking it up). With onDead: a ping that
 * gets no pong within 10 s means the connection died silently (common on phones), and so does one right after the
 * tab comes back to the front.
 */
function keepAlive(ws: WebSocket, onDead?: () => void): () => void {
  let wait = 0;
  const ping = () => {
    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send('ping');
    if (onDead && !wait) wait = window.setTimeout(() => ((wait = 0), onDead()), 10_000);
  };
  const onMsg = (e: MessageEvent) => {
    if (e.data === 'pong') {
      clearTimeout(wait);
      wait = 0;
    }
  };
  const onVisible = () => document.visibilityState === 'visible' && ping();
  const t = window.setInterval(ping, 25_000);
  ws.addEventListener('message', onMsg);
  if (onDead) document.addEventListener('visibilitychange', onVisible);
  return () => {
    clearInterval(t);
    clearTimeout(wait);
    ws.removeEventListener('message', onMsg);
    document.removeEventListener('visibilitychange', onVisible);
  };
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
  const el = renderHome({
      prefs: loadPrefs(),
      streak: loadStreak().cur,
      invited: !!invited,
      pastCount: loadHistory().length,
      onPast: () => goPast(),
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
  // Live count at the top, refreshed in place (re-rendering would reset a half-made choice).
  const label = el.querySelector<HTMLElement>(`.${LIVE_COUNT_CLASS}`);
  const refresh = async () => {
    if (document.visibilityState !== 'visible') return;
    const n = await fetchOnline();
    if (n === null || !label?.isConnected) return;
    label.replaceChildren(h('span', { class: 'dot' }), onlineText(n));
  };
  const timer = window.setInterval(() => void refresh(), 20_000);
  const onVisible = () => void refresh(); // a tab opened in the background updates as soon as it's in front
  document.addEventListener('visibilitychange', onVisible);
  show(el, 'home', () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
  });
  await refresh();
}

function showInfo(badge: string, title: string, body: string, actions: { label: string; primary?: boolean; onClick: () => void }[]): void {
  closeLobby();
  closeRoom();
  show(renderInfo({ badge, title, body, actions }), 'info');
}

const newDebate = { label: 'Find a new opponent', primary: true, onClick: () => startQueue() };
const home = { label: 'Home', onClick: () => void goHome() };

/** The site loads but live connections don't (typically an in-app browser): say so and how to get around it. */
function showCantConnect(): void {
  const inApp = /Twitter|FBAN|FBAV|Instagram|Line\/|TikTok|musical_ly|Snapchat|; wv\)/i.test(navigator.userAgent);
  showInfo(
    '!',
    'Couldn’t connect',
    inApp
      ? 'This in-app browser is blocking the live connection. Tap the ··· or share button at the top and choose Open in browser.'
      : 'The live connection couldn’t be opened. Try opening the site in Safari or Chrome, or on another network.',
    [{ label: 'Try again', primary: true, onClick: () => startQueue() }, home],
  );
}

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

// ---------- past debates: history, presence, chat / rematch requests ----------

/** Update the history entry of the room in progress (history.ts, this browser only). */
function record(f: (e: PastDebate) => PastDebate): void {
  const id = entryId;
  if (id) editHistory((l) => updateDebate(l, id, f));
}
const endEntry = (end: PastEnd) => record((e) => setEnd(e, end));

let onlineKeys = new Set<string>();
let pastView: ReturnType<typeof renderPast> | null = null;
let outgoing: { key: string; id?: string; timer: number; close: () => void } | null = null;
type Incoming = { id: string; key: string; kind: 'chat' | 'rematch'; until: number };
let incoming: Incoming[] = [];
let incomingOpen: { id: string; close: () => void } | null = null;

const REFUSED: Record<string, string> = {
  offline: 'They’re not online right now.',
  pending: 'You already asked. Wait for their answer.',
  cooldown: 'They said no a moment ago. Try again later.',
  limit: 'That’s a lot of requests. Try again later.',
  banned: 'You can’t send requests right now.',
  unknown: 'This debate is too old to contact them.',
};

const contacts: ContactsLink = startContacts(() => wsUrl('/ws/contacts'), contactKeys(loadHistory()), {
  onStatus: (online, gone) => {
    onlineKeys = online;
    if (gone.length) {
      const g = new Set(gone);
      editHistory((l) => l.map((e) => (e.key && g.has(e.key) ? { ...e, closed: true } : e)));
    }
    pastView?.setOnline(onlineKeys, contacts.connected());
  },
  onIncoming: (m) => {
    incoming = [...incoming.filter((i) => i.id !== m.id), { id: m.id, key: m.key, kind: m.kind, until: Date.now() + m.expiresIn }];
    showIncoming();
  },
  onReq: (m) => {
    if (outgoing && m.key === outgoing.key) {
      if (m.state === 'pending') {
        outgoing.id = m.id;
        return;
      }
      endOutgoing();
      if (m.why === 'unknown') editHistory((l) => l.map((e) => (e.key === m.key ? { ...e, closed: true } : e)));
      toast(m.state === 'declined' ? 'They said no this time.' : m.state === 'gone' ? 'They’re not available right now.' : REFUSED[m.why ?? 'offline'] ?? REFUSED.offline!, 3500);
      return;
    }
    if (m.state === 'gone') {
      toast('They’re not available any more.', 3000);
      if (phase === 'joining' && fromPast) void goPast();
    }
  },
  onClosed: (id) => {
    incoming = incoming.filter((i) => i.id !== id);
    if (incomingOpen?.id === id) {
      incomingOpen.close();
      incomingOpen = null;
      toast('The request was withdrawn.');
      showIncoming();
    }
  },
  onGo: (m) => {
    endOutgoing();
    incomingOpen?.close();
    incomingOpen = null;
    incoming = [];
    closeLobby();
    closeRoom();
    isInviteHost = false;
    isInvitee = false;
    fromPast = { kind: m.kind, key: m.key };
    show(h('main', { class: 'screen info' }, loader(), h('p', { class: 'sub' }, m.kind === 'chat' ? 'Opening the chat…' : 'Starting your rematch…')), 'joining');
    joinRoom(m.roomId, m.token);
  },
});

/** Register the keys of the past debates that can still be contacted. */
function syncKeys(): void {
  contacts.setKeys(contactKeys(loadHistory()));
}

function endOutgoing(): void {
  if (!outgoing) return;
  clearTimeout(outgoing.timer);
  outgoing.close();
  outgoing = null;
  queueMicrotask(showIncoming);
}

function askContact(e: PastDebate, kind: 'chat' | 'rematch'): void {
  if (outgoing || !e.key) return;
  if (!contacts.request(e.key, kind)) return toast('Not connected yet. Try again in a moment.');
  const close = openDialog({
    title: kind === 'rematch' ? 'Asking for a rematch…' : 'Asking to chat…',
    body: 'Waiting for them to say yes. They have a minute to answer.',
    buttons: [
      {
        label: 'Cancel',
        kind: 'ghost',
        onClick: () => {
          if (outgoing?.id) contacts.cancel(outgoing.id);
          endOutgoing();
        },
      },
    ],
  });
  const timer = window.setTimeout(() => {
    if (outgoing?.id) contacts.cancel(outgoing.id);
    endOutgoing();
    toast('No answer. Maybe next time.', 3000);
  }, 62_000);
  outgoing = { key: e.key, timer, close };
}

/** Show the next incoming request, but only on a calm screen (never mid-queue or mid-debate). */
function showIncoming(): void {
  if (incomingOpen || outgoing || !IDLE.has(phase)) return;
  const now = Date.now();
  incoming = incoming.filter((i) => i.until > now + 3000);
  const next = incoming.shift();
  if (!next) return;
  const entry = loadHistory().find((e) => e.key === next.key);
  if (!entry || entry.closed) {
    contacts.answer(next.id, false);
    return showIncoming();
  }
  const answer = (accept: boolean, blockThem = false) => {
    incomingOpen = null;
    contacts.answer(next.id, accept, blockThem);
    if (blockThem) {
      editHistory((l) => l.map((e) => (e.key === next.key ? { ...e, closed: true } : e)));
      syncKeys();
      if (phase === 'past') void goPast();
    }
    if (accept) show(h('main', { class: 'screen info' }, loader(), h('p', { class: 'sub' }, 'Starting…')), 'joining');
    else showIncoming();
  };
  const close = openDialog({
    title: next.kind === 'rematch' ? 'Rematch request' : 'Chat request',
    body:
      next.kind === 'rematch'
        ? `Your opponent from “${entry.topic}” wants a rematch: a new random topic and new sides, 2 minutes.`
        : `Your opponent from “${entry.topic}” wants to chat for up to 10 minutes. Same rules as debates, and chats are saved for 30 days too.`,
    buttons: [
      { label: 'Not now', kind: 'ghost', onClick: () => answer(false) },
      { label: 'Accept', kind: 'primary', onClick: () => answer(true) },
      {
        label: 'Don’t let them contact me',
        kind: 'link',
        onClick: async () => {
          const ok = await confirmDialog({
            title: 'Stop them contacting you?',
            body: 'They won’t see you online for this debate or be able to ask again. They aren’t told.',
            ok: 'Stop',
            danger: true,
          });
          answer(false, ok);
        },
      },
    ],
    onDismiss: () => answer(false),
  });
  incomingOpen = { id: next.id, close };
  window.setTimeout(() => {
    if (incomingOpen?.id !== next.id) return;
    close();
    incomingOpen = null;
    showIncoming();
  }, Math.max(0, next.until - Date.now()));
}

function goPast(): void {
  closeLobby();
  closeRoom();
  fromPast = null;
  entryId = null;
  const list = loadHistory();
  const v = renderPast({
    list,
    online: onlineKeys,
    connected: contacts.connected(),
    onChat: (e) => askContact(e, 'chat'),
    onRematch: (e) => askContact(e, 'rematch'),
    onBlock: async (e) => {
      const ok = await confirmDialog({
        title: 'Stop them contacting you?',
        body: 'They won’t see you online for this debate or be able to send you requests. They aren’t told. This can’t be undone.',
        ok: 'Stop',
        danger: true,
      });
      if (!ok || !e.key) return;
      contacts.block(e.key);
      editHistory((l) => l.map((x) => (x.id === e.id ? { ...x, closed: true } : x)));
      syncKeys();
      goPast();
    },
    onDelete: async (e) => {
      const ok = await confirmDialog({
        title: 'Delete this debate?',
        body: `“${e.topic}” and its messages are removed from this browser. You won’t be able to contact this person again.`,
        ok: 'Delete',
        cancel: 'Keep',
        danger: true,
      });
      if (!ok) return;
      editHistory((l) => l.filter((x) => x.id !== e.id));
      syncKeys();
      goPast();
    },
    onDeleteAll: async () => {
      const n = loadHistory().length;
      const ok = await confirmDialog({
        title: `Delete all ${n} past debate${n === 1 ? '' : 's'}?`,
        body: 'Every debate and its messages are removed from this browser, and nobody from them can contact you again.',
        ok: 'Delete all',
        cancel: 'Keep',
        danger: true,
      });
      if (!ok) return;
      editHistory(() => []);
      syncKeys();
      goPast();
    },
    onHome: () => void goHome(),
  });
  pastView = v;
  contacts.status();
  // Fresh online status while the list is open: one tiny message over the open socket, no HTTP requests.
  const timer = window.setInterval(() => document.visibilityState === 'visible' && contacts.status(), 30_000);
  show(v.el, 'past', () => {
    clearInterval(timer);
    pastView = null;
  });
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
    wsFailRounds = 0;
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
    if (++wsFailRounds >= 2) {
      wsFailRounds = 0;
      return showCantConnect();
    }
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
      queueView?.setAi(!!m.ai, !!m.aiResting);
      return;
    case 'matched':
      closeLobby();
      isInviteHost = false;
      isInvitee = false;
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
    isInvitee = false;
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
  isInvitee = true;
  show(h('main', { class: 'screen info' }, loader(), h('p', { class: 'sub' }, 'Joining your friend…')), 'joining');
  joinRoom(roomId);
}

// ---------- room ----------

function joinRoom(roomId: string, token?: string): void {
  lastRoomId = roomId;
  seat = null;
  lastMsgTs = 0;
  stopResume();
  connectRoom(roomId, token ? { token } : {}, false);
}

/** Can this screen survive a dropped connection? (The server holds the seat; see src/presence.ts.) */
function resumable(): boolean {
  return phase === 'reveal' || phase === 'debate' || phase === 'vote' || (phase === 'invite' && isInviteHost) || (phase === 'joining' && isInvitee);
}

function connectRoom(roomId: string, q: Record<string, string>, resuming: boolean): void {
  const ws = new WebSocket(wsUrl(`/ws/room/${roomId}`, q));
  roomWs = ws;
  let got = false;
  const stopPing = keepAlive(ws, () => {
    // Silent death: stop waiting for the browser to notice and handle it as a drop.
    try {
      ws.close(4002);
    } catch {
      /* ignore */
    }
    gone();
  });
  ws.onmessage = (e) => {
    if (typeof e.data !== 'string' || e.data === 'pong') return;
    got = true;
    handleRoom(JSON.parse(e.data) as ServerMsg);
  };
  ws.onclose = (ev) => gone(ev);
  function gone(ev?: CloseEvent): void {
    stopPing();
    if (roomWs !== ws) return;
    roomWs = null;
    const closedByRoom = ev?.code === 1000 && ev.reason === 'room closed';
    if (seat?.roomId === roomId && !closedByRoom && resumable()) return scheduleResume(roomId);
    if (resuming) return connectionLost();
    if (!got && !q.token) {
      history.replaceState(null, '', '/');
      return showInfo('–', 'This challenge has expired', 'The link is too old or the debate already started. Start a new one!', [newDebate, home]);
    }
    if (!got && fromPast) {
      toast('They didn’t join.', 3000);
      return goPast();
    }
    if (!got && !isInviteHost) return startQueue(); // room vanished before we got in: back to the queue
    if (phase === 'invite') return showInfo('–', 'Your challenge expired', 'Your friend didn’t show up in time.', [newDebate, home]);
    if (phase === 'reveal' || phase === 'debate' || phase === 'vote' || phase === 'joining') connectionLost();
  }
}

function scheduleResume(roomId: string): void {
  const now = Date.now();
  if (resumeUntil === null) {
    resumeUntil = now + (phase === 'invite' ? INVITE_RESUME_WINDOW_MS : RESUME_WINDOW_MS);
    resumeTries = 0;
    if (phase !== 'invite') toast('Connection lost. Reconnecting…', RESUME_WINDOW_MS);
  }
  if (now > resumeUntil) return connectionLost();
  const delay = Math.min(500 * 2 ** resumeTries, 4000);
  resumeTries++;
  clearTimeout(resumeTimer);
  resumeTimer = window.setTimeout(() => tryResume(roomId), delay);
}

function tryResume(roomId: string): void {
  clearTimeout(resumeTimer);
  if (!seat || seat.roomId !== roomId || roomWs || !resumable()) return;
  connectRoom(roomId, { resume: seat.key, since: String(lastMsgTs) }, true);
}

function stopResume(): void {
  clearTimeout(resumeTimer);
  resumeUntil = null;
  resumeTries = 0;
}

function connectionLost(): void {
  stopResume();
  if (phase === 'invite') return showInfo('–', 'Your challenge expired', 'Your friend didn’t show up in time.', [newDebate, home]);
  showInfo('!', 'Connection lost', 'The debate ended because the connection dropped.', [newDebate, home]);
}

// A phone tab in the background loses its socket and pauses timers: reconnect as soon as it's back in front.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && seat && !roomWs && resumeUntil !== null) tryResume(seat.roomId);
});

function handleRoom(m: ServerMsg): void {
  switch (m.t) {
    case 'waiting_friend':
      return;
    case 'seat':
      if (lastRoomId) seat = { roomId: lastRoomId, key: m.key };
      return;
    case 'resumed': {
      const wasDown = resumeUntil !== null && phase !== 'invite';
      stopResume();
      if (wasDown) toast('Reconnected', 1500);
      skew = m.now - Date.now();
      if (m.info) {
        opponentId = m.info.opponentId;
        current = { topic: m.info.topic, role: m.info.role, country: m.info.opponentCountry, ai: m.info.ai, chat: !!m.info.chat };
      }
      // Catch up if the room moved on while we were away.
      if (m.phase === 'reveal' && phase !== 'reveal' && m.info) {
        handleRoom({ t: 'reveal', topic: m.info.topic, role: m.info.role, endsAt: m.endsAt, opponentCountry: m.info.opponentCountry, opponentId: m.info.opponentId, ai: m.info.ai, now: m.now });
      } else if (m.phase === 'debate' && phase !== 'debate' && current) {
        handleRoom({ t: 'start', endsAt: m.endsAt });
      } else if (m.phase === 'vote' && phase !== 'vote' && current) {
        handleRoom({ t: 'end', reason: 'time', voteEndsAt: m.endsAt });
      }
      return;
    }
    case 'peer': {
      const secs = Math.round((m.graceMs ?? 20_000) / 1000);
      if (phase === 'debate') {
        debateView?.notice(m.away ? `Your opponent’s connection dropped. Waiting up to ${secs} seconds for them…` : 'They’re back.');
      } else if (m.away) {
        toast(isInvitee && phase === 'joining' ? 'Your friend stepped away. Waiting for them to come back…' : 'Your opponent’s connection dropped. Waiting for them…', 4000);
      } else {
        toast('They’re back.', 2000);
      }
      return;
    }
    case 'reveal': {
      history.replaceState(null, '', '/');
      skew = m.now - Date.now();
      opponentId = m.opponentId;
      current = { topic: m.topic, role: m.role, country: m.opponentCountry, ai: !!m.ai, chat: !!m.chat };
      if (m.chat) return; // a chat has no reveal: 'start' follows right away
      const v = renderReveal({ ...current, endsAt: m.endsAt - skew });
      show(v.el, 'reveal', v.stop);
      return;
    }
    case 'start': {
      if (!current) return;
      const cur = current;
      if (cur.chat) {
        // Chat messages go into the past debate it came from.
        const key = fromPast?.key;
        entryId = key ? (loadHistory().find((e) => e.key === key)?.id ?? null) : null;
      } else if (lastRoomId) {
        const id = lastRoomId;
        entryId = id;
        if (fromPast?.kind === 'rematch') fromPast = null; // from here on a rematch is a normal debate
        if (!loadHistory().some((e) => e.id === id)) {
          editHistory((l) => addDebate(l, { id, at: Date.now(), topic: cur.topic, role: cur.role, country: cur.country, ai: cur.ai }));
        }
      }
      const v = renderDebate({
        ...current,
        endsAt: m.endsAt - skew,
        onSend: (text) => sendRoom({ t: 'msg', text }),
        onTyping: () => sendRoom({ t: 'typing' }),
        onSkip: () => {
          endEntry('left');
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
          if (cur.chat) {
            // Reporting also stops them contacting you through this debate.
            const key = fromPast?.key;
            if (key) {
              contacts.block(key);
              editHistory((l) => l.map((e) => (e.key === key ? { ...e, closed: true } : e)));
              syncKeys();
            }
            toast('Thanks, reported. They can’t contact you again.');
            return goPast();
          }
          endEntry('left');
          toast('Thanks, reported. Finding you someone new.');
          startQueue();
        },
        onLeave: async () => {
          if (cur.chat) {
            // Only ask when something was written; an empty chat just closes.
            if (v.count() > 0) {
              const sure = await confirmDialog({ title: 'Leave this chat?', body: 'The chat ends for both of you.', ok: 'Leave', cancel: 'Stay', danger: true });
              if (!sure || phase !== 'debate') return;
            }
            sendRoom({ t: 'leave' });
            return goPast();
          }
          const ok = await confirmDialog({ title: 'Leave this debate?', body: current?.ai ? 'The AI wins by forfeit.' : 'Your opponent wins by forfeit.', ok: 'Leave', cancel: 'Stay', danger: true });
          if (!ok || phase !== 'debate') return;
          endEntry('left');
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
      if (cur.chat) {
        v.notice('Chat with your opponent from before. Same rules as debates: be kind, no personal details. Chats are saved for 30 days.');
        v.focus();
        return;
      }
      if (current.ai) v.notice('You’re debating an AI because no one else is online. It argues the other side.');
      v.notice(current.role === 'pro' ? 'Go! You agree with the statement. Opening argument?' : 'Go! You disagree with the statement. Hit them with your best shot.');
      v.focus();
      return;
    }
    case 'msg':
      lastMsgTs = Math.max(lastMsgTs, m.ts);
      debateView?.addMsg(m.from, m.text);
      record((e) => addMsg(e, { from: m.from, text: m.text, ts: m.ts, chat: current?.chat || undefined }));
      return;
    case 'contact': {
      // This debate's key for chat / rematch requests later (Past debates).
      const id = lastRoomId;
      if (!id || current?.chat) return;
      editHistory((l) => updateDebate(l, id, (e) => ({ ...e, key: m.key })));
      syncKeys();
      return;
    }
    case 'typing':
      debateView?.showTyping();
      return;
    case 'end': {
      if (current?.chat) {
        roomWs = null;
        const timeUp = m.reason === 'time';
        return showInfo('–', timeUp ? 'Chat ended' : 'They left the chat', timeUp ? 'Time’s up. You can ask for another one from Past debates.' : m.reason === 'drop' ? 'Their connection dropped.' : 'The chat is over.', [
          { label: 'Past debates', primary: true, onClick: () => goPast() },
          home,
        ]);
      }
      block(opponentId, LAST_OPPONENT_BLOCK_MS);
      if (m.reason === 'time' && current) {
        const v = renderVote({ topic: current.topic, ai: current.ai, voteEndsAt: (m.voteEndsAt ?? Date.now() + 15_000) - skew, onVote: (winner) => sendRoom({ t: 'vote', winner }) });
        show(v.el, 'vote', v.stop);
        return;
      }
      if (phase === 'debate') {
        // A forfeit result follows right away.
        debateView?.notice(m.reason === 'drop' ? 'Your opponent’s connection dropped.' : 'Your opponent left.');
        debateView?.lock();
        return;
      }
      if (m.reason === 'drop') return showInfo('–', 'Your opponent dropped', 'Their connection dropped before the debate started.', [newDebate, home]);
      showInfo('–', 'Your opponent left', 'They bailed before the debate started.', [newDebate, home]);
      return;
    }
    case 'result': {
      block(opponentId, LAST_OPPONENT_BLOCK_MS);
      const r = { outcome: m.outcome, topic: m.topic, role: m.role, forfeit: !!m.forfeit, dropped: !!m.dropped, country: current?.country ?? 'XX', ai: !!current?.ai };
      endEntry(r.forfeit ? 'opp-left' : r.outcome);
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
      if (fromPast) {
        toast('They didn’t join.', 3000);
        return goPast();
      }
      if (isInvitee) return showInfo('–', 'Your friend didn’t come back', 'They stepped away before the debate started. Start one of your own?', [newDebate, home]);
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
(window as unknown as { __dasBooted?: boolean }).__dasBooted = true; // index.html boot guard: the app is up
