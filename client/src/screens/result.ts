import type { Outcome, Role, VoteChoice } from '../../../src/protocol';
import { h, masthead, opponent, sec, secondsLeft, titleRow } from '../ui';
import { SHOW_STREAK_FROM, streakText, type Streak } from '../streak';
import { roleLine } from './reveal';

export function renderVote(o: { topic: string; voteEndsAt: number; ai: boolean; onVote: (v: VoteChoice) => void }) {
  const count = h('span', {}, String(secondsLeft(o.voteEndsAt)));
  const buttons = h(
    'div',
    { class: 'vote-row' },
    h('button', { class: 'btn primary', onclick: () => pick('me') }, 'Me'),
    h('button', { class: 'btn primary', onclick: () => pick('them') }, 'Them'),
    h('button', { class: 'btn', onclick: () => pick('draw') }, 'Draw'),
  );
  const waiting = h('p', { class: 'sub', hidden: true }, 'Waiting for your opponent’s vote…');
  const pick = (v: VoteChoice) => {
    buttons.querySelectorAll('button').forEach((b) => (b.disabled = true));
    waiting.hidden = false;
    o.onVote(v);
  };
  const el = h(
    'main',
    { class: 'screen vote' },
    masthead('Time is up'),
    titleRow('?', 'Who won?', o.ai ? 'Be honest. The AI doesn’t vote, so your vote decides.' : 'Be honest. Your opponent votes too.'),
    h('div', { class: 'card' }, h('span', { class: 'kicker' }, 'The topic was'), h('p', { class: 'topic' }, o.topic)),
    buttons,
    waiting,
    h('p', { class: 'kicker' }, 'Results in ', count, ' s'),
  );
  const t = window.setInterval(() => (count.textContent = String(secondsLeft(o.voteEndsAt))), 250);
  return { el, stop: () => clearInterval(t) };
}

export const OUTCOME: Record<Outcome, { title: string; badge: string; line: string }> = {
  win: { title: 'You won', badge: 'W', line: 'Both of you agree: you crushed it.' },
  lose: { title: 'You lost', badge: 'L', line: 'Respect for taking the L gracefully.' },
  draw: { title: 'It’s a draw', badge: 'D', line: 'Evenly matched.' },
  disagree: { title: 'You couldn’t agree', badge: '?', line: 'You both think you won. Classic.' },
};

export function renderResult(o: {
  outcome: Outcome;
  topic: string;
  role: Role;
  forfeit: boolean;
  dropped?: boolean;
  country: string;
  ai: boolean;
  /** Optional one-line site feedback (feedback.ts). */
  feedback: HTMLElement;
  /** Win streak after this result, and the current streak before it (to say when one just ended). */
  streak: Streak;
  streakBefore: number;
  onShare: () => void;
  onNew: () => void;
  onHome: () => void;
}) {
  const info = OUTCOME[o.outcome];
  return h(
    'main',
    { class: `screen result out-${o.outcome}` },
    masthead('Result'),
    titleRow(info.badge, o.forfeit ? 'You won by forfeit' : info.title, o.forfeit ? (o.dropped ? 'Your opponent’s connection dropped' : 'Your opponent walked out') : info.line, o.role),
    h('div', { class: 'card' }, sec('Your debate'), h('p', { class: 'topic' }, o.topic), roleLine(o.role), h('p', { class: 'sub' }, 'vs ', opponent(o.country, o.ai))),
    streakLine(o.streak, o.streakBefore),
    h('button', { class: 'btn primary big', onclick: o.onShare }, 'Share your card'),
    h('button', { class: 'btn', onclick: o.onNew }, 'New debate'),
    h('button', { class: 'btn', onclick: o.onHome }, 'Home'),
    o.feedback,
  );
}

/** "3 wins in a row" (best: 5) from two wins; "Streak ended at 4" when a streak just broke. Null otherwise. */
function streakLine(s: Streak, before: number): HTMLElement | null {
  const best = (n: number) => (s.best > n ? h('span', { class: 'best' }, ` best: ${s.best}`) : null);
  if (s.cur >= SHOW_STREAK_FROM) return h('p', { class: 'streak' }, h('span', { class: 'mark' }, streakText(s.cur)), best(s.cur));
  if (s.cur === 0 && before >= SHOW_STREAK_FROM) return h('p', { class: 'streak' }, `Streak ended at ${before}`, best(before));
  return null;
}

/** Generic message screen: busy, banned, opponent left, expired link, connection lost… */
export function renderInfo(o: { badge: string; title: string; body: string; actions: { label: string; primary?: boolean; onClick: () => void }[] }) {
  return h(
    'main',
    { class: 'screen info' },
    masthead('Notice'),
    titleRow(o.badge, o.title),
    h('p', { class: 'sub' }, o.body),
    ...o.actions.map((a) => h('button', { class: `btn ${a.primary ? 'primary' : ''}`.trim(), onclick: a.onClick }, a.label)),
  );
}
