// Renders og-image.png and share-card-examples/ with headless Edge/Chrome.
// Usage: node marketing/tools/render.mjs [site-address]  (default: the live address)
// Set BROWSER to the browser executable if Edge is not in its default place.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = process.argv[2] ?? 'debate.debateastranger.workers.dev';
const cardSite = site;
const browser = process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const work = mkdtempSync(join(tmpdir(), 'das-render-'));

// Paper-and-ink theme. Gold is reserved for the single most important accent.
const PAPER = '#f1e8d3';
const INK = '#16151a';
const CRIMSON = '#c4392c';
const NAVY = '#2b3454';
const IVORY = '#e8dcc0';
const GOLD = '#d9a520';
const RULE = '#cbbd9c';
const MUTED = '#6f6757';

const page = (w, h, css, body) => `<!doctype html><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${w}px;height:${h}px;overflow:hidden;background:${PAPER};color:${INK};
font-family:'Segoe UI',system-ui,sans-serif}
.serif{font-family:Georgia,'Times New Roman',serif;font-weight:700;line-height:1.08}
.head{display:flex;justify-content:space-between;border-bottom:3px solid ${RULE};padding-bottom:18px;
letter-spacing:5px;text-transform:uppercase;color:${MUTED}}
.badge{display:flex;align-items:center;justify-content:center;flex:none;background:${CRIMSON};color:${PAPER};
transform:rotate(-4deg);box-shadow:10px 10px 0 ${INK}}
.diamond{display:inline-block;flex:none;width:18px;height:18px;background:${CRIMSON};transform:rotate(45deg)}
.mark{background:${GOLD};padding:0 14px;box-decoration-break:clone;-webkit-box-decoration-break:clone}
${css}</style><body>${body}</body>`;

const og = page(1200, 630, `
.wrap{width:1200px;height:630px;padding:48px 72px;display:flex;flex-direction:column}
.head{font-size:20px}
.title{display:flex;align-items:center;gap:48px;margin-top:62px}
.badge{width:170px;height:170px;font-size:76px}
h1{font-size:104px}
.sub{display:flex;align-items:center;gap:22px;margin-top:56px;font-size:34px}
.row{display:flex;gap:22px;margin-top:auto;align-items:center}
.pill{font-size:34px;padding:14px 30px;color:${PAPER}}
.url{margin-left:auto;font-size:28px;color:${MUTED}}`,
`<div class="wrap">
<div class="head"><span>Random topic. Random side.</span><span>1 vs 1</span></div>
<div class="title"><div class="badge serif">vs</div><h1 class="serif">Debate a<br>Stranger</h1></div>
<div class="sub"><i class="diamond"></i><span>You don't pick the side. <b class="mark">Defend it anyway.</b></span></div>
<div class="row">
<div class="pill serif" style="background:${CRIMSON}">You: Agree</div>
<div class="pill serif" style="background:${NAVY}">Them: Disagree</div>
${site ? `<div class="url">${site}</div>` : ''}
</div></div>`);

const card = ({ topic, role, result }) => {
  const color = role === 'AGREE' ? CRIMSON : NAVY;
  return page(1080, 1350, `
.wrap{width:1080px;height:1350px;padding:72px 80px;display:flex;flex-direction:column}
.head{font-size:28px}
.label{display:flex;align-items:center;gap:22px;margin-top:84px;font-size:42px}
.topic{margin-top:36px;font-size:96px}
.role{margin-top:56px;align-self:flex-start;font-size:50px;padding:16px 34px;color:${PAPER};background:${color};box-shadow:10px 10px 0 ${INK}}
.result{margin-top:auto;align-self:flex-start;font-size:${result.length > 8 ? 96 : 150}px}
.foot{margin-top:64px;background:${IVORY};border-top:4px solid ${INK};padding:34px 36px;font-size:36px;display:flex;flex-direction:column;gap:8px}
.foot b{font-size:46px}`,
  `<div class="wrap">
<div class="head"><span>Debate a Stranger</span><span>1 vs 1</span></div>
<div class="label"><i class="diamond"></i><span>I had to defend this:</span></div>
<div class="topic serif">${topic}</div>
<div class="role serif">My side: ${role}</div>
<div class="result serif"><span class="mark">${result}</span></div>
<div class="foot"><span>Your turn. You don't pick the side.</span><b>${cardSite}</b></div>
</div>`);
};

const cards = {
  'cats-won': { topic: 'Cats are better than dogs.', role: 'AGREE', result: 'I won' },
  'pineapple-lost': { topic: 'Pineapple belongs on pizza.', role: 'DISAGREE', result: 'I lost' },
  'gollum-draw': { topic: 'Gollum would make a good roommate.', role: 'AGREE', result: 'Draw' },
  'sleep-disagree': { topic: 'Sleep is a waste of time.', role: 'DISAGREE', result: 'We both won?' },
};

function shot(html, w, h, file) {
  const src = join(work, 'page.html');
  writeFileSync(src, html);
  rmSync(file, { force: true });
  execFileSync(browser, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    '--no-first-run', `--user-data-dir=${join(work, 'profile')}`,
    `--window-size=${w},${h}`, `--screenshot=${file}`, pathToFileURL(src).href,
  ], { stdio: 'ignore', timeout: 60000 });
  console.log(file, statSync(file).size);
}

mkdirSync(join(out, 'share-card-examples'), { recursive: true });
shot(og, 1200, 630, join(out, 'og-image.png'));
for (const [name, data] of Object.entries(cards)) {
  shot(card(data), 1080, 1350, join(out, 'share-card-examples', `${name}.png`));
}
try { rmSync(work, { recursive: true, force: true }); } catch {}
