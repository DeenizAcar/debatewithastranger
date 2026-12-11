export interface Env {
  ASSETS: Fetcher;
  LOBBY: DurableObjectNamespace;
  ROOM: DurableObjectNamespace;
  EVENTS?: AnalyticsEngineDataset;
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

export type EventName = 'page_view' | 'queue_join' | 'match' | 'debate_finish' | 'card_share' | 'invite_create' | 'invite_join' | 'report' | 'ban';

export function track(env: Env, event: EventName, ref: string, country: string): void {
  try {
    env.EVENTS?.writeDataPoint({ blobs: [event, ref || 'direct', country || 'XX'], doubles: [1], indexes: [event] });
  } catch {
    /* analytics must never break the app */
  }
}

export function cleanRef(v: string | null | undefined): string {
  return (v || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
}
