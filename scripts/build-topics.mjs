// Converts scripts/topics-src.txt (one topic per line, "#category" headers) into data/topics.json.
import { readFileSync, writeFileSync } from 'node:fs';

const out = [];
const seen = new Set();
let cat = '';
for (const line of readFileSync('scripts/topics-src.txt', 'utf8').split(/\r?\n/)) {
  if (!line.trim()) continue;
  if (line.startsWith('#')) {
    cat = line.slice(1).trim();
    continue;
  }
  const base = line.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 6).join('-');
  let id = base;
  for (let i = 2; seen.has(id); i++) id = `${base}-${i}`;
  seen.add(id);
  out.push({ id, text: line.trim(), cat });
}
writeFileSync('data/topics.json', JSON.stringify(out, null, 1) + '\n');
console.log(`${out.length} topics written`);
