// Shared WebSocket protocol. Imported by both the Worker and the client.
// Every message is JSON: { t: string, ...data }.

export type Gender = 'm' | 'f' | 'x'; // x = prefer not to say
export type Pref = 'any' | 'same'; // 'same' only valid when gender !== 'x'
export type Role = 'pro' | 'con';
export type VoteChoice = 'me' | 'them' | 'draw';
export type Outcome = 'win' | 'lose' | 'draw' | 'disagree';
/** 'drop' = the connection dropped and didn't come back within the grace period. */
export type EndReason = 'time' | 'left' | 'skip' | 'drop';

export const MAX_MSG_LEN = 500;
export const FEEDBACK_MAX_LEN = 500;
export const TYPING_INTERVAL_MS = 3000;
export const VOTE_SECONDS = 15;
export const LAST_OPPONENT_BLOCK_MS = 60_000;
export const RELAX_PREF_AFTER_MS = 15_000;

// ---- Client → Server ----
export type ClientLobbyMsg =
  | { t: 'join'; gender: Gender; pref: Pref; blocked: string[] }
  | { t: 'leave' };

export type ClientRoomMsg =
  | { t: 'msg'; text: string }
  | { t: 'typing' }
  | { t: 'skip' }
  | { t: 'leave' }
  | { t: 'report'; reason: string }
  | { t: 'vote'; winner: VoteChoice };

// ---- Past debates: Client → Contacts (src/contacts.ts) ----
export type ContactKind = 'chat' | 'rematch';
export type ClientContactsMsg =
  /** Register this page's keys (one per past debate). Replaces the previous set. */
  | { t: 'hello'; keys: string[] }
  | { t: 'status' }
  | { t: 'request'; key: string; kind: ContactKind }
  | { t: 'cancel'; id: string }
  /** block: "don't let them contact me" (also declines). */
  | { t: 'answer'; id: string; accept: boolean; block?: boolean }
  | { t: 'block'; key: string };

export type ContactRefusal = 'banned' | 'offline' | 'unknown' | 'pending' | 'cooldown' | 'limit';

// ---- Past debates: Contacts → Client ----
export type ContactsMsg =
  /** online: own keys whose other person has the site open; gone: keys that expired. */
  | { t: 'status'; online: string[]; gone: string[] }
  /** Someone you debated asks for a chat or rematch. key: your key for that debate. */
  | { t: 'incoming'; id: string; key: string; kind: ContactKind; expiresIn: number }
  /** What happened to a request (yours, or one you answered). */
  | { t: 'req'; id?: string; key: string; state: 'pending' | 'declined' | 'gone' | 'refused'; why?: ContactRefusal; expiresIn?: number }
  /** A request you were shown was cancelled, expired or answered in another tab. */
  | { t: 'closed'; id: string }
  /** Accepted: both join this room. */
  | { t: 'go'; roomId: string; token: string; kind: ContactKind; key: string };

// ---- Server → Client ----
export type ErrCode = 'rate' | 'filtered' | 'invalid' | 'full' | 'expired';

export type ServerMsg =
  /** ai: if nobody turns up within AI_WAIT_MS, this person will debate the (labeled) AI. */
  /** aiResting: there is an AI, but today's AI debates are used up (only people now). */
  | { t: 'queue'; online: number; ai?: boolean; aiResting?: boolean }
  | { t: 'matched'; roomId: string; token: string; ai?: boolean }
  | { t: 'waiting_friend'; expiresAt: number }
  | {
      t: 'reveal';
      topic: string;
      role: Role;
      endsAt: number;
      opponentCountry: string;
      opponentId: string;
      /** The opponent is the AI (shown as such on every screen). */
      ai?: boolean;
      /** A chat between two people who debated before (Past debates): no sides, no vote. 'start' follows at once. */
      chat?: boolean;
      /** Server clock, so the client can correct for clock skew. */
      now: number;
    }
  | { t: 'start'; endsAt: number }
  /** Human debates: your key for this pairing, kept in Past debates for chat / rematch requests (src/contacts.ts). */
  | { t: 'contact'; key: string }
  /** Sent right after joining: reconnect to this room with ?resume=<key> if the socket drops. */
  | { t: 'seat'; key: string }
  /** After a reconnect: where the room is now (missed messages follow as normal 'msg'). */
  | {
      t: 'resumed';
      phase: 'waiting' | 'reveal' | 'debate' | 'vote';
      endsAt: number;
      now: number;
      info?: { topic: string; role: Role; opponentCountry: string; opponentId: string; ai: boolean; chat?: boolean };
    }
  /** The other player's connection dropped (away) or came back. graceMs: how long the room waits for them. */
  | { t: 'peer'; away: boolean; graceMs?: number }
  | { t: 'msg'; from: 'me' | 'them'; text: string; ts: number }
  | { t: 'typing' }
  | { t: 'end'; reason: EndReason; voteEndsAt?: number }
  /** forfeit: the opponent walked out; dropped: ...because their connection dropped and didn't come back. */
  | { t: 'result'; outcome: Outcome; topic: string; role: Role; forfeit?: boolean; dropped?: boolean }
  | { t: 'cancelled' } // opponent never showed up: go back to the queue
  | { t: 'reported' }
  | { t: 'err'; code: ErrCode }
  | { t: 'banned'; until: number }
  | { t: 'busy' };

export type InviteResponse = { roomId: string; token: string } | { t: 'banned'; until: number };

export function isRole(v: unknown): v is Role {
  return v === 'pro' || v === 'con';
}
