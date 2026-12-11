import { describe, expect, it } from 'vitest';
import { EMPTY_STREAK, nextStreak, sanitizeStreak, streakEvent, streakText, type Streak, type StreakEvent } from '../client/src/streak';

const run = (evs: StreakEvent[], s: Streak = EMPTY_STREAK) => evs.reduce(nextStreak, s);
const human = (outcome: 'win' | 'lose' | 'draw' | 'disagree', forfeit = false) => streakEvent({ outcome, forfeit, ai: false });

describe('win streak', () => {
  it('wins against people count up; the best is kept', () => {
    expect(run(['win', 'win', 'win'])).toEqual({ cur: 3, best: 3 });
    expect(streakText(3)).toBe('3 wins in a row');
  });

  it('a loss resets to 0 but keeps the record', () => {
    expect(run(['win', 'win', 'win', 'lose', 'win'])).toEqual({ cur: 1, best: 3 });
  });

  it('draw and "couldn’t agree" leave it alone', () => {
    expect(human('draw')).toBe('none');
    expect(human('disagree')).toBe('none');
    expect(run(['win', 'win', human('draw'), human('disagree')])).toEqual({ cur: 2, best: 2 });
  });

  it('opponent walked out: no +1, no reset; walking out yourself: reset', () => {
    expect(human('win', true)).toBe('none');
    expect(run(['win', 'win', human('win', true)])).toEqual({ cur: 2, best: 2 });
    expect(run(['win', 'win', 'quit'])).toEqual({ cur: 0, best: 2 });
  });

  it('debates against the AI never change it', () => {
    for (const outcome of ['win', 'lose', 'draw', 'disagree'] as const) {
      for (const forfeit of [false, true]) expect(streakEvent({ outcome, forfeit, ai: true })).toBe('none');
    }
    expect(run(['win', 'win', streakEvent({ outcome: 'lose', forfeit: false, ai: true })])).toEqual({ cur: 2, best: 2 });
    expect(human('win')).toBe('win');
    expect(human('lose')).toBe('lose');
  });

  it('junk in storage becomes a clean streak', () => {
    expect(sanitizeStreak(null)).toEqual({ cur: 0, best: 0 });
    expect(sanitizeStreak({ cur: '5', best: -1 })).toEqual({ cur: 0, best: 0 });
    expect(sanitizeStreak({ cur: 4, best: 2 })).toEqual({ cur: 4, best: 4 });
    expect(sanitizeStreak({ cur: 1.5, best: 7 })).toEqual({ cur: 0, best: 7 });
  });
});
