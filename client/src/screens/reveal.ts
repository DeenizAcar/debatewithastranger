import type { Role } from '../../../src/protocol';
import { badge, h, masthead, opponent, secondsLeft } from '../ui';

export const ROLE_LABEL: Record<Role, string> = { pro: 'AGREE', con: 'DISAGREE' };

/** "Your side: AGREE" with the side in the single gold highlight. */
export function roleLine(role: Role): HTMLElement {
  return h('div', { class: 'you' }, 'Your side: ', h('span', { class: 'mark' }, ROLE_LABEL[role]));
}

export const AI_NOTE = 'No one is online right now — debate an AI while you wait.';

export function renderReveal(o: { topic: string; role: Role; endsAt: number; country: string; ai: boolean }) {
  const count = badge(String(secondsLeft(o.endsAt)), `lg ${o.role}`);
  const el = h(
    'main',
    { class: `screen reveal role-${o.role}` },
    masthead('The topic'),
    h('p', { class: 'sub' }, 'vs ', opponent(o.country, o.ai)),
    o.ai ? h('p', { class: 'sub ai-note' }, AI_NOTE) : null,
    h('span', { class: 'kicker' }, 'The topic is'),
    h('h1', { class: 'topic' }, o.topic),
    roleLine(o.role),
    h('p', { class: 'sub' }, o.role === 'pro' ? 'Argue that it’s true, even if you don’t believe it.' : 'Argue that it’s wrong, even if you secretly agree.'),
    h('div', { class: 'count-row' }, count, h('span', { class: 'kicker' }, 'Debate starts in')),
  );
  const timer = window.setInterval(() => {
    count.textContent = String(Math.max(1, secondsLeft(o.endsAt)));
  }, 250);
  return { el, stop: () => clearInterval(timer) };
}
