// localStorage-backed preferences. Every access is wrapped: storage can be blocked (private mode, iframes).
import type { Gender, Pref } from '../../src/protocol';
import { sanitizeHistory, type PastDebate } from './history';
import { EMPTY_STREAK, nextStreak, sanitizeStreak, type Streak, type StreakEvent } from './streak';

function get<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function set(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export type Prefs = { gender: Gender | null; pref: Pref };

export function loadPrefs(): Prefs {
  const p = get<Prefs>('das.prefs', { gender: null, pref: 'any' });
  return { gender: p.gender === 'm' || p.gender === 'f' || p.gender === 'x' ? p.gender : null, pref: p.pref === 'same' ? 'same' : 'any' };
}
export function savePrefs(p: Prefs): void {
  set('das.prefs', p);
}

type Block = { id: string; until: number };

export function blockedIds(): string[] {
  const now = Date.now();
  const list = get<Block[]>('das.blocked', []).filter((b) => b.until > now);
  set('das.blocked', list);
  return list.map((b) => b.id);
}
export function block(id: string, ms: number): void {
  if (!/^[0-9a-f]{32}$/.test(id)) return;
  const now = Date.now();
  const list = get<Block[]>('das.blocked', []).filter((b) => b.until > now && b.id !== id);
  const existing = get<Block[]>('das.blocked', []).find((b) => b.id === id);
  list.push({ id, until: Math.max(now + ms, existing?.until ?? 0) });
  set('das.blocked', list.slice(-50));
}

/** Acquisition channel from ?ref=. The latest one wins; it's kept for later visits too. */
export function captureRef(): string {
  const url = new URL(location.href);
  const fromUrl = (url.searchParams.get('ref') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24);
  if (fromUrl) {
    set('das.ref', fromUrl);
    url.searchParams.delete('ref');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
    return fromUrl;
  }
  return get<string>('das.ref', '');
}

/** Win streak (streak.ts). With storage blocked this simply never counts. */
export function loadStreak(): Streak {
  return sanitizeStreak(get<unknown>('das.streak', EMPTY_STREAK));
}
export function recordStreak(ev: StreakEvent): Streak {
  const next = nextStreak(loadStreak(), ev);
  set('das.streak', next);
  return next;
}

/** Past debates (history.ts), only in this browser. */
export function loadHistory(): PastDebate[] {
  return sanitizeHistory(get<unknown>('das.history', []), Date.now());
}
export function saveHistory(list: PastDebate[]): void {
  set('das.history', list);
}
export function editHistory(f: (list: PastDebate[]) => PastDebate[]): PastDebate[] {
  const next = f(loadHistory());
  saveHistory(next);
  return next;
}
