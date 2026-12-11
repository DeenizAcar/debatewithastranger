// Renders og-image.png and share-card-examples/ with headless Edge/Chrome.
// Usage: node marketing/tools/render.mjs [site-address]
// Set BROWSER to the browser executable if Edge is not in its default place.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = process.argv[2];
const cardSite = site ?? 'your-address.workers.dev';
const browser = process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const work = mkdtempSync(join(tmpdir(), 'das-render-'));

const FOR = '#c8f135';
const AGAINST = '#ff5d8f';

const page = (w, h, css, body) => `<!doctype html><meta charset="utf-8"><style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${w}px;height:${h}px;overflow:hidden;background:#121016;color:#f5f2ea;
font-family:'Segoe UI',system-ui,sans-serif}
.display{font-family:Bahnschrift,'Segoe UI',sans-serif;font-weight:700;font-stretch:condensed;
text-transform:uppercase;line-height:1}
${css}</style><body>${body}</body>`;

const og = page(1200, 630, `
.wrap{width:1200px;height:630px;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between}
h1{font-size:150px}
h1 span{color:${FOR}}
.sub{font-size:38px;color:#bdb7c9}
.row{display:flex;gap:20px;align-items:center}
.pill{font-size:44px;padding:14px 30px;border-radius:14px;color:#121016}
.vs{font-size:34px;color:#8d869c}
.url{margin-left:auto;font-size:30px;color:#bdb7c9}`,
`<div class="wrap">
<h1 class="display">Debate a<br><span>Stranger</span></h1>
<p class="sub">Random stranger. Random topic. Random side. Now defend it.</p>
<div class="row">
<div class="pill display" style="background:${FOR}">You: For</div>
<div class="vs display">vs</div>
<div class="pill display" style="background:${AGAINST}">Them: Against</div>
${site ? `<div class="url">${site}</div>` : ''}
</div></div>`);

const card = ({ topic, role, result }) => {
  const color = role === 'FOR' ? FOR : AGAINST;
  return page(1080, 1350, `
.wrap{width:1080px;height:1350px;padding:80px;display:flex;flex-direction:column}
.brand{font-size:44px;color:#8d869c;letter-spacing:2px}
.label{margin-top:110px;font-size:42px;color:#bdb7c9}
.topic{margin-top:24px;font-size:112px;line-height:1.05}
.role{margin-top:56px;align-self:flex-start;font-size:56px;padding:18px 36px;border-radius:16px;color:#121016;background:${color}}
.result{margin-top:auto;padding-top:40px;font-size:${result.length > 8 ? 140 : 190}px;color:${color}}
.foot{margin-top:56px;border-top:3px solid #34303f;padding-top:40px;font-size:42px;display:flex;flex-direction:column;gap:8px}
.foot b{font-size:50px}`,
  `<div class="wrap">
<div class="brand display">Debate a Stranger</div>
<div class="label">I had to defend this:</div>
<div class="topic display">${topic}</div>
<div class="role display">I was ${role}</div>
<div class="result display">${result}</div>
<div class="foot"><span>Your turn. You don't pick the side.</span><b>${cardSite}</b></div>
</div>`);
};

const cards = {
  'cats-won': { topic: 'Cats are better than dogs.', role: 'FOR', result: 'I won' },
  'pineapple-lost': { topic: 'Pineapple belongs on pizza.', role: 'AGAINST', result: 'I lost' },
  'gollum-draw': { topic: 'Gollum would make a good roommate.', role: 'FOR', result: 'Draw' },
  'sleep-disagree': { topic: 'Sleep is a waste of time.', role: 'AGAINST', result: 'We both won?' },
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
