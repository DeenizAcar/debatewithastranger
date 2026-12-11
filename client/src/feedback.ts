// Site feedback: the footer dialog and the one-line field on the result screen. Anonymous, max 500 characters.
// Unsent text is protected: closing the dialog (Cancel, Esc, backdrop, browser Back) asks "Discard your message?",
// and closing the page warns through hasUnsentFeedback() in main.ts.
import { FEEDBACK_MAX_LEN } from '../../src/protocol';
import { captureRef } from './store';
import { confirmDialog, h, toast } from './ui';

export const CONTACT_EMAIL = 'debateastrangercontact@gmail.com';

type Source = 'footer' | 'result';
const dirty = new Set<() => boolean>();

/** True while any feedback box holds text that was not sent. */
export function hasUnsentFeedback(): boolean {
  for (const d of dirty) if (d()) return true;
  return false;
}

export function confirmDiscard(): Promise<boolean> {
  return confirmDialog({ title: 'Discard your message?', body: 'Your feedback hasn’t been sent.', ok: 'Discard', cancel: 'Keep writing', danger: true });
}

/** POST /api/feedback. Shows the outcome as a toast; true when it was saved. */
export async function sendFeedback(text: string, source: Source, debateId?: string | null): Promise<boolean> {
  try {
    // Same channel (?ref=) and local test identity (?devip=) as the other API calls.
    const u = new URL('/api/feedback', location.href);
    const ref = captureRef();
    if (ref) u.searchParams.set('ref', ref);
    const devip = new URLSearchParams(location.search).get('devip');
    if (devip) u.searchParams.set('devip', devip);
    const r = await fetch(u, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, source, debateId: debateId ?? null }),
    });
    if (r.ok) {
      toast('Thanks! We read every message.');
      return true;
    }
    const err = ((await r.json().catch(() => ({}))) as { err?: string }).err;
    if (err === 'filtered') toast('Links, emails, phone numbers and @handles aren’t allowed.', 3500);
    else if (err === 'rate') toast('That’s a lot of feedback. Try again in an hour.', 3500);
    else if (err === 'empty') toast('Write something first.');
    else toast('Couldn’t send it. Try again in a moment.');
  } catch {
    toast('You seem to be offline. Try again in a moment.');
  }
  return false;
}

function counterFor(input: HTMLTextAreaElement | HTMLInputElement): HTMLElement {
  const c = h('span', { class: 'counter', hidden: true });
  input.addEventListener('input', () => {
    const left = FEEDBACK_MAX_LEN - input.value.length;
    c.hidden = left > 100;
    c.textContent = String(left);
  });
  return c;
}

let open = false;

/** Footer "Feedback": a dialog with a text box. Browser Back closes it (with the discard check). */
export function openFeedback(): void {
  if (open) return;
  open = true;
  let busy = false; // a confirm or a send is in progress
  const input = h('textarea', {
    class: 'input fb-text',
    rows: 4,
    maxlength: FEEDBACK_MAX_LEN,
    placeholder: 'Anything about the site you’d like to tell us?',
    'aria-label': 'Your feedback',
  });
  const isDirty = () => input.value.trim().length > 0;
  dirty.add(isDirty);

  const close = () => {
    open = false;
    dirty.delete(isDirty);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('popstate', onPop);
    wrap.remove();
  };
  /** Ask first if there is unsent text. `viaBack`: the history entry is already gone. */
  const tryClose = async (viaBack = false) => {
    if (busy) {
      if (viaBack) history.pushState({ feedback: true }, '');
      return;
    }
    if (isDirty()) {
      busy = true;
      const ok = await confirmDiscard();
      busy = false;
      if (!ok) {
        if (viaBack) history.pushState({ feedback: true }, '');
        input.focus();
        return;
      }
    }
    close();
    if (!viaBack) history.back();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !busy) void tryClose();
  };
  const onPop = () => void tryClose(true);

  const send = async () => {
    if (busy) return;
    busy = true;
    sendBtn.disabled = true;
    const ok = await sendFeedback(input.value, 'footer');
    busy = false;
    sendBtn.disabled = false;
    if (ok) {
      input.value = '';
      close();
      history.back();
    }
  };
  const sendBtn = h('button', { class: 'btn primary', onclick: () => void send() }, 'Send');
  const wrap: HTMLDivElement = h(
    'div',
    { class: 'modal-wrap', onclick: (e: Event) => e.target === wrap && void tryClose() },
    h(
      'div',
      { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Feedback' },
      h('h2', { class: 'sec' }, 'Feedback'),
      h('p', {}, 'Ideas, bugs, topics you’d like to see. Anonymous: no name or email needed. No links, please.'),
      input,
      counterFor(input),
      h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => void tryClose() }, 'Cancel'), sendBtn),
      h('p', { class: 'hint' }, 'Need a reply? Write to ', h('a', { href: `mailto:${CONTACT_EMAIL}` }, CONTACT_EMAIL), '.'),
    ),
  );
  history.pushState({ feedback: true }, '');
  window.addEventListener('popstate', onPop);
  document.addEventListener('keydown', onKey);
  document.body.append(wrap);
  input.focus();
}

/** Result screen: one optional line. `isDirty` lets the screen's buttons ask before throwing text away. */
export function feedbackLine(debateId: string | null): { el: HTMLElement; isDirty: () => boolean; stop: () => void } {
  const input = h('input', {
    class: 'link fb-line',
    maxlength: FEEDBACK_MAX_LEN,
    placeholder: 'Anything about the site you’d like to tell us?',
    'aria-label': 'Feedback about the site (optional)',
  });
  const isDirty = () => input.value.trim().length > 0;
  dirty.add(isDirty);
  let sending = false;
  const send = async () => {
    if (sending || !isDirty()) return;
    sending = true;
    btn.disabled = true;
    if (await sendFeedback(input.value, 'result', debateId)) input.value = '';
    sending = false;
    btn.disabled = false;
  };
  const btn = h('button', { class: 'btn sm', onclick: () => void send() }, 'Send');
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      void send();
    }
  });
  const el = h('div', { class: 'fb-box' }, h('div', { class: 'compose-row' }, input, btn), counterFor(input));
  return { el, isDirty, stop: () => dirty.delete(isDirty) };
}

/** Footer links shared by the app screens: Rules · Privacy · Feedback · Contact. */
export function footer(): HTMLElement {
  return h(
    'footer',
    { class: 'foot' },
    h('a', { href: '/rules' }, 'Rules'),
    ' · ',
    h('a', { href: '/privacy' }, 'Privacy'),
    ' · ',
    h('a', { href: '#', onclick: (e: Event) => (e.preventDefault(), openFeedback()) }, 'Feedback'),
    ' · ',
    h('a', { href: `mailto:${CONTACT_EMAIL}` }, 'Contact'),
  );
}
