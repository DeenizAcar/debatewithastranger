import { h, loader, masthead, sec, titleRow } from '../ui';

type Opts = { onCancel: () => void; onChallenge: () => void; onRelax: () => void };

export function renderQueue(o: Opts) {
  const online = h('p', { class: 'online', hidden: true });
  const relax = h(
    'div',
    { class: 'card relax', hidden: true },
    sec('Nobody of the same gender'),
    h('p', {}, 'No one with the same gender is waiting right now. Match with everyone instead?'),
    h('button', { class: 'btn primary', onclick: () => ((relax.hidden = true), o.onRelax()) }, 'Yes, match with everyone'),
  );
  const status = h('p', { class: 'sub' }, 'Topics and sides are random. Be ready for anything.');
  const aiNote = h('p', { class: 'sub', hidden: true }, 'No one around after 20 seconds? You’ll debate an AI while you wait, clearly labeled. A real person always comes first.');
  const el = h(
    'main',
    { class: 'screen queue' },
    masthead('In the queue'),
    titleRow('?', 'Finding an opponent', 'Searching'),
    loader(),
    status,
    aiNote,
    online,
    relax,
    h('div', { class: 'card' }, sec('Nobody around?'), h('p', {}, 'Debate a friend instead.'), h('button', { class: 'btn', onclick: o.onChallenge }, 'Challenge a friend')),
    h('button', { class: 'btn', onclick: o.onCancel }, 'Cancel'),
  );
  return {
    el,
    setOnline(n: number | null) {
      online.hidden = n === null || n < 10; // no fake/inflated numbers: tiny counts are just hidden
      if (n !== null) online.replaceChildren(h('span', { class: 'dot' }), `${n.toLocaleString('en')} online`);
    },
    setStatus(text: string) {
      status.textContent = text;
    },
    setAi(on: boolean, resting = false) {
      aiNote.textContent = resting
        ? 'AI opponents are resting for today. Waiting for a real person…'
        : 'No one around after 20 seconds? You’ll debate an AI while you wait, clearly labeled. A real person always comes first.';
      aiNote.hidden = !on && !resting;
    },
    showRelax() {
      relax.hidden = false;
    },
  };
}

export function renderInvite(o: { link: string; onCancel: () => void }) {
  const copyBtn = h('button', { class: 'btn primary', onclick: () => void copy() }, 'Copy link');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(o.link);
      copyBtn.textContent = 'Copied';
    } catch {
      input.select();
    }
  };
  const input = h('input', { class: 'link', readonly: true, value: o.link, 'aria-label': 'Challenge link', onfocus: (e: Event) => (e.target as HTMLInputElement).select() });
  const share =
    typeof navigator.share === 'function'
      ? h(
          'button',
          {
            class: 'btn',
            onclick: () =>
              void navigator.share({ title: 'Debate me', text: "I challenge you to a debate. Random topic, random side. Let's go:", url: o.link }).catch(() => {}),
          },
          'Share',
        )
      : null;
  return h(
    'main',
    { class: 'screen invite' },
    masthead('Private debate'),
    titleRow('1v1', 'Challenge a friend', 'Link valid for 10 minutes'),
    h('p', { class: 'sub' }, 'Send this link. The debate starts as soon as they open it.'),
    input,
    h('div', { class: 'row' }, copyBtn, share),
    h('hr', { class: 'rule' }),
    loader(),
    h('p', { class: 'sub' }, 'Waiting for your friend…'),
    h('button', { class: 'btn', onclick: o.onCancel }, 'Cancel'),
  );
}
