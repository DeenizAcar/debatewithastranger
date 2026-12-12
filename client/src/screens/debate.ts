import { MAX_MSG_LEN, TYPING_INTERVAL_MS, type Role } from '../../../src/protocol';
import { fmtTime, h, opponent, secondsLeft } from '../ui';
import { roleLine } from './reveal';

type Opts = {
  topic: string;
  role: Role;
  endsAt: number;
  country: string;
  /** The opponent is the AI: labeled in the header and the typing line; it can't be reported. */
  ai: boolean;
  /** A chat from Past debates: no sides, no Next button. */
  chat?: boolean;
  onSend: (text: string) => void;
  onTyping: () => void;
  onSkip: () => void;
  onReport: () => void;
  onLeave: () => void;
};

/** Tallest the message box grows (about 6 lines) before it scrolls. */
const MAX_INPUT_PX = 168;

export function renderDebate(o: Opts) {
  const timer = h('span', { class: 'timer' }, fmtTime(secondsLeft(o.endsAt)));
  const list = h('div', { class: 'msgs', role: 'log', 'aria-live': 'polite' });
  const typing = h('div', { class: 'typing', hidden: true }, o.ai ? 'The AI is typing…' : 'Opponent is typing…');
  const input = h('textarea', {
    class: 'input',
    rows: 1,
    maxlength: MAX_MSG_LEN,
    placeholder: o.chat ? 'Say something…' : o.role === 'pro' ? 'Make your case…' : 'Prove them wrong…',
    enterkeyhint: 'send',
    'aria-label': 'Your argument',
  });
  const counter = h('span', { class: 'counter', hidden: true });
  let lastTyping = 0;
  let typingTimer = 0;
  let skipArmed = 0;
  let count = 0;

  const send = () => {
    const text = input.value.trim();
    if (!text) return;
    o.onSend(text);
    input.value = '';
    autosize();
  };
  const autosize = () => {
    input.style.height = 'auto';
    // Grow with the text up to MAX_INPUT_PX. border-box height must include the borders, otherwise the
    // box is 2px short and the browser shows a scrollbar for a single line.
    const borders = input.offsetHeight - input.clientHeight;
    const wanted = input.scrollHeight + borders;
    input.style.height = `${Math.min(wanted, MAX_INPUT_PX)}px`;
    input.style.overflowY = wanted > MAX_INPUT_PX ? 'auto' : 'hidden';
    const left = MAX_MSG_LEN - input.value.length;
    counter.hidden = left > 100;
    counter.textContent = String(left);
  };
  input.addEventListener('input', () => {
    autosize();
    const now = Date.now();
    if (input.value && now - lastTyping >= TYPING_INTERVAL_MS) {
      lastTyping = now;
      o.onTyping();
    }
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
  });

  const skipBtn = h('button', { class: 'btn sm' }, 'Next');
  skipBtn.addEventListener('click', () => {
    // Two-tap confirm: skipping ends the debate for both of you.
    if (Date.now() - skipArmed < 2500) return o.onSkip();
    skipArmed = Date.now();
    skipBtn.textContent = 'Tap again to skip';
    setTimeout(() => (skipBtn.textContent = 'Next'), 2500);
  });

  const el = h(
    'main',
    { class: `screen debate role-${o.role}${o.chat ? ' chat' : ''}` },
    h(
      'header',
      { class: 'bar' },
      h('div', { class: 'bar-top' }, h('span', { class: 'opp' }, o.chat ? 'Chat with ' : 'vs ', opponent(o.country, o.ai)), timer),
      h('p', { class: 'topic' }, o.chat ? `You debated: ${o.topic}` : o.topic),
      o.chat ? null : roleLine(o.role),
    ),
    list,
    typing,
    h(
      'footer',
      { class: 'composer' },
      h('div', { class: 'compose-row' }, input, h('button', { class: 'btn primary send', 'aria-label': 'Send', onclick: send }, sendIcon())),
      counter,
      h(
        'div',
        { class: 'actions' },
        o.chat ? null : skipBtn,
        o.ai ? null : h('button', { class: 'btn sm', onclick: o.onReport }, 'Report'),
        h('button', { class: 'btn sm', onclick: o.onLeave }, 'Leave'),
      ),
    ),
  );

  const interval = window.setInterval(() => {
    const s = secondsLeft(o.endsAt);
    timer.textContent = fmtTime(s);
    timer.classList.toggle('low', s <= 30);
  }, 250);

  const scroll = () => (list.scrollTop = list.scrollHeight);

  return {
    el,
    focus: () => input.focus(),
    /** Messages shown so far (either side). */
    count: () => count,
    addMsg(from: 'me' | 'them', text: string) {
      typing.hidden = true;
      count++;
      list.append(h('div', { class: `msg ${from}` }, text));
      scroll();
    },
    notice(text: string) {
      list.append(h('div', { class: 'notice' }, text));
      scroll();
    },
    showTyping() {
      typing.hidden = false;
      clearTimeout(typingTimer);
      typingTimer = window.setTimeout(() => (typing.hidden = true), TYPING_INTERVAL_MS + 800);
    },
    lock() {
      input.disabled = true;
    },
    stop() {
      clearInterval(interval);
      clearTimeout(typingTimer);
    },
  };
}

/** Paper-plane send icon drawn as SVG (no emoji). */
function sendIcon(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', 'M3 20.5 21 12 3 3.5l2.6 7.1L15 12l-9.4 1.4z');
  svg.append(p);
  return svg;
}
