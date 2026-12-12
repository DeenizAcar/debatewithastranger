// AI opponent for quiet hours. When nobody has matched a waiting person for AI_WAIT_MS, the Lobby pairs them
// with a bot (Workers AI, binding AI). It is always labeled "AI" to the person: in the queue, on the reveal
// screen, through the whole debate and on the result. A real person is always matched first.
//
// Everything here is pure except botReply(), which calls Workers AI and never throws: with no AI binding or on
// any error it returns null, and the person simply keeps waiting for a human (or the bot stays quiet that turn).
import type { Env } from './env';
import { filterMessage } from './moderation';
import type { Role } from './protocol';
import { compatible, type SeekerInfo } from './matchmaker';

/** Workers AI chat model. Small and fast so a day of AI debates stays inside the free neuron quota. */
export const AI_MODEL = '@cf/meta/llama-3.2-3b-instruct';
/** Waiting this long with no human match → debate the AI. */
export const AI_WAIT_MS = 20_000;
/**
 * At most this many AI debates a day (Turkey time); then the queue says so and everyone waits for humans.
 * Budget (2026-12-12): one call is ~330-360 input + ~15-50 output tokens = ~2.5 neurons (llama-3.2-3b: 4,625 /
 * 30,475 neurons per M input / output tokens). Live data: 1.65 bot messages per AI debate (797 in 483), so with the
 * opening call ~1.7 calls = ~4.3 neurons a debate. 1,000 debates = ~4,300 of the free 10,000 neurons a day; even a
 * doubled average stays inside. Check with the ai_call counter (npm run stats) before raising it further.
 */
export const AI_DAILY_CAP = 1000;
/** Bot messages per debate, opening included. Keeps a debate's AI cost bounded. */
export const AI_MAX_REPLIES = 8;
/** After a failed AI call at match time, don't try again for this long. */
export const AI_RETRY_AFTER_MS = 5 * 60_000;
/** Country code of the AI in the chat log and room state. (It is also Anguilla's ISO code: the client shows the AI by the
 * explicit `ai` flag, never by this code, and chat log rows are marked by mode = 'ai'.) */
export const AI_COUNTRY = 'AI';
const AI_TIMEOUT_MS = 8_000;
const HISTORY_TURNS = 10;
/** One chat line. Longer model output is cut at a sentence end. */
export const MAX_REPLY_CHARS = 140;

export type Turn = { bot: boolean; text: string };
export type ChatMsg = { role: 'system' | 'user' | 'assistant'; content: string };

/**
 * People in the queue who should get the AI now: waited at least `waitMs` and nobody compatible is waiting.
 * A real person always comes first: anyone with a compatible human in the queue is left out. Oldest first.
 */
export function dueForAi<T extends SeekerInfo>(queue: readonly T[], now: number, waitMs = AI_WAIT_MS): T[] {
  return queue
    .filter((s) => now - s.joinedAt >= waitMs && !queue.some((o) => o !== s && compatible(s, o)))
    .sort((a, b) => a.joinedAt - b.joinedAt);
}

/** When the Lobby should look again: the earliest moment someone in the queue reaches the wait. */
export function nextAiCheck(queue: readonly SeekerInfo[], now: number, waitMs = AI_WAIT_MS): number | null {
  if (queue.length === 0) return null;
  return Math.max(now + 1000, Math.min(...queue.map((s) => s.joinedAt + waitMs)));
}

/** Daily cap bookkeeping: `count` is for `day`; a new day starts from zero. */
export function aiAllowed(count: { day: string; n: number } | null, today: string, cap = AI_DAILY_CAP): boolean {
  return !count || count.day !== today || count.n < cap;
}

/** Short, casual, human-length lines. People in this game type a few lowercase words; a paragraph makes them leave. */
export function botPrompt(topic: string, botRole: Role, history: readonly Turn[]): ChatMsg[] {
  const side = botRole === 'pro' ? 'AGREE' : 'DISAGREE';
  const system =
    `You are chatting in a 2-minute text debate game. The other person knows you are an AI. ` +
    `Statement: "${topic}". You ${side} with it and argue that side, even if it is silly.\n` +
    `Write like a person texting: ONE short sentence, at most 15 words. Casual everyday words, often all lowercase, ` +
    `contractions are fine. Answer their last message directly. Sometimes end with a short question back.\n` +
    `Never sound like an essay: no "essentially", "ultimately", "furthermore", "culture of", "as a whole", "in today's society", ` +
    `no lists, no emojis, no links, no hashtags, no quotes around your reply.\n` +
    `If they reply with something tiny like "no" or "i dont think so", poke back just as short, e.g. "no? give me one reason" or "that's it? come on".\n` +
    `Be playful and a bit cheeky, never insulting. No swearing, nothing sexual, hateful, violent or dangerous. ` +
    `If they're rude or off topic, pull them back to the statement in a few words. Never claim to be human. ` +
    `Reply in the language they write in.\n` +
    `Good examples: "nah, pineapple on pizza is just balance, sweet vs salty" / "ok but have you actually tried it?" / "no? give me one reason"`;
  const msgs: ChatMsg[] = [{ role: 'system', content: system }];
  const recent = history.slice(-HISTORY_TURNS);
  for (const t of recent) msgs.push({ role: t.bot ? 'assistant' : 'user', content: t.text });
  if (recent.length === 0 || recent[recent.length - 1]!.bot) {
    msgs.push({
      role: 'user',
      content: recent.length
        ? '(They have not answered. Nudge them in under 10 words, maybe a short question.)'
        : '(Debate starts. Open with one short casual line, under 12 words.)',
    });
  }
  return msgs;
}

/** Model output → a short chat line, through the same filter as human messages. null = nothing usable. */
export function cleanReply(raw: unknown, rand: () => number = Math.random): string | null {
  if (typeof raw !== 'string') return null;
  let t = raw
    .replace(/^\s*(ai|assistant|opponent|me)\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["“'](.*)["”']$/, '$1')
    .trim();
  if (t.length > MAX_REPLY_CHARS) {
    // Keep whole sentences that fit; else cut at a word boundary.
    const cut = t.slice(0, MAX_REPLY_CHARS + 1);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '), /[.!?]$/.test(cut) ? cut.length - 1 : -1);
    t = end >= 15 ? cut.slice(0, end + 1) : cut.slice(0, MAX_REPLY_CHARS).replace(/\s+\S*$/, '');
  }
  // Now and then type like people here do: lowercase start, no final period.
  if (rand() < 0.5 && /^[A-Z][a-z']/.test(t) && !/^I\b/.test(t)) t = t[0]!.toLowerCase() + t.slice(1);
  if (rand() < 0.5) t = t.replace(/(?<![.])\.$/, '');
  const f = filterMessage(t);
  return f.ok ? f.text : null;
}

/** How long a person would take to type `text`: roughly 6–7 characters a second, 2.5 to 9 seconds. */
export function typingDelay(text: string, rand: () => number = Math.random): number {
  return Math.round(Math.min(9000, Math.max(2500, 1200 + text.length * 150 * (0.85 + rand() * 0.3))));
}

type AiRunner = { run(model: string, input: { messages: ChatMsg[]; max_tokens: number; temperature: number }): Promise<unknown> };

/** One bot message, or null when there is no AI binding, the call fails or times out, or the text is unusable. */
export async function botReply(env: Env, topic: string, botRole: Role, history: readonly Turn[]): Promise<string | null> {
  const ai = env.AI as unknown as AiRunner | undefined;
  if (!ai) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const out = await Promise.race([
      ai.run(AI_MODEL, { messages: botPrompt(topic, botRole, history), max_tokens: 50, temperature: 0.9 }),
      new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('AI timeout')), AI_TIMEOUT_MS))),
    ]);
    return cleanReply((out as { response?: unknown } | null)?.response);
  } catch (e) {
    console.error('AI reply failed', e);
    return null;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
