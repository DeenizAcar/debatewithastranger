import { describe, expect, it } from 'vitest';
import { DEFAULT_RETENTION_DAYS, retentionCutoff, retentionDays, sideOf } from '../src/chatlog';
import type { Env } from '../src/env';
// @ts-expect-error plain JS script without types
import { exportSql, formatTranscript, localTime } from '../scripts/export-chats.mjs';

const env = (v?: string) => ({ CHATLOG_RETENTION_DAYS: v }) as unknown as Env;

describe('chat log', () => {
  it('maps roles to agree / disagree', () => {
    expect(sideOf('pro')).toBe('agree');
    expect(sideOf('con')).toBe('disagree');
  });

  it('retention: 30 days by default, configurable, junk falls back', () => {
    expect(retentionDays(env())).toBe(DEFAULT_RETENTION_DAYS);
    expect(retentionDays(env('7'))).toBe(7);
    expect(retentionDays(env('abc'))).toBe(30);
    expect(retentionDays(env('-3'))).toBe(30);
    expect(retentionCutoff(31 * 86_400_000, 30)).toBe(86_400_000);
  });

  it('shows times in Istanbul (UTC+3)', () => {
    expect(localTime(Date.UTC(2026, 11, 11, 12, 4, 5))).toBe('2026-12-11 15:04:05');
    expect(localTime(Date.UTC(2026, 11, 31, 21, 30, 0))).toBe('2027-01-01 00:30:00');
  });

  it('export query filters by start time and orders by start, debate, message time', () => {
    const sql = exportSql(1234.9);
    expect(sql).toContain('d.started_at >= 1234');
    expect(sql).toContain('ORDER BY d.started_at, d.id, m.ts, m.id');
  });

  it('formats debates oldest first with sides, countries, messages and ending', () => {
    const base = { mode: 'match', topic: 'Cereal is a soup.', side0: 'agree', side1: 'disagree', country0: 'TR', country1: 'DE' };
    const t0 = Date.UTC(2026, 11, 11, 9, 0, 0);
    const text = formatTranscript([
      { ...base, id: 'a', started_at: t0, ended_at: t0 + 120_000, end_reason: 'time', ended_by: null, outcome0: 'win', outcome1: 'lose', reported0: 0, reported1: 1, ts: t0 + 5000, slot: 0, text: 'Milk is broth.' },
      { ...base, id: 'a', started_at: t0, ended_at: t0 + 120_000, end_reason: 'time', ended_by: null, outcome0: 'win', outcome1: 'lose', reported0: 0, reported1: 1, ts: t0 + 9000, slot: 1, text: 'Soup is cooked.\nSecond line.' },
      { ...base, id: 'b', mode: 'invite', started_at: t0 + 600_000, ended_at: t0 + 630_000, end_reason: 'left', ended_by: 1, outcome0: 'win', outcome1: null, reported0: 0, reported1: 0, ts: null, slot: null, text: null },
    ]);
    expect(text).toContain('2026-12-11 12:00:00 (Europe/Istanbul)   random match');
    expect(text).toContain('A: AGREE, TR    B: DISAGREE, DE');
    expect(text).toContain('[12:00:05] A: Milk is broth.');
    expect(text).toContain('[12:00:09] B: Soup is cooked.\n           Second line.');
    expect(text).toContain('Ended: time ran out at 12:02:00   result: A win, B lose   reported by: B');
    expect(text).toContain('friend challenge');
    expect(text).toContain('Ended: B left at 12:10:30   result: A win, B -');
    expect(text.indexOf('random match')).toBeLessThan(text.indexOf('friend challenge'));
  });
});
