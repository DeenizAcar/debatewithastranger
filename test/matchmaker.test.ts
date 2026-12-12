import { describe, expect, it } from 'vitest';
import {
  assignRoles,
  compatible,
  onlineNow,
  findMatch,
  pickTopic,
  pushRecent,
  RateWindow,
  resolveVotes,
  toAbsVote,
  type SeekerInfo,
} from '../src/matchmaker';
import { filterMessage, hashIp, signRoomToken, verifyRoomToken } from '../src/moderation';
import topics from '../data/topics.json';
import { secret, type Env } from '../src/env';

const s = (o: Partial<SeekerInfo> & { ipHash: string }): SeekerInfo => ({ gender: 'x', pref: 'any', blocked: [], joinedAt: 0, ...o });

describe('compatible', () => {
  it('never matches the same IP', () => {
    expect(compatible(s({ ipHash: 'a' }), s({ ipHash: 'a' }))).toBe(false);
  });
  it('respects blocks in both directions, including yesterday’s hash', () => {
    expect(compatible(s({ ipHash: 'a', blocked: ['b'] }), s({ ipHash: 'b' }))).toBe(false);
    expect(compatible(s({ ipHash: 'a' }), s({ ipHash: 'b', blocked: ['a'] }))).toBe(false);
    expect(compatible(s({ ipHash: 'a', blocked: ['old'] }), s({ ipHash: 'b', ipHashPrev: 'old' }))).toBe(false);
  });
  it('same-gender preference', () => {
    const m = s({ ipHash: 'a', gender: 'm', pref: 'same' });
    expect(compatible(m, s({ ipHash: 'b', gender: 'f' }))).toBe(false);
    expect(compatible(m, s({ ipHash: 'b', gender: 'x' }))).toBe(false);
    expect(compatible(m, s({ ipHash: 'b', gender: 'm' }))).toBe(true);
    // the other side's preference counts too
    expect(compatible(s({ ipHash: 'b', gender: 'f' }), s({ ipHash: 'c', gender: 'f', pref: 'same' }))).toBe(true);
    expect(compatible(s({ ipHash: 'b', gender: 'm' }), s({ ipHash: 'c', gender: 'f', pref: 'same' }))).toBe(false);
  });
  it('"same" is ignored for gender x', () => {
    expect(compatible(s({ ipHash: 'a', gender: 'x', pref: 'same' }), s({ ipHash: 'b', gender: 'm' }))).toBe(true);
  });
});

describe('findMatch', () => {
  it('picks the oldest compatible seeker', () => {
    const me = s({ ipHash: 'me', joinedAt: 100 });
    const q = [me, s({ ipHash: 'x', joinedAt: 50 }), s({ ipHash: 'y', joinedAt: 10 }), s({ ipHash: 'me', joinedAt: 1 })];
    expect(findMatch(me, q)?.ipHash).toBe('y');
  });
  it('returns undefined when nobody fits', () => {
    const me = s({ ipHash: 'me', gender: 'f', pref: 'same' });
    expect(findMatch(me, [me, s({ ipHash: 'x', gender: 'm' })])).toBeUndefined();
  });
});

describe('topics', () => {
  it('has enough unique topics (more than the recent-topic window)', () => {
    expect(topics.length).toBeGreaterThanOrEqual(150);
    expect(new Set(topics.map((t) => t.id)).size).toBe(topics.length);
    expect(new Set(topics.map((t) => t.text)).size).toBe(topics.length);
  });
  it('stays away from politics, religion and identity', () => {
    const banned = /\b(god|religio|church|mosque|islam|christian|jew|politic|government|president|election|vote|war|abortion|gay|gender|race|racis|immigra|feminis|capitalis|communis|socialis|tax|gun|police|prison|death penalty|vegan|zoo|nation)/i;
    expect(topics.filter((t) => banned.test(t.text)).map((t) => t.text)).toEqual([]);
  });
  it('pickTopic avoids recent topics', () => {
    const recent = Array.from({ length: 50 }, (_, i) => i);
    for (let i = 0; i < 200; i++) expect(pickTopic(60, recent)).toBeGreaterThanOrEqual(50);
  });
  it('pushRecent keeps the last 50', () => {
    let r: number[] = [];
    for (let i = 0; i < 80; i++) r = pushRecent(r, i);
    expect(r).toHaveLength(50);
    expect(r[0]).toBe(30);
  });
});

describe('roles and votes', () => {
  it('assigns opposite roles', () => {
    expect(assignRoles(() => 0.1)).toEqual(['pro', 'con']);
    expect(assignRoles(() => 0.9)).toEqual(['con', 'pro']);
  });
  it('resolves votes per PLAN rules', () => {
    const v = (a: Parameters<typeof toAbsVote>[1], b: Parameters<typeof toAbsVote>[1]) => resolveVotes(toAbsVote(0, a), toAbsVote(1, b));
    expect(v('me', 'them')).toEqual(['win', 'lose']); // both say slot 0
    expect(v('them', 'me')).toEqual(['lose', 'win']); // both say slot 1
    expect(v('me', 'me')).toEqual(['disagree', 'disagree']);
    expect(v('draw', 'me')).toEqual(['draw', 'draw']);
    expect(v('them', 'them')).toEqual(['draw', 'draw']);
    expect(resolveVotes(null, null)).toEqual(['draw', 'draw']);
    expect(resolveVotes(1, null)).toEqual(['lose', 'win']);
  });
});

describe('rate limits & online', () => {
  it('sliding window', () => {
    const w = new RateWindow(2, 1000);
    expect(w.hit(0)).toBe(true);
    expect(w.hit(10)).toBe(true);
    expect(w.hit(20)).toBe(false);
    expect(w.hit(1001)).toBe(true);
  });
  it('online count: queue plus people in open debates, stale rooms dropped', () => {
    expect(onlineNow(3, [{ people: 2, at: 0 }, { people: 1, at: 1000 }, { people: 2, at: -999_999 }], 2000, 300_000)).toBe(6);
    expect(onlineNow(0, [], 0, 300_000)).toBe(0);
  });
});

describe('moderation', () => {
  it('blocks links, emails, phones and handles', () => {
    for (const t of ['go to https://x.com', 'www.site.org', 'mail me a@b.co', 'call +90 555 123 45 67', 'add me @cooluser', 'insta dot com: mysite.com']) {
      expect(filterMessage(t).ok, t).toBe(false);
    }
  });
  it('allows normal arguments with numbers', () => {
    const r = filterMessage('In 2024, about 45% of people worked 3 days remote.');
    expect(r).toEqual({ ok: true, text: 'In 2024, about 45% of people worked 3 days remote.' });
  });
  it('masks English and Turkish swearing without false positives', () => {
    expect(filterMessage('this is fucking dumb')).toEqual({ ok: true, text: 'this is *** dumb' });
    expect(filterMessage('Siktir git amk')).toEqual({ ok: true, text: '*** git ***' });
    expect(filterMessage('sh1t happens')).toEqual({ ok: true, text: '*** happens' });
    for (const ok of ['sıkıntı yok', 'I got a picture', 'classic assessment', 'Scunthorpe', 'malzeme']) {
      expect(filterMessage(ok)).toEqual({ ok: true, text: ok });
    }
  });
  it('rejects empty and trims long messages', () => {
    expect(filterMessage('   ').ok).toBe(false);
    const r = filterMessage('a'.repeat(900));
    expect(r.ok && r.text.length).toBe(500);
  });
});

describe('identity & tokens', () => {
  it('hashes IPs per day', async () => {
    const a = await hashIp('1.2.3.4', 'k', '2026-12-11');
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(await hashIp('1.2.3.4', 'k', '2026-12-11')).toBe(a);
    expect(await hashIp('1.2.3.4', 'k', '2026-12-12')).not.toBe(a);
  });
  it('signs and verifies room tokens', async () => {
    const t = await signRoomToken('k', 'room1', 1, 5000);
    expect(await verifyRoomToken('k', 'room1', t, 1000)).toBe(1);
    expect(await verifyRoomToken('k', 'room2', t, 1000)).toBeNull();
    expect(await verifyRoomToken('other', 'room1', t, 1000)).toBeNull();
    expect(await verifyRoomToken('k', 'room1', t, 6000)).toBeNull();
    expect(await verifyRoomToken('k', 'room1', t.replace(/^1/, '0'), 1000)).toBeNull();
  });
});

describe('secret', () => {
  const env = (o: Partial<Env>) => o as Env;
  it('falls back to the dev value only in DEV_MODE', () => {
    expect(secret(env({ DEV_MODE: '1' }))).toBe('dev-only-value');
    expect(secret(env({ DEV_MODE: '1', HASH_SECRET: 'x' }))).toBe('x');
  });
  it('throws in production when missing, public or weak', () => {
    expect(() => secret(env({}))).toThrow(/HASH_SECRET/);
    expect(() => secret(env({ DEV_MODE: '0' }))).toThrow(/HASH_SECRET/);
    expect(() => secret(env({ HASH_SECRET: 'dev-only-value' }))).toThrow(/HASH_SECRET/);
    expect(() => secret(env({ HASH_SECRET: 'short' }))).toThrow(/HASH_SECRET/);
  });
  it('returns a strong secret in production', () => {
    const s = 'a'.repeat(64);
    expect(secret(env({ HASH_SECRET: s }))).toBe(s);
  });
});
