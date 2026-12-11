// Copies Twemoji flag SVGs into client/public/flags/<cc>.svg (served from our own site, no CDN).
// Source: a checkout of https://github.com/jdecked/twemoji (graphics CC-BY 4.0).
//   git clone --depth 1 --filter=blob:none --sparse https://github.com/jdecked/twemoji tw
//   cd tw && git sparse-checkout set --no-cone '/assets/svg/1f1*-1f1*.svg' '/assets/svg/1f3f3.svg' '/LICENSE-GRAPHICS'
//   node scripts/build-flags.mjs path/to/tw
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const src = process.argv[2];
if (!src) throw new Error('usage: node scripts/build-flags.mjs <twemoji checkout>');
const svgDir = join(src, 'assets', 'svg');
const out = 'client/public/flags';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const RI = 0x1f1e6; // regional indicator A
let n = 0;
for (const f of readdirSync(svgDir)) {
  const m = f.match(/^(1f1[ef][0-9a-f])-(1f1[ef][0-9a-f])\.svg$/);
  if (!m) continue;
  const cc = [m[1], m[2]].map((h) => String.fromCharCode(65 + parseInt(h, 16) - RI)).join('').toLowerCase();
  const svg = readFileSync(join(svgDir, f), 'utf8');
  if (/<script|on\w+=|href=/i.test(svg)) throw new Error(`unexpected content in ${f}`);
  copyFileSync(join(svgDir, f), join(out, `${cc}.svg`));
  n++;
}
// Fallback for unknown countries: white flag.
copyFileSync(join(svgDir, '1f3f3.svg'), join(out, 'xx.svg'));
writeFileSync(
  join(out, 'LICENSE.txt'),
  `Flag graphics from Twemoji (https://github.com/jdecked/twemoji)\nCopyright 2019 Twitter, Inc and other contributors; 2024 onwards jdecked and other contributors.\nLicensed under CC-BY 4.0: https://creativecommons.org/licenses/by/4.0/\nFiles renamed to ISO 3166 two-letter codes; xx.svg is the white flag, used for unknown countries.\n\n` +
    readFileSync(join(src, 'LICENSE-GRAPHICS'), 'utf8'),
);
console.log(`${n} flags + xx.svg written to ${out}`);
