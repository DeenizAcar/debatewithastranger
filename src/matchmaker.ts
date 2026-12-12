// Pure matchmaking / game-logic helpers. No Cloudflare APIs here so vitest can run them in Node.
import type { Gender, Outcome, Pref, Role, VoteChoice } from './protocol';

export type SeekerInfo = {
  gender: Gender;
  pref: Pref;
  ipHash: string;
  /** Yesterday's hash of the same IP; lets a block survive the daily salt rotation. */
  ipHashPrev?: string;
  blocked: string[];
  joinedAt: number;
};

function ids(s: SeekerInfo): string[] {
  return s.ipHashPrev ? [s.ipHash, s.ipHashPrev] : [s.ipHash];
}

export function normalizePref(gender: Gender, pref: Pref): Pref {
  return gender === 'x' ? 'any' : pref;
}

export function compatible(a: SeekerInfo, b: SeekerInfo): boolean {
  if (a.ipHash === b.ipHash) return false;
  if (ids(b).some((h) => a.blocked.includes(h))) return false;
  if (ids(a).some((h) => b.blocked.includes(h))) return false;
  if (normalizePref(a.gender, a.pref) === 'same' && a.gender !== b.gender) return false;
  if (normalizePref(b.gender, b.pref) === 'same' && b.gender !== a.gender) return false;
  return true;
}

/** Oldest compatible waiting seeker for `newcomer`, or undefined. */
export function findMatch<T extends SeekerInfo>(newcomer: SeekerInfo, queue: readonly T[]): T | undefined {
  let best: T | undefined;
  for (const s of queue) {
    if (s === newcomer) continue;
    if (!compatible(newcomer, s)) continue;
    if (!best || s.joinedAt < best.joinedAt) best = s;
  }
  return best;
}

/** Pick a random topic index that is not among the recently used ones. */
export function pickTopic(count: number, recent: readonly number[], rand: () => number = Math.random): number {
  const recentSet = new Set(recent);
  const free: number[] = [];
  for (let i = 0; i < count; i++) if (!recentSet.has(i)) free.push(i);
  const pool = free.length ? free : Array.from({ length: count }, (_, i) => i);
  return pool[Math.floor(rand() * pool.length)]!;
}

export function pushRecent(recent: number[], idx: number, max = 50): number[] {
  const next = [...recent.filter((r) => r !== idx), idx];
  return next.length > max ? next.slice(next.length - max) : next;
}

/** Roles for slot 0 and slot 1. */
export function assignRoles(rand: () => number = Math.random): [Role, Role] {
  return rand() < 0.5 ? ['pro', 'con'] : ['con', 'pro'];
}

/** A vote converted to absolute terms: the slot (0/1) the voter thinks won, or 'draw'. */
export type AbsVote = 0 | 1 | 'draw' | null;

export function toAbsVote(voterSlot: 0 | 1, choice: VoteChoice): AbsVote {
  if (choice === 'draw') return 'draw';
  if (choice === 'me') return voterSlot;
  return voterSlot === 0 ? 1 : 0;
}

/**
 * Result rules (PLAN §6):
 *  - anyone says draw → draw
 *  - both pick the same person → that person wins
 *  - both pick themselves → disagree
 *  - each picks the other → draw (mutual respect)
 *  - only one vote → it stands; no votes → draw
 * Returns the outcome for slot 0 and slot 1.
 */
export function resolveVotes(v0: AbsVote, v1: AbsVote): [Outcome, Outcome] {
  if (v0 === 'draw' || v1 === 'draw') return ['draw', 'draw'];
  if (v0 === null && v1 === null) return ['draw', 'draw'];
  if (v0 === null || v1 === null || v0 === v1) {
    const winner = (v0 ?? v1) as 0 | 1;
    return winner === 0 ? ['win', 'lose'] : ['lose', 'win'];
  }
  if (v0 === 0 && v1 === 1) return ['disagree', 'disagree'];
  return ['draw', 'draw'];
}

/** Sliding-window counter used for rate limits. */
export class RateWindow {
  private hits: number[] = [];
  constructor(private readonly max: number, private readonly windowMs: number) {}
  /** Records a hit and returns true if it is allowed. */
  hit(now: number): boolean {
    const cutoff = now - this.windowMs;
    while (this.hits.length && this.hits[0]! <= cutoff) this.hits.shift();
    if (this.hits.length >= this.max) return false;
    this.hits.push(now);
    return true;
  }
}

/** Approximate online count: people in the queue + 2 per match still likely in a debate. */
/**
 * People online right now: waiting in the queue plus people in open debates (rooms report when they start and end;
 * 2 per debate between people, 1 per AI debate: the AI is not a person). A room that never reported its end is
 * dropped after maxAgeMs, so a lost message can't inflate the number.
 */
export function onlineNow(queueSize: number, live: Iterable<{ people: number; at: number }>, now: number, maxAgeMs: number): number {
  let n = queueSize;
  for (const r of live) if (now - r.at < maxAgeMs) n += r.people;
  return n;
}
