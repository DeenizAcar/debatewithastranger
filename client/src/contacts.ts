// Past debates: one WebSocket to the Contacts object (src/contacts.ts) while the site is open, only for browsers
// that have past debates with someone. It registers this browser's per-debate keys; that is what makes you show
// as "online" to the people you debated, and lets them ask you for a chat or a rematch.
// Cost: one Worker request per page load (the socket). Status is asked over the socket, never polled over HTTP.
import type { ClientContactsMsg, ContactKind, ContactsMsg } from '../../src/protocol';

type Handlers = {
  onStatus: (online: Set<string>, gone: string[]) => void;
  onIncoming: (m: Extract<ContactsMsg, { t: 'incoming' }>) => void;
  onReq: (m: Extract<ContactsMsg, { t: 'req' }>) => void;
  onClosed: (id: string) => void;
  onGo: (m: Extract<ContactsMsg, { t: 'go' }>) => void;
};

export type ContactsLink = {
  /** Re-register keys (after a new debate, a delete or a block). Connects or disconnects as needed. */
  setKeys: (keys: string[]) => void;
  status: () => void;
  request: (key: string, kind: ContactKind) => boolean;
  cancel: (id: string) => void;
  answer: (id: string, accept: boolean, block?: boolean) => void;
  block: (key: string) => void;
  connected: () => boolean;
};

export function startContacts(url: () => string, initialKeys: string[], h: Handlers): ContactsLink {
  let keys = initialKeys;
  let ws: WebSocket | null = null;
  let retries = 0;
  let retryTimer = 0;
  let pingTimer = 0;

  const send = (m: ClientContactsMsg): boolean => {
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(m));
    return true;
  };

  const connect = () => {
    clearTimeout(retryTimer);
    if (ws || !keys.length) return;
    const sock = new WebSocket(url());
    ws = sock;
    sock.onopen = () => {
      retries = 0;
      send({ t: 'hello', keys });
      // Keep-alive: answered by the object's auto-response without waking it.
      pingTimer = window.setInterval(() => sock.readyState === WebSocket.OPEN && sock.send('ping'), 25_000);
    };
    sock.onmessage = (e) => {
      if (typeof e.data !== 'string' || e.data === 'pong') return;
      let m: ContactsMsg;
      try {
        m = JSON.parse(e.data) as ContactsMsg;
      } catch {
        return;
      }
      if (m.t === 'status') h.onStatus(new Set(m.online), m.gone);
      else if (m.t === 'incoming') h.onIncoming(m);
      else if (m.t === 'req') h.onReq(m);
      else if (m.t === 'closed') h.onClosed(m.id);
      else if (m.t === 'go') h.onGo(m);
    };
    sock.onclose = () => {
      clearInterval(pingTimer);
      if (ws !== sock) return;
      ws = null;
      h.onStatus(new Set(), []);
      if (!keys.length) return;
      retries++;
      // Slow backoff: presence is a nice-to-have, never worth many requests.
      retryTimer = window.setTimeout(connect, Math.min(2000 * 2 ** retries, 120_000));
    };
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !ws && keys.length) connect();
  });
  connect();

  return {
    setKeys(next) {
      keys = next;
      if (!keys.length) {
        const s = ws;
        ws = null;
        s?.close(1000);
        return;
      }
      if (ws?.readyState === WebSocket.OPEN) send({ t: 'hello', keys });
      else connect();
    },
    status: () => void send({ t: 'status' }),
    request: (key, kind) => send({ t: 'request', key, kind }),
    cancel: (id) => void send({ t: 'cancel', id }),
    answer: (id, accept, block) => void send({ t: 'answer', id, accept, block }),
    block: (key) => void send({ t: 'block', key }),
    connected: () => ws?.readyState === WebSocket.OPEN,
  };
}
