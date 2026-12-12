// Past debates: rules for "Chat" and "Rematch" requests between two people who debated (pure, tested).
//
// Every human debate gets a link with two random keys, one per player (contacts.ts). A key is a capability for
// that one pairing only: it says nothing about the person, is never shown, and is different for every debate.
// A player's page proves it holds a key by registering it; "online" means the other key of the pair is
// registered by an open page right now. Nothing starts until the other person accepts.

/** Links (and the keys) live as long as the chat log: 30 days. */
export const LINK_TTL_MS = 30 * 86_400_000;
/** An unanswered request expires after this. */
export const REQUEST_TTL_MS = 60_000;
/** Requests one person may send per hour (all links together). */
export const REQUESTS_PER_HOUR = 10;
/** Requests on one link per day, so one person can't keep pestering another. */
export const REQUESTS_PER_LINK_PER_DAY = 3;
/** After a "no", the same link can't ask again for a while. */
export const DECLINE_COOLDOWN_MS = 10 * 60_000;
/** Keys one page may register (newest past debates first). */
export const MAX_KEYS = 60;
/** How long a chat lasts. */
export const CHAT_SECONDS = 600;

export type RequestKind = 'chat' | 'rematch';
export type RequestState = 'pending' | 'accepted' | 'declined' | 'cancelled' | 'expired';
export type PastRequest = { ts: number; state: RequestState };

export const isKey = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v);
export const isKind = (v: unknown): v is RequestKind => v === 'chat' || v === 'rematch';

export type Refusal = 'banned' | 'offline' | 'unknown' | 'pending' | 'cooldown' | 'limit';

/**
 * May the holder of one key of a link send a request now?
 * blockedByOther: the other person chose "don't let them contact me" (reported to the requester as offline, so a
 * block is never revealed). otherOnline: the other key is registered by an open page.
 */
export function canRequest(o: {
  now: number;
  banned: boolean;
  linkCreated: number | null;
  blockedByOther: boolean;
  otherOnline: boolean;
  /** This link's requests in the last day, any direction. */
  recent: readonly PastRequest[];
  /** This person's requests in the last hour. */
  sentLastHour: number;
}): Refusal | null {
  if (o.banned) return 'banned';
  if (o.linkCreated === null || o.now - o.linkCreated > LINK_TTL_MS) return 'unknown';
  if (o.blockedByOther || !o.otherOnline) return 'offline';
  const day = o.recent.filter((r) => o.now - r.ts < 86_400_000);
  if (day.some((r) => r.state === 'pending' && o.now - r.ts < REQUEST_TTL_MS)) return 'pending';
  if (day.some((r) => r.state === 'declined' && o.now - r.ts < DECLINE_COOLDOWN_MS)) return 'cooldown';
  if (day.length >= REQUESTS_PER_LINK_PER_DAY || o.sentLastHour >= REQUESTS_PER_HOUR) return 'limit';
  return null;
}

/** A pending request still counts until it expires. */
export function liveState(r: PastRequest, now: number): RequestState {
  return r.state === 'pending' && now - r.ts >= REQUEST_TTL_MS ? 'expired' : r.state;
}

/** Keys a page sends when it registers: valid, unique, at most MAX_KEYS. */
export function cleanKeys(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter(isKey))].slice(0, MAX_KEYS);
}
