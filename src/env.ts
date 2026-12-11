export interface Env {
  ASSETS: Fetcher;
  LOBBY: DurableObjectNamespace;
  ROOM: DurableObjectNamespace;
  EVENTS?: AnalyticsEngineDataset;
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

export function secret(env: Env): string {
  return env.HASH_SECRET || 'dev-only-value';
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
