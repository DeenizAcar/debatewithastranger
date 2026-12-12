// Tiny DOM helpers (no framework).
type Attrs = Record<string, string | number | boolean | ((e: Event) => void) | undefined | null>;
type Child = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}

const root = () => document.getElementById('app')!;

/** Replace the current screen. */
export function mount(el: HTMLElement): void {
  root().replaceChildren(el);
  window.scrollTo(0, 0);
}

export function knownCountry(cc: string): boolean {
  return /^[A-Z]{2}$/.test(cc) && cc !== 'XX';
}

/** Flag image served from our own site (Twemoji SVGs in /flags, CC-BY 4.0); white flag when unknown. */
export function flagUrl(cc: string): string {
  return `/flags/${knownCountry(cc) ? cc.toLowerCase() : 'xx'}.svg`;
}

/**
 * Opponent's country: flag + name. The only emoji-style graphic on the site (users asked for it).
 * Windows can't draw flag emoji, so these are Twemoji SVG images, not text.
 */
export function country(cc: string): HTMLElement {
  const img = h('img', { class: 'flag', src: flagUrl(cc), alt: '', width: 20, height: 20, decoding: 'async' });
  img.addEventListener('error', () => img.src !== location.origin + '/flags/xx.svg' && (img.src = '/flags/xx.svg'), { once: true });
  return h('span', { class: 'country' }, img, knownCountry(cc) ? countryName(cc) : 'Somewhere');
}

/** The opponent: their country, or a clear "AI" tag when it's the AI opponent. */
export function opponent(cc: string, ai = false): HTMLElement {
  return ai ? h('span', { class: 'country ai' }, h('span', { class: 'ai-tag' }, 'AI'), 'AI opponent') : country(cc);
}

/** Running header like a document page: brand on the left, context on the right. */
/** Live count for the masthead: real numbers only (src/matchmaker.ts onlineNow); 0 gets an honest invitation. */
export function onlineText(n: number): string {
  if (n <= 0) return 'Be the first one here';
  return n === 1 ? '1 person online now' : `${n.toLocaleString('en')} people online now`;
}

export function masthead(right: string | Node): HTMLElement {
  return h('header', { class: 'masthead' }, h('span', {}, 'Debate a Stranger'), h('span', {}, right));
}

/** Tilted crimson square badge with a black offset shadow. */
export function badge(text: string, cls = ''): HTMLElement {
  return h('div', { class: `badge ${cls}`.trim(), 'aria-hidden': 'true' }, text);
}

/** Section heading with a small crimson diamond. */
export function sec(text: string): HTMLElement {
  return h('h2', { class: 'sec' }, text);
}

/** Big title with a badge on its left and a tracked-caps subtitle below. */
export function titleRow(badgeText: string, title: string | Node, subtitle?: string, badgeCls = ''): HTMLElement {
  return h('div', { class: 'title-row' }, badge(badgeText, badgeCls), h('div', {}, h('h1', {}, title), subtitle ? h('span', { class: 'kicker' }, subtitle) : null));
}

export function loader(): HTMLElement {
  return h('div', { class: 'loader', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
}

export function countryName(country: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(country) || country;
  } catch {
    return country;
  }
}

let toastTimer = 0;
export function toast(text: string, ms = 2500): void {
  let el = document.getElementById('toast');
  if (!el) {
    el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(el);
  }
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el!.classList.remove('show'), ms);
}

/** Confirmation dialog. Resolves true when the user confirms. Esc / backdrop = cancel. */
export function confirmDialog(opts: { title: string; body?: string; ok: string; cancel?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    const close = (v: boolean) => {
      document.removeEventListener('keydown', onKey);
      wrap.remove();
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false);
    };
    const okBtn = h('button', { class: `btn ${opts.danger ? 'danger' : 'primary'}`, onclick: () => close(true) }, opts.ok);
    const wrap: HTMLDivElement = h(
      'div',
      { class: 'modal-wrap', onclick: (e: Event) => e.target === wrap && close(false) },
      h(
        'div',
        { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
        h('h2', { class: 'sec' }, opts.title),
        opts.body ? h('p', {}, opts.body) : null,
        h('div', { class: 'row' }, h('button', { class: 'btn ghost', onclick: () => close(false) }, opts.cancel ?? 'Cancel'), okBtn),
      ),
    );
    document.addEventListener('keydown', onKey);
    document.body.append(wrap);
    okBtn.focus();
  });
}

/** Seconds left until `endsAt`, never negative. */
export function secondsLeft(endsAt: number, skew = 0): number {
  return Math.max(0, Math.ceil((endsAt - (Date.now() + skew)) / 1000));
}

export function fmtTime(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Dialog with any buttons (incoming chat / rematch requests, "waiting for them"). Returns a close function.
 * onDismiss runs on Esc or a backdrop tap (and only then).
 */
export function openDialog(opts: {
  title: string;
  body?: string | Node;
  buttons: { label: string; kind?: 'primary' | 'danger' | 'ghost' | 'link'; onClick: () => void }[];
  onDismiss?: () => void;
}): () => void {
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    document.removeEventListener('keydown', onKey);
    wrap.remove();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && opts.onDismiss) {
      close();
      opts.onDismiss();
    }
  };
  const btn = (b: (typeof opts.buttons)[number]) =>
    h('button', { class: b.kind === 'link' ? 'link-btn muted' : `btn ${b.kind ?? ''}`.trim(), onclick: () => (close(), b.onClick()) }, b.label);
  const wrap: HTMLDivElement = h(
    'div',
    { class: 'modal-wrap', onclick: (e: Event) => e.target === wrap && opts.onDismiss && (close(), opts.onDismiss()) },
    h(
      'div',
      { class: 'modal', role: 'dialog', 'aria-modal': 'true' },
      h('h2', { class: 'sec' }, opts.title),
      opts.body ? h('p', {}, opts.body) : null,
      h('div', { class: 'row' }, ...opts.buttons.filter((b) => b.kind !== 'link').map(btn)),
      ...opts.buttons.filter((b) => b.kind === 'link').map(btn),
    ),
  );
  document.addEventListener('keydown', onKey);
  document.body.append(wrap);
  wrap.querySelector<HTMLButtonElement>('.btn.primary, .btn')?.focus();
  return close;
}
