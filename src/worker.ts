// Fetch router: /ws/lobby, /ws/room/:id, /api/*, /r/:id, static assets.
import { purgeOld } from './chatlog';
import { cleanRef, H, isDev, secret, track, type Env, type EventName } from './env';
import { dayKey, hashIp, sanitizeCountry } from './moderation';

export { Lobby } from './lobby';
export { Room } from './room';
export { Contacts } from './contacts';

const ROOM_ID_RE = /^[0-9a-f]{64}$/;
const CLIENT_EVENTS: ReadonlySet<EventName> = new Set(['page_view', 'card_share']);

type Identity = { ipHash: string; ipHashPrev: string; country: string };

async function identify(req: Request, env: Env, url: URL): Promise<Identity> {
  let ip = req.headers.get('cf-connecting-ip');
  // Local testing only: lets several tabs / bots on one machine look like different people.
  if (isDev(env) && url.searchParams.get('devip')) ip = `dev:${url.searchParams.get('devip')}`;
  // No shared fallback identity in production: everyone would look like one person (never matched, banned together).
  if (!ip) {
    if (!isDev(env)) throw new Error('cf-connecting-ip header missing');
    ip = '127.0.0.1';
  }
  const now = Date.now();
  const s = secret(env);
  const [ipHash, ipHashPrev] = await Promise.all([hashIp(ip, s, dayKey(now)), hashIp(ip, s, dayKey(now - 86_400_000))]);
  const cf = (req as Request & { cf?: { country?: string } }).cf;
  return { ipHash, ipHashPrev, country: sanitizeCountry(cf?.country) };
}

function forwardHeaders(id: Identity, ref: string, base?: Headers): Headers {
  const h = new Headers(base);
  h.set(H.ipHash, id.ipHash);
  h.set(H.ipHashPrev, id.ipHashPrev);
  h.set(H.country, id.country);
  h.set(H.ref, ref);
  return h;
}

function lobby(env: Env): DurableObjectStub {
  return env.LOBBY.get(env.LOBBY.idFromName('lobby'));
}

/** DO failures (e.g. Free plan quota exhausted) become a 503 the client shows as the "busy" screen. */
function busy(): Response {
  return Response.json({ t: 'busy' }, { status: 503, headers: { 'retry-after': '60' } });
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    const ref = cleanRef(url.searchParams.get('ref'));

    try {
      if (path === '/ws/lobby') {
        if (req.headers.get('upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
        const id = await identify(req, env, url);
        return await lobby(env).fetch('https://lobby/ws', { headers: forwardHeaders(id, ref, req.headers) });
      }

      if (path.startsWith('/ws/room/')) {
        if (req.headers.get('upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
        const roomId = path.slice('/ws/room/'.length);
        if (!ROOM_ID_RE.test(roomId)) return new Response('bad room', { status: 400 });
        const id = await identify(req, env, url);
        const token = url.searchParams.get('token') || '';
        const resume = url.searchParams.get('resume') || '';
        if (!token && !resume) {
          // Invite join (no token): banned users can't sneak in through friend links.
          const r = await lobby(env).fetch('https://lobby/banned', { headers: forwardHeaders(id, ref) });
          const { until } = (await r.json()) as { until: number };
          if (until) return Response.json({ t: 'banned', until }, { status: 403 });
        }
        const stub = env.ROOM.get(env.ROOM.idFromString(roomId));
        const target = new URL('https://room/ws');
        if (token) target.searchParams.set('token', token);
        if (/^[0-9a-f]{32}$/.test(resume)) {
          // Reconnect with the key the room gave this player (src/presence.ts).
          target.searchParams.set('resume', resume);
          target.searchParams.set('since', String(Number(url.searchParams.get('since')) || 0));
        }
        return await stub.fetch(target.toString(), { headers: forwardHeaders(id, ref, req.headers) });
      }

      if (path === '/ws/contacts') {
        // Past debates: one socket per open page that has past debates (src/contacts.ts).
        if (req.headers.get('upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
        const id = await identify(req, env, url);
        const r = await lobby(env).fetch('https://lobby/banned', { headers: forwardHeaders(id, ref) });
        const { until } = (await r.json()) as { until: number };
        const h = forwardHeaders(id, ref, req.headers);
        h.set('x-banned', until ? '1' : '0');
        return await env.CONTACTS.get(env.CONTACTS.idFromName('contacts')).fetch('https://contacts/ws', { headers: h });
      }

      if (path === '/api/online' && req.method === 'GET') {
        const r = await lobby(env).fetch('https://lobby/online');
        return new Response(r.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
      }

      if (path === '/api/invite' && req.method === 'POST') {
        const id = await identify(req, env, url);
        return await lobby(env).fetch('https://lobby/invite', { method: 'POST', headers: forwardHeaders(id, ref) });
      }

      if (path === '/api/feedback' && req.method === 'POST') {
        const body = await req.text();
        if (body.length > 4096) return Response.json({ err: 'invalid' }, { status: 413 });
        const id = await identify(req, env, url);
        const r = await lobby(env).fetch('https://lobby/feedback', { method: 'POST', headers: forwardHeaders(id, ref), body });
        return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
      }

      if (path === '/api/e' && req.method === 'POST') {
        const body = (await req.json().catch(() => ({}))) as { e?: string; ref?: string };
        const cf = (req as Request & { cf?: { country?: string } }).cf;
        if (CLIENT_EVENTS.has(body.e as EventName)) track(env, ctx, body.e as EventName, cleanRef(body.ref), sanitizeCountry(cf?.country));
        return new Response(null, { status: 204 });
      }

      if (path.startsWith('/api/')) return new Response('not found', { status: 404 });

      if (path.startsWith('/r/')) {
        // Friend invite link: serve the app with invite-specific preview text.
        const page = await env.ASSETS.fetch(new Request(new URL('/', url), req));
        return new HTMLRewriter()
          .on('meta[property="og:title"], meta[name="twitter:title"]', {
            element: (el) => void el.setAttribute('content', "You've been challenged to a debate"),
          })
          .on('meta[property="og:description"], meta[name="twitter:description"]', {
            element: (el) => void
              el.setAttribute('content', 'A friend wants to debate you. Random topic, random side, 2 minutes. Tap to accept.'),
          })
          .transform(page);
      }
    } catch (e) {
      console.error('worker error', path, e);
      return busy();
    }

    return env.ASSETS.fetch(req);
  },

  /** Daily cron (wrangler.jsonc triggers): delete chat logs older than CHATLOG_RETENTION_DAYS. */
  async scheduled(_ev: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(purgeOld(env).catch((e) => console.error('chatlog purge failed', e)));
  },
} satisfies ExportedHandler<Env>;
