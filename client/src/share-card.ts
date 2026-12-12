// Result share card: 1080x1350 PNG drawn on a canvas. Shared via navigator.share when possible, otherwise downloaded.
// Paper theme: cream page, ink text, crimson diamonds; FOR is crimson, AGAINST navy; gold only for your side.
import type { Outcome, Role } from '../../src/protocol';
import { countryName, flagUrl, knownCountry } from './ui';

const W = 1080;
const H = 1350;
const PAD = 84;

// Same values as marketing/tools/render.mjs
const C = {
  paper: '#f1e8d3',
  ivory: '#e8dcc0',
  ink: '#16151a',
  soft: '#3b3934',
  muted: '#6f6757',
  line: '#cbbd9c',
  crimson: '#c4392c',
  navy: '#2b3454',
  gold: '#d9a520',
};

const SERIF = 'Georgia, "Iowan Old Style", "Palatino Linotype", "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif';

const RESULT: Record<Outcome, { badge: string; text: string }> = {
  win: { badge: 'W', text: 'and I won.' },
  lose: { badge: 'L', text: 'and I lost.' },
  draw: { badge: 'D', text: 'and it was a draw.' },
  disagree: { badge: '?', text: 'and we both think we won.' },
};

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

/** Largest size (≤ max) at which `text` fits into `maxLines` lines and `maxHeight` pixels. */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (size: number) => string, max: number, min: number, maxWidth: number, maxLines: number, maxHeight: number, lh = 1.15) {
  for (let size = max; size >= min; size -= 4) {
    ctx.font = font(size);
    const lines = wrap(ctx, text, maxWidth);
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxWidth) && lines.length * size * lh <= maxHeight) return { size, lines };
  }
  ctx.font = font(min);
  return { size: min, lines: wrap(ctx, text, maxWidth).slice(0, maxLines) };
}

/** Wide-tracked small capitals. */
function caps(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, align: 'left' | 'right' = 'left'): void {
  ctx.font = `600 ${size}px ${SANS}`;
  ctx.fillStyle = color;
  const spacing = size * 0.2;
  const chars = [...text.toUpperCase()];
  const width = chars.reduce((w, ch) => w + ctx.measureText(ch).width + spacing, -spacing);
  let cx = align === 'right' ? x - width : x;
  for (const ch of chars) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + spacing;
  }
}

function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.fillStyle = C.crimson;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r, cy);
  ctx.closePath();
  ctx.fill();
}

/** Tilted crimson square with a black offset shadow. */
function badge(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, text: string, color: string): void {
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate((-4 * Math.PI) / 180);
  ctx.fillStyle = C.ink;
  ctx.fillRect(-size / 2 + 10, -size / 2 + 10, size, size);
  ctx.fillStyle = color;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.fillStyle = C.paper;
  ctx.font = `700 ${Math.round(size * 0.58)}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, size * 0.04);
  ctx.restore();
}

export function drawCard(o: { topic: string; role: Role; outcome: Outcome; forfeit: boolean; dropped?: boolean; site: string; country?: string; ai?: boolean; streak?: number; flag?: CanvasImageSource | null }): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const maxW = W - PAD * 2;
  const res = RESULT[o.outcome];
  const sideColor = o.role === 'pro' ? C.crimson : C.navy;

  ctx.fillStyle = C.paper;
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // running header + rule
  caps(ctx, 'Debate a Stranger', PAD, PAD, 26, C.muted);
  // right side of the header: "vs <flag> <country>"
  const cc = o.country ?? 'XX';
  const known = !o.ai && knownCountry(cc);
  const oppName = o.ai ? 'an AI' : known ? countryName(cc) : 'a stranger';
  caps(ctx, oppName, W - PAD, PAD, 26, C.muted, 'right');
  ctx.font = `600 26px ${SANS}`;
  const nameW = [...oppName.toUpperCase()].reduce((w, ch) => w + ctx.measureText(ch).width + 26 * 0.2, -26 * 0.2);
  let hx = W - PAD - nameW - 12;
  if (o.flag && known) {
    ctx.drawImage(o.flag, hx - 36, PAD - 6, 36, 36);
    hx -= 36 + 12;
  }
  caps(ctx, 'vs', hx, PAD, 26, C.muted, 'right');
  ctx.fillStyle = C.line;
  ctx.fillRect(PAD, PAD + 50, maxW, 3);

  // badge + headline
  const by = PAD + 110;
  badge(ctx, PAD, by, 150, res.badge, sideColor);
  const side = o.role === 'pro' ? 'AGREE' : 'DISAGREE';
  ctx.fillStyle = C.ink;
  ctx.font = `700 76px ${SERIF}`;
  ctx.fillText('My side:', PAD + 200, by + 8);
  // the side, in the single gold highlight
  ctx.font = `700 76px ${SERIF}`;
  const sw = ctx.measureText(side).width;
  ctx.fillStyle = C.gold;
  ctx.fillRect(PAD + 194, by + 94, sw + 24, 86);
  ctx.fillStyle = C.ink;
  ctx.fillText(side, PAD + 206, by + 98);

  // section: the topic
  let y = by + 240;
  diamond(ctx, PAD + 10, y + 16, 11);
  caps(ctx, 'The topic', PAD + 36, y + 2, 26, C.muted);
  y += 64;
  const footTop = H - PAD - 150;
  const showStreak = (o.streak ?? 0) >= 2;
  const resultBlock = (o.forfeit ? 190 : 140) + (showStreak ? 70 : 0);
  const topic = fit(ctx, `“${o.topic}”`, (s) => `700 ${s}px ${SERIF}`, 104, 52, maxW, 6, footTop - resultBlock - y - 60);
  ctx.fillStyle = C.ink;
  for (const line of topic.lines) {
    ctx.fillText(line, PAD, y);
    y += topic.size * 1.15;
  }

  // section: the result
  y += 34;
  diamond(ctx, PAD + 10, y + 16, 11);
  caps(ctx, 'The verdict', PAD + 36, y + 2, 26, C.muted);
  y += 56;
  ctx.fillStyle = sideColor;
  const verdict = fit(ctx, res.text, (s) => `700 ${s}px ${SERIF}`, 64, 40, maxW, 1, 80);
  ctx.fillText(verdict.lines[0] ?? '', PAD, y);
  if (o.forfeit) {
    ctx.fillStyle = C.soft;
    ctx.font = `400 36px ${SANS}`;
    ctx.fillText(o.dropped ? 'My opponent’s connection dropped.' : 'My opponent walked out.', PAD, y + verdict.size * 1.2);
  }
  if (showStreak) {
    // "3 WINS IN A ROW" in caps under the verdict, same muted ink as the section labels, gold rule before it
    const sy = y + verdict.size * 1.2 + (o.forfeit ? 56 : 0) + 14;
    ctx.fillStyle = C.gold;
    ctx.fillRect(PAD, sy + 4, 10, 30);
    caps(ctx, `${o.streak} wins in a row`, PAD + 24, sy + 2, 30, C.ink);
  }

  // footer
  ctx.fillStyle = C.line;
  ctx.fillRect(PAD, footTop, maxW, 3);
  ctx.fillStyle = C.soft;
  ctx.font = `400 38px ${SANS}`;
  ctx.fillText("Your turn. You don't pick the side.", PAD, footTop + 34);
  ctx.fillStyle = C.ink;
  const site = fit(ctx, o.site, (s) => `700 ${s}px ${SANS}`, 46, 24, maxW, 1, 60);
  ctx.fillText(site.lines[0] ?? '', PAD, footTop + 92);
  return c;
}

/** Loads the opponent's flag SVG (same origin, so the canvas stays exportable). Null if it fails. */
async function loadFlag(cc: string): Promise<HTMLImageElement | null> {
  const img = new Image(72, 72);
  img.src = flagUrl(cc);
  try {
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

export async function shareCard(o: { topic: string; role: Role; outcome: Outcome; forfeit: boolean; dropped?: boolean; country: string; ai?: boolean; streak?: number }): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const canvas = drawCard({ ...o, site: location.host, flag: o.ai ? null : await loadFlag(o.country) });
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('canvas export failed');
  const file = new File([blob], 'debate-a-stranger.png', { type: 'image/png' });
  const url = `${location.origin}/?ref=card`;
  const verb = o.role === 'pro' ? 'defend' : 'argue against';
  const text = `I had to ${verb} “${o.topic}” against ${o.ai ? 'an AI' : 'a random stranger'}. Your turn:`;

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
