// Site feedback: a short anonymous note from the footer form or the result screen, stored in D1 (table feedback,
// migration 0003) and deleted with the chat logs after CHATLOG_RETENTION_DAYS. No name, e-mail, IP or IP hash.
// The Lobby rate-limits it per hashed IP (FEEDBACK_PER_HOUR); it goes through the same filter as chat messages.
import type { Bg, Env } from './env';
import { filterMessage } from './moderation';
import { FEEDBACK_MAX_LEN } from './protocol';

export { FEEDBACK_MAX_LEN };
export const FEEDBACK_PER_HOUR = 5;
export type FeedbackSource = 'footer' | 'result';

export type FeedbackIn = { text: string; source: FeedbackSource; debateId: string | null };

/** Request body → a clean note, or why it was refused ('empty' | 'filtered' | 'invalid'). */
export function parseFeedback(body: unknown): { ok: true; fb: FeedbackIn } | { ok: false; code: 'empty' | 'filtered' | 'invalid' } {
  const b = (body ?? {}) as { text?: unknown; source?: unknown; debateId?: unknown };
  if (typeof b.text !== 'string' || b.text.length > FEEDBACK_MAX_LEN * 2) return { ok: false, code: 'invalid' };
  const source: FeedbackSource = b.source === 'result' ? 'result' : 'footer';
  const debateId = source === 'result' && typeof b.debateId === 'string' && /^[0-9a-f]{64}$/.test(b.debateId) ? b.debateId : null;
  const f = filterMessage(b.text.slice(0, FEEDBACK_MAX_LEN));
  if (!f.ok) return { ok: false, code: f.reason === 'contact' ? 'filtered' : 'empty' };
  return { ok: true, fb: { text: f.text, source, debateId } };
}

export function logFeedback(env: Env, bg: Bg, fb: FeedbackIn & { ts: number; country: string; ref: string }): void {
  const db = env.CHATLOG;
  if (!db) return;
  try {
    bg.waitUntil(
      db
        .prepare('INSERT INTO feedback (ts, text, country, ref, source, debate_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
        .bind(fb.ts, fb.text, fb.country || 'XX', fb.ref || 'direct', fb.source, fb.debateId)
        .run()
        .catch((e) => console.error('feedback write failed', e)),
    );
  } catch (e) {
    console.error('feedback write failed', e);
  }
}
