// Reconnect rules for a room (pure, tested). A dropped socket is not a walk-out: the player is "away" until a
// deadline, and can come back with the resume key they got when they joined (mobile tabs in the background,
// a flaky network, switching apps to send an invite link).

export type Slot = 0 | 1;
/** Per slot: when the away player's grace runs out (UTC ms), or null while connected. */
export type Away = [number | null, number | null];
export type LoggedMsg = { slot: Slot; text: string; ts: number };

/** Grace for a dropped connection once the debate is on (reveal, debate). */
export const GRACE_MS = 20_000;
/** An invite host who left to send the link: how long the friend waits for them once the friend is in. */
export const HOST_RETURN_MS = 60_000;
/** Messages kept for the replay on reconnect. */
export const REPLAY_KEEP = 40;

export const noAway = (): Away => [null, null];

/** When the room's alarm should fire: the phase end or the earliest away deadline. */
export function wakeAt(phaseEndsAt: number, away: Away | undefined): number {
  let t = phaseEndsAt;
  for (const a of away ?? []) if (a !== null && a < t) t = a;
  return t;
}

/** The slot whose grace has run out (the earliest one), or null. */
export function dueAway(away: Away | undefined, now: number): Slot | null {
  let best: Slot | null = null;
  for (const s of [0, 1] as const) {
    const a = away?.[s] ?? null;
    if (a !== null && a <= now && (best === null || a < away![best]!)) best = s;
  }
  return best;
}

export function remember(log: readonly LoggedMsg[] | undefined, m: LoggedMsg): LoggedMsg[] {
  return [...(log ?? []), m].slice(-REPLAY_KEEP);
}

/** Messages the returning player missed (sent after `since`), from their point of view. */
export function missed(log: readonly LoggedMsg[] | undefined, since: number, slot: Slot): { from: 'me' | 'them'; text: string; ts: number }[] {
  return (log ?? []).filter((m) => m.ts > since).map((m) => ({ from: m.slot === slot ? 'me' : 'them', text: m.text, ts: m.ts }));
}

/** Resume keys: 128 random bits as hex. */
export function newKey(): string {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}
