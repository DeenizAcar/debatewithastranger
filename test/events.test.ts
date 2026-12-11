import { describe, expect, it } from 'vitest';
import { purgeOld } from '../src/chatlog';
import { EVENT_UPSERT, track, trDay, type Env } from '../src/env';
// @ts-expect-error plain JS script without types
import { parseWranglerJson } from '../scripts/export-chats.mjs';
// @ts-expect-error plain JS script without types
import { checkStatsRow, formatStats, sinceDay, statsSql } from '../scripts/stats.mjs';

type Call = { sql: string; args: unknown[] };

/** Fake D1: records every prepared statement and what it was bound to. */
function fakeDb(fail?: 'prepare' | 'run') {
  const calls: Call[] = [];
  const db = {
    prepare(sql: string) {
      if (fail === 'prepare') throw new Error('prepare boom');
      const call: Call = { sql, args: [] };
      calls.push(call);
      const stmt = {
        bind: (...args: unknown[]) => ((call.args = args), stmt),
        run: () => (fail === 'run' ? Promise.reject(new Error('run boom')) : Promise.resolve({ success: true })),
      };
      return stmt;
    },
    batch: (stmts: unknown[]) => Promise.resolve(stmts),
  };
  return { db: db as unknown as D1Database, calls };
}

function fakeBg() {
  const pending: Promise<unknown>[] = [];
  return { bg: { waitUntil: (p: Promise<unknown>) => void pending.push(p) }, pending };
}

describe('event counters', () => {
  it('counts days in Turkey time (UTC+3)', () => {
    expect(trDay(Date.UTC(2026, 11, 11, 20, 59))).toBe('2026-12-11');
    expect(trDay(Date.UTC(2026, 11, 11, 21, 0))).toBe('2026-12-12');
    expect(trDay(Date.UTC(2026, 11, 31, 22, 0))).toBe('2027-01-01');
  });

  it('upserts one row per day, event, ref and country into D1, in the background', async () => {
    const { db, calls } = fakeDb();
    const { bg, pending } = fakeBg();
    const now = Date.UTC(2026, 11, 11, 22, 0);
    track({ CHATLOG: db } as unknown as Env, bg, 'page_view', 'xbio', 'TR', now);
    track({ CHATLOG: db } as unknown as Env, bg, 'ban', '', '', now);
    expect(pending).toHaveLength(2);
    await Promise.all(pending);
    expect(calls[0]).toEqual({ sql: EVENT_UPSERT, args: ['2026-12-12', 'page_view', 'xbio', 'TR'] });
    expect(calls[1]!.args).toEqual(['2026-12-12', 'ban', 'direct', 'XX']);
    expect(EVENT_UPSERT).toContain('ON CONFLICT (day, event, ref, country) DO UPDATE SET n = n + 1');
  });

  it('writes to Analytics Engine too when it is bound', () => {
    const points: unknown[] = [];
    const { bg, pending } = fakeBg();
    track({ EVENTS: { writeDataPoint: (p: unknown) => points.push(p) } } as unknown as Env, bg, 'match', 'x', 'DE');
    expect(points).toEqual([{ blobs: ['match', 'x', 'DE'], doubles: [1], indexes: ['match'] }]);
    expect(pending).toHaveLength(0); // no D1 bound: nothing in the background
  });

  it('never throws or rejects: broken AE, broken D1, nothing bound', async () => {
    const { bg, pending } = fakeBg();
    const brokenAe = { writeDataPoint: () => { throw new Error('ae boom'); } };
    const quiet = console.error;
    console.error = () => {};
    try {
      expect(() => track({ EVENTS: brokenAe, CHATLOG: fakeDb('prepare').db } as unknown as Env, bg, 'match', '', '')).not.toThrow();
      track({ CHATLOG: fakeDb('run').db } as unknown as Env, bg, 'match', '', '');
      await expect(Promise.all(pending)).resolves.toBeDefined();
      expect(() => track({} as Env, bg, 'page_view', '', '')).not.toThrow();
    } finally {
      console.error = quiet;
    }
  });

  it('the 30-day chat log purge leaves the counters alone', async () => {
    const { db, calls } = fakeDb();
    await purgeOld({ CHATLOG: db } as unknown as Env, Date.UTC(2026, 11, 11));
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c.sql).not.toMatch(/events_daily/);
  });
});

describe('stats script', () => {
  it('window starts at the right Turkey-time day', () => {
    const now = Date.UTC(2026, 11, 11, 22, 0); // 2026-12-12 01:00 in Istanbul
    expect(sinceDay(now, 1)).toBe('2026-12-12');
    expect(sinceDay(now, 3)).toBe('2026-12-10');
  });

  it('query is one line, filtered by day, and refuses odd input', () => {
    const sql = statsSql('2026-12-10');
    expect(sql).toContain("WHERE day >= '2026-12-10'");
    expect(sql).not.toContain('\n');
    expect(() => statsSql("x' OR 1=1 --")).toThrow();
  });

  it('reads counter rows from wrangler output', () => {
    const out = '[{"results":[{"day":"2026-12-11","ref":"x","event":"match","country":"TR","n":2}],"success":true}]';
    expect(parseWranglerJson(out, checkStatsRow)).toHaveLength(1);
    expect(() => parseWranglerJson('[{"results":[{"day":"2026-12-11"}],"success":true}]', checkStatsRow)).toThrow(/day\/event\/n/);
  });

  it('formats funnel per day and channel, other events per day, visits per country', () => {
    const r = (day: string, ref: string, event: string, country: string, n: number) => ({ day, ref, event, country, n });
    const text = formatStats([
      r('2026-12-11', 'direct', 'page_view', 'DE', 1),
      r('2026-12-11', 'direct', 'page_view', 'TR', 4),
      r('2026-12-11', 'direct', 'ban', 'XX', 1),
      r('2026-12-11', 'xbio', 'page_view', 'TR', 3),
      r('2026-12-11', 'xbio', 'queue_join', 'TR', 2),
      r('2026-12-11', 'xbio', 'match', 'TR', 2),
      r('2026-12-12', 'xbio', 'invite_create', 'TR', 1),
    ]);
    expect(text).toContain('| 2026-12-11 | direct | 5 | 0 | 0 | 0 | 0 | 0 |');
    expect(text).toContain('| 2026-12-11 | xbio | 3 | 2 | 2 | 0 | 0 | 0 |');
    expect(text).toContain('| 2026-12-11 | 0 | 0 | 0 | 1 | 0 |');
    expect(text).toContain('| 2026-12-12 | 1 | 0 | 0 | 0 | 0 |');
    expect(text.indexOf('| TR | 7 |')).toBeLessThan(text.indexOf('| DE | 1 |'));
    expect(formatStats([])).toMatch(/No events/);
  });
});
