// Win streak ("3 wins in a row"), kept only in this browser (store.ts → localStorage). Nothing is sent anywhere.
// Pure rules here so they can be tested without a browser.
//
// What a finished debate does to the streak:
//   - win against a person (both votes agree, or the only vote says so)  → +1
//   - lose                                                              → 0
//   - draw, "couldn't agree" (both claim the win)                       → unchanged: nobody beat you
//   - opponent walked out (forfeit win)                                 → unchanged: you didn't win the argument,
//                                                                          but you did nothing wrong either
//   - you walked out yourself (Leave or Next mid-debate)                → 0
//   - debates against the AI                                            → unchanged, whatever happens
//   - cancelled before the debate, connection lost, reporting someone   → unchanged
import type { Outcome } from '../../src/protocol';

export type Streak = { cur: number; best: number };
export type StreakEvent = 'win' | 'lose' | 'quit' | 'none';

export const EMPTY_STREAK: Streak = { cur: 0, best: 0 };
/** Shown from this many wins in a row. */
export const SHOW_STREAK_FROM = 2;

export function streakEvent(o: { outcome: Outcome; forfeit: boolean; ai: boolean }): StreakEvent {
  if (o.ai || o.forfeit) return 'none';
  if (o.outcome === 'win') return 'win';
  if (o.outcome === 'lose') return 'lose';
  return 'none';
}

export function nextStreak(s: Streak, ev: StreakEvent): Streak {
  switch (ev) {
    case 'win': {
      const cur = s.cur + 1;
      return { cur, best: Math.max(s.best, cur) };
    }
    case 'lose':
    case 'quit':
      return { cur: 0, best: s.best };
    default:
      return s;
  }
}

/** Anything odd from storage becomes a clean streak. */
export function sanitizeStreak(v: unknown): Streak {
  const o = (v ?? {}) as { cur?: unknown; best?: unknown };
  const n = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < 1e6 ? x : 0);
  const cur = n(o.cur);
  return { cur, best: Math.max(n(o.best), cur) };
}

export function streakText(n: number): string {
  return `${n} wins in a row`;
}
