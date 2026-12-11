import { h } from '../ui';

type Opts = { onCancel: () => void; onChallenge: () => void; onRelax: () => void };

export function renderQueue(o: Opts) {
  const online = h('p', { class: 'online', hidden: true });
  const relax = h(
    'div',
    { class: 'card relax', hidden: true },
    h('p', {}, 'No one with the same gender right now. Match with everyone instead?'),
    h('button', { class: 'btn primary', onclick: () => ((relax.hidden = true), o.onRelax()) }, 'Yes, match with everyone'),
  );
  const status = h('p', { class: 'sub' }, 'Topics and sides are random. Be ready for anything.');
  const el = h(
    'main',
    { class: 'screen queue' },
    h('div', { class: 'spinner', 'aria-hidden': 'true' }),
    h('h2', {}, 'Finding an opponent…'),
    status,
    online,
    relax,
    h('div', { class: 'card' }, h('p', {}, 'Nobody around? Debate a friend instead.'), h('button', { class: 'btn ghost', onclick: o.onChallenge }, '🔗 Challenge a friend')),
    h('button', { class: 'btn ghost', onclick: o.onCancel }, 'Cancel'),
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
      copyBtn.textContent = 'Copied ✓';
    } catch {
      input.select();
    }
  };
  const input = h('input', { class: 'link', readonly: true, value: o.link, onfocus: (e: Event) => (e.target as HTMLInputElement).select() });
  const share =
    typeof navigator.share === 'function'
      ? h(
          'button',
          {
            class: 'btn ghost',
            onclick: () =>
              void navigator.share({ title: 'Debate me', text: "I challenge you to a debate. Random topic, random side. Let's go:", url: o.link }).catch(() => {}),
          },
          'Share…',
        )
      : null;
  return h(
    'main',
    { class: 'screen invite' },
    h('h2', {}, 'Challenge a friend'),
    h('p', { class: 'sub' }, 'Send this link. The debate starts as soon as they open it.'),
    input,
    h('div', { class: 'row' }, copyBtn, share),
    h('div', { class: 'spinner small', 'aria-hidden': 'true' }),
    h('p', { class: 'sub' }, 'Waiting for your friend… (the link works for 10 minutes)'),
    h('button', { class: 'btn ghost', onclick: o.onCancel }, 'Cancel'),
  );
}
