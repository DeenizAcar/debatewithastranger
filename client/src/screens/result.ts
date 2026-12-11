import type { Outcome, Role, VoteChoice } from '../../../src/protocol';
import { h, secondsLeft } from '../ui';
import { ROLE_LABEL } from './reveal';

export function renderVote(o: { topic: string; voteEndsAt: number; onVote: (v: VoteChoice) => void }) {
  const count = h('span', { class: 'timer' }, String(secondsLeft(o.voteEndsAt)));
  const buttons = h(
    'div',
    { class: 'vote-row' },
    h('button', { class: 'btn primary', onclick: () => pick('me') }, '🙋 Me'),
    h('button', { class: 'btn primary', onclick: () => pick('them') }, '👉 Them'),
    h('button', { class: 'btn ghost', onclick: () => pick('draw') }, '🤝 Draw'),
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
    h('p', { class: 'kicker' }, '⏰ Time’s up!'),
    h('p', { class: 'topic small' }, o.topic),
    h('h1', {}, 'Who won?'),
    buttons,
    waiting,
    h('p', { class: 'sub' }, 'Results in ', count, 's'),
  );
  const t = window.setInterval(() => (count.textContent = String(secondsLeft(o.voteEndsAt))), 250);
  return { el, stop: () => clearInterval(t) };
}

export const OUTCOME: Record<Outcome, { title: string; emoji: string; line: string }> = {
  win: { title: 'You won', emoji: '🏆', line: 'Both of you agree: you crushed it.' },
  lose: { title: 'You lost', emoji: '😵', line: 'Respect for taking the L gracefully.' },
  draw: { title: 'It’s a draw', emoji: '🤝', line: 'Evenly matched.' },
  disagree: { title: 'You couldn’t agree', emoji: '😄', line: 'You both think you won. Classic.' },
};

export function renderResult(o: {
  outcome: Outcome;
  topic: string;
  role: Role;
  forfeit: boolean;
  onShare: () => void;
  onNew: () => void;
  onHome: () => void;
}) {
  const info = OUTCOME[o.outcome];
  return h(
    'main',
    { class: `screen result out-${o.outcome}` },
    h('div', { class: 'emoji' }, info.emoji),
    h('h1', {}, o.forfeit ? 'You won by forfeit' : info.title),
    h('p', { class: 'sub' }, o.forfeit ? 'Your opponent walked out.' : info.line),
    h('div', { class: 'card' }, h('p', { class: 'kicker' }, `You argued ${ROLE_LABEL[o.role]}`), h('p', { class: 'topic' }, o.topic)),
    h('button', { class: 'btn primary big', onclick: o.onShare }, '📸 Share your card'),
    h('button', { class: 'btn primary', onclick: o.onNew }, 'New debate'),
    h('button', { class: 'btn ghost', onclick: o.onHome }, 'Home'),
  );
}

/** Generic message screen: busy, banned, opponent left, expired link, connection lost… */
export function renderInfo(o: { emoji: string; title: string; body: string; actions: { label: string; primary?: boolean; onClick: () => void }[] }) {
  return h(
    'main',
    { class: 'screen info' },
    h('div', { class: 'emoji' }, o.emoji),
    h('h1', {}, o.title),
    h('p', { class: 'sub' }, o.body),
    ...o.actions.map((a) => h('button', { class: `btn ${a.primary ? 'primary' : 'ghost'}`, onclick: a.onClick }, a.label)),
  );
}
