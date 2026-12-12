// Chat log: every debate that reaches the debate phase is written to D1 (binding CHATLOG) with its start time,
// topic, both sides, both country codes, every message and how it ended. Nothing that identifies a person is
// stored: no IP, no IP hash, no gender, no ref. Rows older than CHATLOG_RETENTION_DAYS (default 30) are
// deleted by the daily cron in worker.ts. Reading happens only offline: scripts/export-chats.mjs via wrangler.
//
// Logging must never break a debate: every call swallows its own errors, and with no CHATLOG binding
// (local runs without D1, or a deploy that has not set it up yet) the functions do nothing.
import { num, type Bg, type Env } from './env';
import type { EndReason, Outcome, Role } from './protocol';

export const DEFAULT_RETENTION_DAYS = 30;
const DAY_MS = 86_400_000;

export type Side = 'agree' | 'disagree';
export const sideOf = (r: Role): Side => (r === 'pro' ? 'agree' : 'disagree');

/** How a logged debate ended: 'time' = the clock ran out, 'skip' / 'left' = someone walked out, 'drop' = a connection dropped and didn't come back. */
export type LogEnd = EndReason;

export function retentionDays(env: Env): number {
  return Math.floor(num(env.CHATLOG_RETENTION_DAYS, DEFAULT_RETENTION_DAYS));
}

/** Debates that started before this instant (ms, UTC) are deleted. */
export function retentionCutoff(now: number, days: number): number {
  return now - days * DAY_MS;
}

function run(env: Env, bg: Bg, what: string, stmts: (db: D1Database) => D1PreparedStatement[]): void {
  const db = env.CHATLOG;
  if (!db) return;
  try {
    bg.waitUntil(db.batch(stmts(db)).catch((e) => console.error(`chatlog ${what} failed`, e)));
  } catch (e) {
    console.error(`chatlog ${what} failed`, e);
  }
}

export function logStart(
  env: Env,
  bg: Bg,
  d: { id: string; startedAt: number; mode: 'match' | 'invite' | 'ai' | 'rematch' | 'chat'; topic: string; roles: [Role, Role]; countries: [string, string] },
): void {
  run(env, bg, 'start', (db) => [
    db
      .prepare(
        'INSERT OR IGNORE INTO debates (id, started_at, mode, topic, side0, side1, country0, country1) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)',
      )
      .bind(d.id, d.startedAt, d.mode, d.topic, sideOf(d.roles[0]), sideOf(d.roles[1]), d.countries[0], d.countries[1]),
  ]);
}

export function logMessage(env: Env, bg: Bg, m: { id: string; ts: number; slot: 0 | 1; text: string }): void {
  run(env, bg, 'message', (db) => [
    db.prepare('INSERT INTO messages (debate_id, ts, slot, text) VALUES (?1, ?2, ?3, ?4)').bind(m.id, m.ts, m.slot, m.text),
  ]);
}

/** Debate phase is over: why it ended, and (for early exits) who left. */
export function logEnd(env: Env, bg: Bg, e: { id: string; endedAt: number; reason: LogEnd; by?: 0 | 1 }): void {
  run(env, bg, 'end', (db) => [
    db
      .prepare('UPDATE debates SET ended_at = ?2, end_reason = ?3, ended_by = ?4 WHERE id = ?1')
      .bind(e.id, e.endedAt, e.reason, e.by ?? null),
  ]);
}

/** Final outcome per slot (after the vote, or the forfeit win). Reports are noted too; reporting itself is unchanged. */
export function logResult(env: Env, bg: Bg, r: { id: string; outcomes: [Outcome | null, Outcome | null]; reported: [boolean, boolean] }): void {
  run(env, bg, 'result', (db) => [
    db
      .prepare('UPDATE debates SET outcome0 = ?2, outcome1 = ?3, reported0 = ?4, reported1 = ?5 WHERE id = ?1')
      .bind(r.id, r.outcomes[0], r.outcomes[1], r.reported[0] ? 1 : 0, r.reported[1] ? 1 : 0),
  ]);
}

/** Daily cron: drop debates (and their messages) and site feedback older than the retention period. */
export async function purgeOld(env: Env, now = Date.now()): Promise<void> {
  const db = env.CHATLOG;
  if (!db) return;
  const cutoff = retentionCutoff(now, retentionDays(env));
  await db.batch([
    db.prepare('DELETE FROM messages WHERE debate_id IN (SELECT id FROM debates WHERE started_at < ?1)').bind(cutoff),
    // messages whose debate row never got written (a failed start insert)
    db.prepare('DELETE FROM messages WHERE ts < ?1').bind(cutoff),
    db.prepare('DELETE FROM debates WHERE started_at < ?1').bind(cutoff),
  ]);
  // Separate from the batch: a database without migration 0003 must not stop the chat log purge.
  await db
    .prepare('DELETE FROM feedback WHERE ts < ?1')
    .bind(cutoff)
    .run()
    .catch((e) => console.error('feedback purge failed', e));
}
