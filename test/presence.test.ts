import { describe, expect, it } from 'vitest';
import { dueAway, missed, newKey, remember, REPLAY_KEEP, wakeAt, type LoggedMsg } from '../src/presence';

describe('reconnect rules', () => {
  it('wakes at the phase end or the earliest away deadline', () => {
    expect(wakeAt(1000, undefined)).toBe(1000);
    expect(wakeAt(1000, [null, null])).toBe(1000);
    expect(wakeAt(1000, [700, null])).toBe(700);
    expect(wakeAt(1000, [900, 600])).toBe(600);
    expect(wakeAt(1000, [1500, null])).toBe(1000);
  });
  it('finds whose grace ran out', () => {
    expect(dueAway(undefined, 10)).toBeNull();
    expect(dueAway([null, null], 10)).toBeNull();
    expect(dueAway([20, null], 10)).toBeNull();
    expect(dueAway([10, null], 10)).toBe(0);
    expect(dueAway([9, 5], 10)).toBe(1);
    expect(dueAway([null, 3], 10)).toBe(1);
  });
  it('keeps the last messages and replays only the missed ones from the player’s side', () => {
    let log: LoggedMsg[] = [];
    for (let i = 1; i <= REPLAY_KEEP + 5; i++) log = remember(log, { slot: (i % 2) as 0 | 1, text: `m${i}`, ts: i });
    expect(log.length).toBe(REPLAY_KEEP);
    expect(log[0]!.text).toBe('m6');
    const got = missed(log, REPLAY_KEEP + 3, 0);
    expect(got).toEqual([
      { from: 'me', text: `m${REPLAY_KEEP + 4}`, ts: REPLAY_KEEP + 4 },
      { from: 'them', text: `m${REPLAY_KEEP + 5}`, ts: REPLAY_KEEP + 5 },
    ]);
    expect(missed(undefined, 0, 1)).toEqual([]);
  });
  it('makes unguessable resume keys', () => {
    const a = newKey();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(newKey()).not.toBe(a);
  });
});
