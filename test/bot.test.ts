import { describe, expect, it } from 'vitest';
import { AI_DAILY_CAP, AI_MODEL, AI_WAIT_MS, MAX_REPLY_CHARS, aiAllowed, botPrompt, botReply, cleanReply, dueForAi, nextAiCheck, typingDelay } from '../src/bot';
import type { Env } from '../src/env';
import type { SeekerInfo } from '../src/matchmaker';

const seeker = (ipHash: string, joinedAt: number, extra: Partial<SeekerInfo> = {}): SeekerInfo => ({
  gender: 'x',
  pref: 'any',
  ipHash,
  blocked: [],
  joinedAt,
  ...extra,
});

describe('AI opponent: who gets it', () => {
  const now = 100_000;

  it('only after waiting 20 seconds', () => {
    expect(AI_WAIT_MS).toBe(20_000);
    const q = [seeker('a', now - 19_999), seeker('b', now - 20_000, { blocked: ['a'] })];
    expect(dueForAi(q, now).map((s) => s.ipHash)).toEqual(['b']);
    expect(dueForAi([seeker('a', now - 19_999)], now)).toEqual([]);
  });

  it('a real person always comes first: two compatible people waiting never go to the AI', () => {
    const q = [seeker('a', now - 60_000), seeker('b', now - 45_000)];
    expect(dueForAi(q, now)).toEqual([]);
  });

  it('people who cannot be paired with anyone waiting get the AI, oldest first', () => {
    const q = [
      seeker('m', now - 30_000, { gender: 'm', pref: 'same' }),
      seeker('f', now - 50_000, { gender: 'f', pref: 'same' }),
    ];
    expect(dueForAi(q, now).map((s) => s.ipHash)).toEqual(['f', 'm']);
    // same person in two tabs is not a match either
    expect(dueForAi([seeker('a', now - 25_000), seeker('a', now - 21_000)], now)).toHaveLength(2);
  });

  it('next check is when the earliest person reaches 20 s, never in the past', () => {
    expect(nextAiCheck([], now)).toBeNull();
    expect(nextAiCheck([seeker('a', now - 5_000), seeker('b', now - 2_000)], now)).toBe(now + 15_000);
    expect(nextAiCheck([seeker('a', now - 90_000)], now)).toBe(now + 1000);
  });

  it('daily cap: 1,000 a day (Turkey time), new day starts over', () => {
    expect(AI_DAILY_CAP).toBe(1000);
    expect(aiAllowed(null, '2026-12-11')).toBe(true);
    expect(aiAllowed({ day: '2026-12-11', n: 999 }, '2026-12-11')).toBe(true);
    expect(aiAllowed({ day: '2026-12-11', n: 1000 }, '2026-12-11')).toBe(false);
    expect(aiAllowed({ day: '2026-12-10', n: 300 }, '2026-12-11')).toBe(true);
  });
});

describe('AI opponent: what it says', () => {
  it('prompt: the bot argues its side of the topic, opening or answering the latest point', () => {
    const open = botPrompt('Cereal is a soup.', 'con', []);
    expect(open[0]!.role).toBe('system');
    expect(open[0]!.content).toContain('"Cereal is a soup."');
    expect(open[0]!.content).toContain('You DISAGREE');
    expect(open[0]!.content).toMatch(/never insulting/);
    // short, casual, human: one sentence, ~15 words, no essay words, poke back at one-word answers
    expect(open[0]!.content).toMatch(/ONE short sentence, at most 15 words/);
    expect(open[0]!.content).toMatch(/lowercase/);
    for (const w of ['essentially', 'culture of', 'as a whole']) expect(open[0]!.content).toContain(`"${w}"`);
    expect(open[0]!.content).toContain('no? give me one reason');
    expect(open.at(-1)!.content).toMatch(/Open with one short casual line, under 12 words/);
    const reply = botPrompt('X', 'pro', [{ bot: true, text: 'a' }, { bot: false, text: 'b' }]);
    expect(reply.slice(1)).toEqual([{ role: 'assistant', content: 'a' }, { role: 'user', content: 'b' }]);
    const nudge = botPrompt('X', 'pro', [{ bot: false, text: 'b' }, { bot: true, text: 'a' }]);
    expect(nudge.at(-1)!.content).toMatch(/not answered.*under 10 words/);
    // long debates: only the latest turns go to the model
    const long = botPrompt('X', 'pro', Array.from({ length: 30 }, (_, i) => ({ bot: i % 2 === 1, text: String(i) })));
    expect(long.length).toBeLessThanOrEqual(12);
  });

  it('replies go through the same moderation as people: no links or handles, swearing masked', () => {
    const keep = () => 0.9; // no casual touch-ups
    expect(cleanReply('  AI: "Soup needs heat, pal."  ', keep)).toBe('Soup needs heat, pal.');
    expect(cleanReply('check example.com for proof', keep)).toBeNull();
    expect(cleanReply('ask @someone', keep)).toBeNull();
    expect(cleanReply('that is shit logic', keep)).toBe('that is *** logic');
    expect(cleanReply('', keep)).toBeNull();
    expect(cleanReply(undefined, keep)).toBeNull();
  });

  it('one short chat line: 140 characters at most, cut at a sentence end when possible', () => {
    const keep = () => 0.9;
    expect(MAX_REPLY_CHARS).toBe(140);
    const essay =
      'Pigeons essentially embody resilience. They thrive in cities and adapt to the culture of urban life as a whole, which deserves our respect and admiration.';
    expect(cleanReply(essay, keep)).toBe('Pigeons essentially embody resilience.');
    expect(cleanReply('Soup is hot. '.repeat(40), keep)!.length).toBeLessThanOrEqual(MAX_REPLY_CHARS);
    expect(cleanReply('Soup is hot. '.repeat(40), keep)).toMatch(/\.$/);
    const words = cleanReply('word '.repeat(60), keep)!;
    expect(words.length).toBeLessThanOrEqual(MAX_REPLY_CHARS);
    expect(words).not.toMatch(/\s$/);
  });

  it('sometimes types like people here: lowercase start, no final period (but keeps "I")', () => {
    const casual = () => 0.1;
    expect(cleanReply('Nah, cereal is breakfast.', casual)).toBe('nah, cereal is breakfast');
    expect(cleanReply('I disagree, soup is hot.', casual)).toBe('I disagree, soup is hot');
    expect(cleanReply('NASA would agree.', casual)).toBe('NASA would agree');
    expect(cleanReply('Really?', casual)).toBe('really?');
    expect(cleanReply('Wait...', casual)).toBe('wait...');
  });

  it('types at a human pace: 2.5 to 9 seconds', () => {
    expect(typingDelay('ok', () => 0.5)).toBe(2500);
    expect(typingDelay('x'.repeat(40), () => 0.5)).toBe(7200);
    expect(typingDelay('x'.repeat(300), () => 0.5)).toBe(9000);
  });

  it('calls Workers AI with the model constant', async () => {
    const calls: unknown[] = [];
    const env = { AI: { run: async (model: string, input: unknown) => (calls.push([model, input]), { response: 'Milk is not broth.' }) } } as unknown as Env;
    expect(await botReply(env, 'Cereal is a soup.', 'con', [])).toMatch(/^[Mm]ilk is not broth\.?$/);
    expect((calls[0] as [string])[0]).toBe(AI_MODEL);
  });

  it('AI missing, failing or returning junk: null, never throws', async () => {
    const quiet = console.error;
    console.error = () => {};
    try {
      expect(await botReply({} as Env, 'X', 'pro', [])).toBeNull();
      const broken = { AI: { run: async () => { throw new Error('3040: capacity'); } } } as unknown as Env;
      expect(await botReply(broken, 'X', 'pro', [])).toBeNull();
      const junk = { AI: { run: async () => ({ nope: 1 }) } } as unknown as Env;
      expect(await botReply(junk, 'X', 'pro', [])).toBeNull();
      const spam = { AI: { run: async () => ({ response: 'visit https://spam.example' }) } } as unknown as Env;
      expect(await botReply(spam, 'X', 'pro', [])).toBeNull();
    } finally {
      console.error = quiet;
    }
  });
});

describe('AI opponent in reports', () => {
  it('npm run stats shows ai_match; the chat export marks AI debates', async () => {
    // @ts-expect-error plain JS script without types
    const { formatStats } = await import('../scripts/stats.mjs');
    // @ts-expect-error plain JS script without types
    const { formatTranscript } = await import('../scripts/export-chats.mjs');
    const text = formatStats([{ day: '2026-12-11', ref: 'xbio', event: 'ai_match', country: 'TR', n: 4 }]);
    expect(text).toContain('Yapay zekayla eşleşen');
    expect(text).toContain('| 2026-12-11 | xbio | 0 | 0 | 0 | 4 | 0 | 0 |');
    const t0 = Date.UTC(2026, 11, 11, 9, 0, 0);
    const log = formatTranscript([
      { id: 'a', mode: 'ai', topic: 'T', side0: 'agree', side1: 'disagree', country0: 'TR', country1: 'AI', started_at: t0, ended_at: t0 + 120_000, end_reason: 'time', ended_by: null, outcome0: 'win', outcome1: null, reported0: 0, reported1: 0, ts: t0 + 1000, slot: 1, text: 'hi' },
    ]);
    expect(log).toContain('AI opponent (B is the AI)');
  });
});
