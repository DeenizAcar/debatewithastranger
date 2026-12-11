import { describe, expect, it } from 'vitest';
import { purgeOld } from '../src/chatlog';
import type { Env } from '../src/env';
import { FEEDBACK_MAX_LEN, FEEDBACK_PER_HOUR, logFeedback, parseFeedback } from '../src/feedback';
import { RateWindow } from '../src/matchmaker';
// @ts-expect-error plain JS script without types
import { checkFeedbackRow, feedbackSql, formatFeedback } from '../scripts/feedback.mjs';
// @ts-expect-error plain JS script without types
import { formatStats } from '../scripts/stats.mjs';

const ID = 'a'.repeat(64);

describe('site feedback', () => {
  it('accepts a short anonymous note, masks swearing, keeps the debate id only from the result screen', () => {
    expect(parseFeedback({ text: '  love it,   more topics  ', source: 'footer' })).toEqual({
      ok: true,
      fb: { text: 'love it, more topics', source: 'footer', debateId: null },
    });
    expect(parseFeedback({ text: 'this shit is fun', source: 'result', debateId: ID })).toEqual({
      ok: true,
      fb: { text: 'this *** is fun', source: 'result', debateId: ID },
    });
    expect(parseFeedback({ text: 'x', source: 'footer', debateId: ID })).toMatchObject({ fb: { debateId: null } });
    expect(parseFeedback({ text: 'x', source: 'result', debateId: 'nope' })).toMatchObject({ fb: { debateId: null } });
    expect(parseFeedback({ text: 'x', source: 'evil' })).toMatchObject({ fb: { source: 'footer' } });
  });

  it('500 characters at most; links, emails and handles refused; empty refused', () => {
    expect(FEEDBACK_MAX_LEN).toBe(500);
    const long = parseFeedback({ text: 'a'.repeat(700) });
    expect(long.ok && long.fb.text.length).toBe(500);
    expect(parseFeedback({ text: 'a'.repeat(1001) })).toEqual({ ok: false, code: 'invalid' });
    expect(parseFeedback({ text: 'see https://spam.example' })).toEqual({ ok: false, code: 'filtered' });
    expect(parseFeedback({ text: 'mail me at a@b.co' })).toEqual({ ok: false, code: 'filtered' });
    expect(parseFeedback({ text: 'follow @me' })).toEqual({ ok: false, code: 'filtered' });
    expect(parseFeedback({ text: '   ' })).toEqual({ ok: false, code: 'empty' });
    expect(parseFeedback(null)).toEqual({ ok: false, code: 'invalid' });
  });

  it('spam limit: 5 an hour per person', () => {
    expect(FEEDBACK_PER_HOUR).toBe(5);
    const w = new RateWindow(FEEDBACK_PER_HOUR, 3_600_000);
    const hits = Array.from({ length: 6 }, (_, i) => w.hit(1000 + i));
    expect(hits).toEqual([true, true, true, true, true, false]);
    expect(w.hit(1000 + 3_600_001)).toBe(true);
  });

  it('stored without IP or name; never throws', async () => {
    const calls: { sql: string; args: unknown[] }[] = [];
    const pending: Promise<unknown>[] = [];
    const db = {
      prepare: (sql: string) => {
        const c = { sql, args: [] as unknown[] };
        calls.push(c);
        const st = { bind: (...a: unknown[]) => ((c.args = a), st), run: () => Promise.resolve() };
        return st;
      },
    };
    logFeedback({ CHATLOG: db } as unknown as Env, { waitUntil: (p) => void pending.push(p) }, { ts: 5, text: 'hi', source: 'footer', debateId: null, country: '', ref: '' });
    await Promise.all(pending);
    expect(calls[0]!.sql).toMatch(/INSERT INTO feedback \(ts, text, country, ref, source, debate_id\)/);
    expect(calls[0]!.args).toEqual([5, 'hi', 'XX', 'direct', 'footer', null]);
    expect(() => logFeedback({} as Env, { waitUntil: () => {} }, { ts: 5, text: 'hi', source: 'footer', debateId: null, country: '', ref: '' })).not.toThrow();
  });

  it('deleted after 30 days like the chat log; a missing table does not stop the chat purge', async () => {
    const sqls: string[] = [];
    const db = {
      prepare: (sql: string) => {
        sqls.push(sql);
        const st = { bind: () => st, run: () => (sql.includes('feedback') ? Promise.reject(new Error('no such table: feedback')) : Promise.resolve()) };
        return st;
      },
      batch: () => Promise.resolve([]),
    };
    const quiet = console.error;
    console.error = () => {};
    try {
      await expect(purgeOld({ CHATLOG: db } as unknown as Env, 40 * 86_400_000)).resolves.toBeUndefined();
    } finally {
      console.error = quiet;
    }
    expect(sqls).toContain('DELETE FROM feedback WHERE ts < ?1');
  });

  it('npm run feedback lists notes oldest first with time, country, channel and source', () => {
    expect(feedbackSql(1234.7)).toBe('SELECT ts, text, country, ref, source, debate_id FROM feedback WHERE ts >= 1234 ORDER BY ts, id LIMIT 2000');
    expect(() => checkFeedbackRow({ ts: 1 })).toThrow(/ts\/text/);
    const t = Date.UTC(2026, 11, 11, 9, 0, 0);
    const out = formatFeedback([
      { ts: t, text: 'more topics', country: 'TR', ref: 'xbio', source: 'footer', debate_id: null },
      { ts: t + 60_000, text: 'AI was fun', country: 'DE', ref: 'direct', source: 'result', debate_id: ID },
    ]);
    expect(out).toContain('2026-12-11 12:00:00  TR  ref=xbio  (footer)\n  more topics');
    expect(out).toContain('(result screen, debate aaaaaaaaaaaa…)');
    expect(out.indexOf('more topics')).toBeLessThan(out.indexOf('AI was fun'));
    expect(formatFeedback([])).toMatch(/No feedback/);
  });

  it('npm run stats shows the feedback count', () => {
    const text = formatStats([{ day: '2026-12-11', ref: 'direct', event: 'feedback', country: 'TR', n: 2 }]);
    expect(text).toContain('| Tarih | Davet oluşturma | Davetten katılan | Rapor | Ban | Geri bildirim |');
    expect(text).toContain('| 2026-12-11 | 0 | 0 | 0 | 0 | 2 |');
  });
});
