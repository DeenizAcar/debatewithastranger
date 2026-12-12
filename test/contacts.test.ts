import { describe, expect, it } from 'vitest';
import {
  canRequest,
  cleanKeys,
  DECLINE_COOLDOWN_MS,
  LINK_TTL_MS,
  liveState,
  MAX_KEYS,
  REQUEST_TTL_MS,
  REQUESTS_PER_HOUR,
  REQUESTS_PER_LINK_PER_DAY,
} from '../src/contactrules';
import { addDebate, addMsg, contactKeys, endText, HISTORY_MAX, MSGS_PER_ENTRY, sanitizeHistory, setEnd, updateDebate } from '../client/src/history';

const key = (n: number) => n.toString(16).padStart(32, '0');
const now = 10 * 86_400_000;
const base = { now, banned: false, linkCreated: now - 60_000, blockedByOther: false, otherOnline: true, recent: [], sentLastHour: 0 };

describe('chat / rematch requests', () => {
  it('allows a request to someone online', () => {
    expect(canRequest(base)).toBeNull();
  });

  it('refuses banned users, unknown or expired links, offline people', () => {
    expect(canRequest({ ...base, banned: true })).toBe('banned');
    expect(canRequest({ ...base, linkCreated: null })).toBe('unknown');
    expect(canRequest({ ...base, linkCreated: now - LINK_TTL_MS - 1 })).toBe('unknown');
    expect(canRequest({ ...base, otherOnline: false })).toBe('offline');
  });

  it('a block looks exactly like being offline', () => {
    expect(canRequest({ ...base, blockedByOther: true })).toBe('offline');
  });

  it('one pending request at a time, a cooldown after a no, and daily / hourly caps', () => {
    expect(canRequest({ ...base, recent: [{ ts: now - 5_000, state: 'pending' }] })).toBe('pending');
    expect(canRequest({ ...base, recent: [{ ts: now - REQUEST_TTL_MS - 1, state: 'pending' }] })).toBeNull();
    expect(canRequest({ ...base, recent: [{ ts: now - 60_000, state: 'declined' }] })).toBe('cooldown');
    expect(canRequest({ ...base, recent: [{ ts: now - DECLINE_COOLDOWN_MS - 1, state: 'declined' }] })).toBeNull();
    const day = Array.from({ length: REQUESTS_PER_LINK_PER_DAY }, (_, i) => ({ ts: now - 3_600_000 * (i + 1), state: 'accepted' as const }));
    expect(canRequest({ ...base, recent: day })).toBe('limit');
    expect(canRequest({ ...base, recent: day.map((r) => ({ ...r, ts: r.ts - 86_400_000 })) })).toBeNull();
    expect(canRequest({ ...base, sentLastHour: REQUESTS_PER_HOUR })).toBe('limit');
  });

  it('pending requests expire', () => {
    expect(liveState({ ts: now - REQUEST_TTL_MS, state: 'pending' }, now)).toBe('expired');
    expect(liveState({ ts: now - 1000, state: 'pending' }, now)).toBe('pending');
    expect(liveState({ ts: 0, state: 'declined' }, now)).toBe('declined');
  });

  it('keys from a page: valid, unique, capped', () => {
    expect(cleanKeys('x')).toEqual([]);
    expect(cleanKeys([key(1), key(1), 'nope', 5, 'A'.repeat(32)])).toEqual([key(1)]);
    expect(cleanKeys(Array.from({ length: 100 }, (_, i) => key(i)))).toHaveLength(MAX_KEYS);
  });
});

describe('past debates in the browser', () => {
  const d = (id: string, at: number, extra = {}) => ({ id, at, topic: `T ${id}`, role: 'pro' as const, country: 'TR', ai: false, ...extra });

  it('adds newest first, without duplicates, capped', () => {
    let l = addDebate([], d('a', 1));
    l = addDebate(l, d('b', 2));
    l = addDebate(l, d('a', 3));
    expect(l.map((e) => e.id)).toEqual(['a', 'b']);
    for (let i = 0; i < 50; i++) l = addDebate(l, d(`x${i}`, 10 + i));
    expect(l).toHaveLength(HISTORY_MAX);
  });

  it('keeps messages (capped), the first ending, and the key', () => {
    let l = addDebate([], d('a', 1));
    for (let i = 0; i < MSGS_PER_ENTRY + 10; i++) l = updateDebate(l, 'a', (e) => addMsg(e, { from: 'me', text: String(i), ts: i }));
    l = updateDebate(l, 'a', (e) => setEnd(e, 'win'));
    l = updateDebate(l, 'a', (e) => setEnd(e, 'left'));
    l = updateDebate(l, 'a', (e) => ({ ...e, key: key(7) }));
    expect(l[0]!.msgs).toHaveLength(MSGS_PER_ENTRY);
    expect(l[0]!.msgs[0]!.text).toBe('10');
    expect(l[0]!.end).toBe('win');
    expect(endText(l[0]!.end)).toBe('You won');
    expect(contactKeys(l)).toEqual([key(7)]);
  });

  it('only open human debates are contactable', () => {
    const l = [
      { ...d('a', 3, { key: key(1) }), end: null, msgs: [] },
      { ...d('b', 2, { key: key(2), closed: true }), end: null, msgs: [] },
      { ...d('c', 1, { key: key(3), ai: true }), end: null, msgs: [] },
      { ...d('e', 0), end: null, msgs: [] },
    ];
    expect(contactKeys(l)).toEqual([key(1)]);
  });

  it('drops junk and anything older than 30 days when loading', () => {
    const fresh = { ...d('a', now - 1000), end: 'draw', msgs: [{ from: 'them', text: 'hi', ts: 1 }, { from: 'x', text: 'bad' }], key: 'short' };
    const old = { ...d('b', now - 31 * 86_400_000), end: null, msgs: [] };
    const out = sanitizeHistory([fresh, old, null, { id: 3 }, 'junk'], now);
    expect(out).toHaveLength(1);
    expect(out[0]!.msgs).toHaveLength(1);
    expect(out[0]!.key).toBeUndefined();
    expect(out[0]!.end).toBe('draw');
    expect(sanitizeHistory('nope', now)).toEqual([]);
  });
});
