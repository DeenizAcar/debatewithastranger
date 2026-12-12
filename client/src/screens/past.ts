// Past debates: kept in this browser only (history.ts). Shows whether the other person has the site open right
// now and lets you ask them for a chat or a rematch; nothing starts unless they accept.
import { endText, whenText, type PastDebate } from '../history';
import { h, masthead, opponent, titleRow } from '../ui';
import { roleLine } from './reveal';

type Opts = {
  list: PastDebate[];
  online: Set<string>;
  /** The presence connection is up (otherwise everyone shows as "checking…" / offline). */
  connected: boolean;
  onChat: (e: PastDebate) => void;
  onRematch: (e: PastDebate) => void;
  onBlock: (e: PastDebate) => void;
  onDelete: (e: PastDebate) => void;
  onDeleteAll: () => void;
  onHome: () => void;
};

export function renderPast(o: Opts) {
  const now = Date.now();
  const statusEls = new Map<string, { dot: HTMLElement; text: HTMLElement; buttons: HTMLButtonElement[] }>();

  const card = (e: PastDebate): HTMLElement => {
    const human = !e.ai;
    const canContact = human && !!e.key && !e.closed;
    const msgs = h('div', { class: 'past-msgs', hidden: true });
    const toggle = e.msgs.length
      ? h(
          'button',
          {
            class: 'link-btn',
            'aria-expanded': 'false',
            onclick: (ev: Event) => {
              const b = ev.currentTarget as HTMLButtonElement;
              if (!msgs.childElementCount) {
                let inChat = false;
                for (const m of e.msgs) {
                  if (m.chat && !inChat) {
                    inChat = true;
                    msgs.append(h('div', { class: 'notice' }, 'Chat'));
                  }
                  msgs.append(h('div', { class: `msg ${m.from}` }, m.text));
                }
              }
              msgs.hidden = !msgs.hidden;
              b.setAttribute('aria-expanded', String(!msgs.hidden));
              b.textContent = msgs.hidden ? `Show messages (${e.msgs.length})` : 'Hide messages';
            },
          },
          `Show messages (${e.msgs.length})`,
        )
      : h('span', { class: 'sub small' }, 'No messages');

    let contactRow: HTMLElement | null = null;
    if (e.ai) {
      contactRow = h('p', { class: 'sub small' }, h('span', { class: 'ai-tag' }, 'AI'), ' This was the AI opponent: nobody to contact.');
    } else if (canContact) {
      const dot = h('span', { class: 'presence' });
      const text = h('span', {}, o.connected ? 'Offline' : 'Checking…');
      const chat = h('button', { class: 'btn sm', disabled: true, onclick: () => o.onChat(e) }, 'Chat');
      const rematch = h('button', { class: 'btn sm primary', disabled: true, onclick: () => o.onRematch(e) }, 'Rematch');
      statusEls.set(e.key!, { dot, text, buttons: [chat, rematch] });
      contactRow = h(
        'div',
        { class: 'past-contact' },
        h('p', { class: 'presence-line' }, dot, text),
        h('div', { class: 'row' }, chat, rematch),
        h('button', { class: 'link-btn muted', onclick: () => o.onBlock(e) }, 'Don’t let them contact me'),
      );
    } else if (human) {
      contactRow = h('p', { class: 'sub small' }, e.closed ? 'Contact turned off.' : 'Can’t be contacted (this debate is from before contacts existed).');
    }

    return h(
      'article',
      { class: 'card past' },
      h('div', { class: 'past-head' }, h('span', { class: 'kicker' }, whenText(e.at, now)), h('span', { class: 'kicker' }, endText(e.end))),
      h('p', { class: 'topic' }, e.topic),
      roleLine(e.role),
      h('p', { class: 'sub' }, 'vs ', opponent(e.country, e.ai)),
      contactRow,
      h('div', { class: 'past-foot' }, toggle, h('button', { class: 'link-btn muted', onclick: () => o.onDelete(e) }, 'Delete')),
      msgs,
    );
  };

  const setOnline = (online: Set<string>, connected: boolean) => {
    for (const [key, s] of statusEls) {
      const on = connected && online.has(key);
      s.dot.classList.toggle('on', on);
      s.text.textContent = on ? 'Online now' : connected ? 'Offline' : 'Checking…';
      for (const b of s.buttons) b.disabled = !on;
    }
  };

  const el = h(
    'main',
    { class: 'screen past-screen' },
    masthead('Past debates'),
    titleRow('P', 'Past debates', 'Saved in this browser for 30 days'),
    h('p', { class: 'sub' }, 'If someone you debated has the site open, you can ask them for a chat or a rematch. Nothing starts unless they say yes. They never see who you are.'),
    o.list.length ? h('div', { class: 'past-list' }, ...o.list.map(card)) : h('p', { class: 'card sub' }, 'No debates yet. Your finished debates show up here.'),
    o.list.length ? h('button', { class: 'btn', onclick: o.onDeleteAll }, 'Delete all') : null,
    h('button', { class: 'btn', onclick: o.onHome }, 'Home'),
  );
  setOnline(o.online, o.connected);
  return { el, setOnline };
}
