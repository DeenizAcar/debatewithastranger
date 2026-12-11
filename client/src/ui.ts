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

export function flag(country: string): string {
  if (!/^[A-Z]{2}$/.test(country) || country === 'XX') return '🌐';
  return String.fromCodePoint(...[...country].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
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
        h('h2', {}, opts.title),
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
