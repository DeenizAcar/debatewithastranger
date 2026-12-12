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
      /** Server clock, so the client can correct for clock skew. */
      now: number;
    }
  | { t: 'start'; endsAt: number }
  /** Sent right after joining: reconnect to this room with ?resume=<key> if the socket drops. */
  | { t: 'seat'; key: string }
  /** After a reconnect: where the room is now (missed messages follow as normal 'msg'). */
  | {
      t: 'resumed';
      phase: 'waiting' | 'reveal' | 'debate' | 'vote';
      endsAt: number;
      now: number;
      info?: { topic: string; role: Role; opponentCountry: string; opponentId: string; ai: boolean };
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
