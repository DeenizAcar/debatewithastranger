// Result share card: 1080x1350 PNG drawn on a canvas. Shared via navigator.share when possible, otherwise downloaded.
// Design follows marketing/share-card-examples (colours and layout from marketing/tools/render.mjs).
import type { Outcome, Role } from '../../src/protocol';

const W = 1080;
const H = 1350;
const PAD = 80;

const C = {
  bg: '#121016',
  text: '#f5f2ea',
  muted: '#8d869c',
  soft: '#bdb7c9',
  line: '#34303f',
  pro: '#c8f135',
  con: '#ff5d8f',
};

const DISPLAY = 'Bahnschrift, "Arial Narrow", "Roboto Condensed", "Segoe UI", system-ui, sans-serif';
const BODY = '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif';

const RESULT: Record<Outcome, string> = {
  win: 'I won',
  lose: 'I lost',
  draw: 'Draw',
  disagree: 'We both won?',
};

function setDisplay(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.font = `700 ${size}px ${DISPLAY}`;
  // Condensed width where the browser supports it (Bahnschrift has a condensed axis).
  if ('fontStretch' in ctx) (ctx as CanvasRenderingContext2D & { fontStretch: string }).fontStretch = 'condensed';
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Largest display size (≤ max) at which `text` fits into `maxLines` lines and `maxHeight` pixels. */
function fitDisplay(ctx: CanvasRenderingContext2D, text: string, max: number, min: number, maxWidth: number, maxLines: number, maxHeight: number) {
  for (let size = max; size >= min; size -= 4) {
    setDisplay(ctx, size);
    const lines = wrap(ctx, text, maxWidth);
    const fits = lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxWidth) && lines.length * size * 1.05 <= maxHeight;
    if (fits) return { size, lines };
  }
  setDisplay(ctx, min);
  return { size: min, lines: wrap(ctx, text, maxWidth).slice(0, maxLines) };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawCard(o: { topic: string; role: Role; outcome: Outcome; forfeit: boolean; site: string }): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const color = o.role === 'pro' ? C.pro : C.con;
  const maxW = W - PAD * 2;

  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // brand
  ctx.fillStyle = C.muted;
  setDisplay(ctx, 44);
  ctx.fillText('DEBATE A STRANGER', PAD, PAD);

  // label + topic
  ctx.fillStyle = C.soft;
  ctx.font = `400 42px ${BODY}`;
  ctx.fillText(o.role === 'pro' ? 'I had to defend this:' : 'I had to argue against this:', PAD, 245);

  const topic = fitDisplay(ctx, o.topic.toUpperCase(), 112, 56, maxW, 5, 440);
  ctx.fillStyle = C.text;
  let y = 245 + 42 + 30;
  for (const line of topic.lines) {
    ctx.fillText(line, PAD, y);
    y += topic.size * 1.05;
  }

  // role pill
  y += 56;
  const pill = `I WAS ${o.role === 'pro' ? 'FOR' : 'AGAINST'}`;
  setDisplay(ctx, 56);
  const pw = ctx.measureText(pill).width + 72;
  ctx.fillStyle = color;
  roundRect(ctx, PAD, y, pw, 92, 16);
  ctx.fill();
  ctx.fillStyle = C.bg;
  ctx.fillText(pill, PAD + 36, y + 18);

  // footer (fixed at the bottom)
  const footTop = H - PAD - 160;
  ctx.fillStyle = C.line;
  ctx.fillRect(PAD, footTop, maxW, 3);
  ctx.fillStyle = C.text;
  ctx.font = `400 42px ${BODY}`;
  ctx.fillText("Your turn. You don't pick the side.", PAD, footTop + 40);
  let siteSize = 50;
  do {
    ctx.font = `700 ${siteSize}px ${BODY}`;
    siteSize -= 2;
  } while (ctx.measureText(o.site).width > maxW && siteSize > 24);
  ctx.fillText(o.site, PAD, footTop + 100);

  // result, sitting just above the footer
  const resultText = RESULT[o.outcome].toUpperCase();
  const res = fitDisplay(ctx, resultText, resultText.length > 8 ? 140 : 190, 72, maxW, 1, 200);
  ctx.fillStyle = color;
  ctx.textBaseline = 'alphabetic';
  const resultBase = footTop - (o.forfeit ? 110 : 56);
  ctx.fillText(res.lines[0] ?? '', PAD, resultBase);
  if (o.forfeit) {
    ctx.fillStyle = C.soft;
    ctx.font = `400 42px ${BODY}`;
    ctx.fillText('(they walked out)', PAD, resultBase + 62);
  }
  return c;
}

export async function shareCard(o: { topic: string; role: Role; outcome: Outcome; forfeit: boolean }): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const canvas = drawCard({ ...o, site: location.host });
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('canvas export failed');
  const file = new File([blob], 'debate-a-stranger.png', { type: 'image/png' });
  const url = `${location.origin}/?ref=card`;
  const verb = o.role === 'pro' ? 'defend' : 'argue against';
  const text = `I had to ${verb} “${o.topic}” against a random stranger. Your turn:`;

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${text} ${url}` });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      // fall through to download
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return 'downloaded';
}
