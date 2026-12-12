import type { Gender, Pref } from '../../../src/protocol';
import type { Prefs } from '../store';
import { footer } from '../feedback';
import { h, masthead, sec, titleRow } from '../ui';

/** Filled in and refreshed by main.ts (goHome) with the live online count. */
export const LIVE_COUNT_CLASS = 'live-count';

type Opts = {
  prefs: Prefs;
  /** Current win streak (only shown from 2). */
  streak: number;
  invited: boolean;
  /** Past debates kept in this browser (button shown from 1). */
  pastCount: number;
  onPast: () => void;
  onStart: (p: { gender: Gender; pref: Pref }) => void;
  onChallenge: (p: { gender: Gender; pref: Pref }) => void;
};

const GENDERS: [Gender, string][] = [
  ['m', 'Male'],
  ['f', 'Female'],
  ['x', 'Prefer not to say'],
];

/** Feedback said "I didn't get it": three plain steps and an example, right on the first screen. */
function howItWorks(): HTMLElement {
  const step = (n: string, title: string, text: string) =>
    h('li', {}, h('span', { class: 'how-n', 'aria-hidden': 'true' }, n), h('span', {}, h('strong', {}, title), ' ', text));
  return h(
    'section',
    { class: 'card how' },
    sec('How it works'),
    h(
      'ol',
      { class: 'how-steps' },
      step('1', 'You get a statement and a side.', 'AGREE or DISAGREE, picked at random. It doesn’t have to be your real opinion: that’s the fun part.'),
      step('2', 'Argue by text for 2 minutes.', 'Your opponent gets the other side. Make your case, poke holes in theirs.'),
      step('3', 'Vote who won.', 'You both vote. Agree on a winner and they get the win.'),
    ),
    h(
      'p',
      { class: 'how-eg' },
      h('span', { class: 'kicker' }, 'Example'),
      ' “A hot dog is a sandwich.” You: ',
      h('strong', {}, 'DISAGREE'),
      '. Them: ',
      h('strong', {}, 'AGREE'),
      '. Go.',
    ),
  );
}

export function renderHome(o: Opts): HTMLElement {
  let gender: Gender | null = o.prefs.gender;
  let pref: Pref = o.prefs.pref;

  const err = h('p', { class: 'hint err', hidden: true }, 'Pick one first.');
  const genderRow = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Your gender' });
  const prefRow = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Match with' });

  const paint = () => {
    genderRow.replaceChildren(
      ...GENDERS.map(([g, label]) =>
        h('button', { class: `opt${gender === g ? ' on' : ''}`, role: 'radio', 'aria-checked': String(gender === g), onclick: () => ((gender = g), (err.hidden = true), paint()) }, label),
      ),
    );
    const sameDisabled = gender === 'x';
    if (sameDisabled) pref = 'any';
    prefRow.replaceChildren(
      h('button', { class: `opt${pref === 'any' ? ' on' : ''}`, role: 'radio', 'aria-checked': String(pref === 'any'), onclick: () => ((pref = 'any'), paint()) }, 'Everyone'),
      h(
        'button',
        {
          class: `opt${pref === 'same' ? ' on' : ''}`,
          role: 'radio',
          'aria-checked': String(pref === 'same'),
          disabled: sameDisabled,
          title: sameDisabled ? 'Pick your gender to use this' : undefined,
          onclick: () => ((pref = 'same'), paint()),
        },
        'Same gender only',
      ),
    );
  };
  paint();

  const go = (fn: Opts['onStart']) => () => {
    if (!gender) {
      err.hidden = false;
      return;
    }
    fn({ gender, pref });
  };

  return h(
    'main',
    { class: 'screen home' },
    masthead(h('span', { class: LIVE_COUNT_CLASS }, o.invited ? 'A challenge' : 'Text debates')),
    titleRow('VS', 'Debate a Stranger', 'One topic. Opposite sides. Two minutes.'),
    o.invited
      ? h('p', { class: 'tagline' }, h('strong', {}, 'A friend challenged you to a debate. '), 'Random topic, random side. Defend it.')
      : h('p', { class: 'tagline' }, 'Get matched with a random stranger, get a random topic, get a random side. ', h('strong', {}, 'Now defend it.')),
    howItWorks(),
    h(
      'section',
      { class: 'card' },
      sec('Before you start'),
      h('span', { class: 'lbl' }, 'I am'),
      genderRow,
      h('span', { class: 'lbl' }, 'Match me with'),
      prefRow,
      err,
    ),
    h('button', { class: 'btn primary big', onclick: go(o.onStart) }, o.invited ? 'Accept the challenge' : 'Start debating'),
    h(
      'p',
      { class: 'legal' },
      'By entering you confirm you are 18+ and accept the ',
      h('a', { href: '/rules' }, 'rules'),
      ' and ',
      h('a', { href: '/privacy' }, 'privacy notice'),
      '. Chats are saved for 30 days.',
    ),
    o.invited ? null : h('button', { class: 'btn', onclick: go(o.onChallenge) }, 'Challenge a friend'),
    !o.invited && o.pastCount ? h('button', { class: 'btn', onclick: o.onPast }, `Past debates (${o.pastCount})`) : null,
    o.streak >= 2 ? h('p', { class: 'streak' }, `You’re on ${o.streak} wins in a row.`) : null,
    footer(),
  );
}
