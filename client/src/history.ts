// Past debates, kept only in this browser (localStorage "das.history"). Pure functions here (tested); store.ts
// reads and writes them. Nothing of this is sent to the server except the per-debate keys (see contacts.ts).
import type { Outcome, Role } from '../../src/protocol';

export const HISTORY_DAYS = 30;
export const HISTORY_MAX = 30;
export const MSGS_PER_ENTRY = 120;
const DAY_MS = 86_400_000;

export type PastMsg = { from: 'me' | 'them'; text: string; ts: number; chat?: boolean };
/** How a debate ended for me. 'left' = I walked out; 'opp-left' = they did (I won by forfeit). */
export type PastEnd = Outcome | 'left' | 'opp-left' | null;

export type PastDebate = {
  /** Room id of the debate. */
  id: string;
  at: number;
  topic: string;
  role: Role;
  country: string;
  ai: boolean;
  end: PastEnd;
  msgs: PastMsg[];
  /** Key for chat / rematch requests (human debates only). */
  key?: string;
  /** I chose "don't let them contact me", or the key expired. */
  closed?: boolean;
};

const isRole = (v: unknown): v is Role => v === 'pro' || v === 'con';
const ENDS = new Set(['win', 'lose', 'draw', 'disagree', 'left', 'opp-left']);

/** Drops anything malformed, older than HISTORY_DAYS or past HISTORY_MAX (newest first). */
export function sanitizeHistory(v: unknown, now: number): PastDebate[] {
  if (!Array.isArray(v)) return [];
  const out: PastDebate[] = [];
  for (const e of v as Partial<PastDebate>[]) {
    if (!e || typeof e.id !== 'string' || typeof e.topic !== 'string' || !isRole(e.role) || typeof e.at !== 'number') continue;
    if (now - e.at > HISTORY_DAYS * DAY_MS) continue;
    out.push({
      id: e.id,
      at: e.at,
      topic: e.topic,
      role: e.role,
      country: typeof e.country === 'string' ? e.country : 'XX',
      ai: !!e.ai,
      end: typeof e.end === 'string' && ENDS.has(e.end) ? (e.end as PastEnd) : null,
      msgs: Array.isArray(e.msgs)
        ? e.msgs.filter((m) => m && (m.from === 'me' || m.from === 'them') && typeof m.text === 'string').slice(-MSGS_PER_ENTRY)
        : [],
      key: typeof e.key === 'string' && /^[0-9a-f]{32}$/.test(e.key) ? e.key : undefined,
      closed: !!e.closed,
    });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, HISTORY_MAX);
}

export function addDebate(list: readonly PastDebate[], d: Omit<PastDebate, 'msgs' | 'end'>): PastDebate[] {
  return [{ ...d, end: null, msgs: [] }, ...list.filter((e) => e.id !== d.id)].slice(0, HISTORY_MAX);
}

export function updateDebate(list: readonly PastDebate[], id: string, f: (e: PastDebate) => PastDebate): PastDebate[] {
  return list.map((e) => (e.id === id ? f(e) : e));
}

export function addMsg(e: PastDebate, m: PastMsg): PastDebate {
  return { ...e, msgs: [...e.msgs, m].slice(-MSGS_PER_ENTRY) };
}

/** Sets how it ended, unless it already has a result (a late 'end' doesn't overwrite a 'win'). */
export function setEnd(e: PastDebate, end: PastEnd): PastDebate {
  return e.end ? e : { ...e, end };
}

/** Keys to register with the server: open human debates that have one (newest first). */
export function contactKeys(list: readonly PastDebate[]): string[] {
  return list.filter((e) => e.key && !e.closed && !e.ai).map((e) => e.key!);
}

export function endText(end: PastEnd): string {
  switch (end) {
    case 'win':
      return 'You won';
    case 'lose':
      return 'You lost';
    case 'draw':
      return 'Draw';
    case 'disagree':
      return 'You both claimed the win';
    case 'left':
      return 'You left';
    case 'opp-left':
      return 'You won by forfeit';
    default:
      return 'No result';
  }
}

/** "Today 14:05", "Yesterday 09:12", "3 Dec 21:40" in the viewer's own time zone. */
export function whenText(at: number, now: number): string {
  const d = new Date(at);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = (t: number) => new Date(t).toDateString();
  if (day(at) === day(now)) return `Today ${hm}`;
  if (day(at) === day(now - DAY_MS)) return `Yesterday ${hm}`;
  return `${d.getDate()} ${d.toLocaleString('en', { month: 'short' })} ${hm}`;
}
