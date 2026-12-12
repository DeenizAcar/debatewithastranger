export interface Env {
  ASSETS: Fetcher;
  LOBBY: DurableObjectNamespace;
  ROOM: DurableObjectNamespace;
  /** Past debates: presence and chat / rematch requests (contacts.ts). */
  CONTACTS: DurableObjectNamespace;
  EVENTS?: AnalyticsEngineDataset;
  /** Workers AI: the labeled AI opponent for quiet hours (see bot.ts). Optional: without it nobody gets the AI. */
  AI?: Ai;
  /** D1 chat log (see chatlog.ts). Optional: without it nothing is logged. */
  CHATLOG?: D1Database;
  CHATLOG_RETENTION_DAYS?: string;
  HASH_SECRET?: string;
  DEV_MODE?: string;
  DEBATE_SECONDS?: string;
  REVEAL_SECONDS?: string;
  REPORT_BAN_THRESHOLD?: string;
}

/** Headers the Worker attaches when forwarding to a Durable Object. */
export const H = {
  ipHash: 'x-ip-hash',
  ipHashPrev: 'x-ip-hash-prev',
  country: 'x-country',
  ref: 'x-ref',
} as const;

export function isDev(env: Env): boolean {
  return env.DEV_MODE === '1';
}

export const DEV_SECRET = 'dev-only-value';
const MIN_SECRET_LENGTH = 16;

/**
 * HASH_SECRET signs room tokens and salts IP hashes. Outside DEV_MODE a missing or weak secret is a hard error:
 * a public fallback would let anyone forge room tokens. The Worker turns the error into a 503 ("busy").
 */
export function secret(env: Env): string {
  const s = env.HASH_SECRET;
  if (isDev(env)) return s || DEV_SECRET;
  if (!s || s === DEV_SECRET || s.length < MIN_SECRET_LENGTH) {
    throw new Error(`HASH_SECRET is missing or weak (need ${MIN_SECRET_LENGTH}+ chars): run "npx wrangler secret put HASH_SECRET"`);
  }
  return s;
}

export function num(v: string | undefined, d: number): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
}

export type EventName = 'page_view' | 'queue_join' | 'match' | 'debate_finish' | 'card_share' | 'invite_create' | 'invite_join' | 'report' | 'ban' | 'ai_match' | 'feedback' | 'ai_call';

/** Anything that can keep a background promise alive: a DO's ctx or a Worker's ExecutionContext. */
export type Bg = { waitUntil(p: Promise<unknown>): void };

const TR_OFFSET_MS = 3 * 3_600_000; // Turkey is UTC+3 all year (no DST since 2016)

/** Day key for the counters, in Turkey time: YYYY-MM-DD. */
export function trDay(now: number): string {
  return new Date(now + TR_OFFSET_MS).toISOString().slice(0, 10);
}

export const EVENT_UPSERT =
  'INSERT INTO events_daily (day, event, ref, country, n) VALUES (?1, ?2, ?3, ?4, 1) ' +
  'ON CONFLICT (day, event, ref, country) DO UPDATE SET n = n + 1';

/**
 * Count one event. Goes to Analytics Engine (EVENTS) when bound, and to the D1 daily totals (CHATLOG,
 * table events_daily, migration 0002) when bound. Counting must never break the app: errors are swallowed.
 */
export function track(env: Env, bg: Bg, event: EventName, ref: string, country: string, now = Date.now()): void {
  const r = ref || 'direct';
  const c = country || 'XX';
  try {
    env.EVENTS?.writeDataPoint({ blobs: [event, r, c], doubles: [1], indexes: [event] });
  } catch {
    /* analytics must never break the app */
  }
  const db = env.CHATLOG;
  if (!db) return;
  try {
    bg.waitUntil(
      db
        .prepare(EVENT_UPSERT)
        .bind(trDay(now), event, r, c)
        .run()
        .catch((e) => console.error('event count failed', e)),
    );
  } catch (e) {
    console.error('event count failed', e);
  }
}

export function cleanRef(v: string | null | undefined): string {
  return (v || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
}
