import type { Role } from '../../../src/protocol';
import { countryName, flag, h, secondsLeft } from '../ui';

export const ROLE_LABEL: Record<Role, string> = { pro: 'FOR', con: 'AGAINST' };

export function renderReveal(o: { topic: string; role: Role; endsAt: number; country: string }) {
  const count = h('div', { class: 'count' }, String(secondsLeft(o.endsAt)));
  const el = h(
    'main',
    { class: `screen reveal role-${o.role}` },
    h('p', { class: 'opp' }, `vs ${flag(o.country)} ${countryName(o.country)}`),
    h('p', { class: 'kicker' }, 'The topic is'),
    h('h1', { class: 'topic' }, o.topic),
    h('div', { class: 'you' }, 'YOU: ', h('strong', {}, ROLE_LABEL[o.role])),
    h('p', { class: 'sub' }, o.role === 'pro' ? 'Defend it, even if you disagree.' : 'Tear it apart, even if you agree.'),
    count,
  );
  const timer = window.setInterval(() => {
    count.textContent = String(Math.max(1, secondsLeft(o.endsAt)));
  }, 250);
  return { el, stop: () => clearInterval(timer) };
}
