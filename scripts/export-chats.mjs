#!/usr/bin/env node
// Dump the chat log (D1 "debate-chatlog") to a readable text file, oldest debate first, times in Europe/Istanbul.
// Runs on your own computer through wrangler; there is no web page or API that serves these logs.
//
//   node scripts/export-chats.mjs                 last 30 days from the live database
//   node scripts/export-chats.mjs --days 7        last 7 days
//   node scripts/export-chats.mjs --local         the local `wrangler dev` database instead
//
// Output: chatlogs/chats-<date>-<time>.txt (chatlogs/ is git-ignored). Delete exports when you are done with them.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DB = 'debate-chatlog';
export const TZ = 'Europe/Istanbul';

const fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/** "2026-12-11 15:04:05" in Istanbul time. */
export function localTime(ms) {
  const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour === '24' ? '00' : p.hour}:${p.minute}:${p.second}`;
}

const SIDE = { agree: 'AGREE', disagree: 'DISAGREE' };
const END = { time: 'time ran out', skip: 'skipped', left: 'left' };

/**
 * Turns joined rows (one per message, or one per debate with null message columns) into the text file.
 * Rows must be ordered by started_at, debate id, then message time.
 */
export function formatTranscript(rows) {
  const out = [];
  let cur = null;
  for (const r of rows) {
    if (r.id !== cur) {
      cur = r.id;
      if (out.length) out.push('');
      out.push('='.repeat(72));
      out.push(`${localTime(r.started_at)} (${TZ})   ${r.mode === 'invite' ? 'friend challenge' : 'random match'}`);
      out.push(`Topic: ${r.topic}`);
      out.push(`A: ${SIDE[r.side0] ?? r.side0}, ${r.country0}    B: ${SIDE[r.side1] ?? r.side1}, ${r.country1}`);
      const how = r.end_reason
        ? r.end_reason === 'time'
          ? END.time
          : `${r.ended_by === 0 ? 'A' : r.ended_by === 1 ? 'B' : '?'} ${END[r.end_reason] ?? r.end_reason}`
        : 'unfinished';
      const res = r.outcome0 || r.outcome1 ? `   result: A ${r.outcome0 ?? '-'}, B ${r.outcome1 ?? '-'}` : '';
      const rep = r.reported0 || r.reported1 ? `   reported by: ${[r.reported0 ? 'A' : '', r.reported1 ? 'B' : ''].filter(Boolean).join(', ')}` : '';
      out.push(`Ended: ${how}${r.ended_at ? ` at ${localTime(r.ended_at).slice(11)}` : ''}${res}${rep}`);
      out.push('-'.repeat(72));
    }
    if (r.ts != null) out.push(`[${localTime(r.ts).slice(11)}] ${r.slot === 0 ? 'A' : 'B'}: ${String(r.text).replace(/\r?\n/g, '\n           ')}`);
  }
  return out.join('\n') + '\n';
}

export function exportSql(sinceMs) {
  return `SELECT d.id, d.started_at, d.mode, d.topic, d.side0, d.side1, d.country0, d.country1, d.ended_at, d.end_reason, d.ended_by,
  d.outcome0, d.outcome1, d.reported0, d.reported1, m.ts, m.slot, m.text
FROM debates d LEFT JOIN messages m ON m.debate_id = d.id
WHERE d.started_at >= ${Math.floor(sinceMs)}
ORDER BY d.started_at, d.id, m.ts, m.id;`;
}

function main(argv) {
  const local = argv.includes('--local');
  const di = argv.indexOf('--days');
  const days = di >= 0 ? Number(argv[di + 1]) : 30;
  if (!Number.isFinite(days) || days <= 0) throw new Error('--days needs a positive number');

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const sqlFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'chatlog-')), 'export.sql');
  fs.writeFileSync(sqlFile, exportSql(Date.now() - days * 86_400_000));

  // Run the project's own wrangler with node directly (no shell, so nothing in the arguments is interpreted).
  const wrangler = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  const r = spawnSync(process.execPath, [wrangler, 'd1', 'execute', DB, local ? '--local' : '--remote', '--json', '--file', sqlFile], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
  });
  fs.rmSync(path.dirname(sqlFile), { recursive: true, force: true });
  if (r.status !== 0) {
    process.stderr.write(r.stderr || r.stdout || 'wrangler failed\n');
    process.exit(1);
  }
  const parsed = JSON.parse(r.stdout.slice(r.stdout.indexOf('[')));
  const rows = parsed.flatMap((x) => x.results ?? []);

  const dir = path.join(root, 'chatlogs');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = localTime(Date.now()).replace(' ', '-').replace(/:/g, '');
  const file = path.join(dir, `chats-${stamp}.txt`);
  const debates = new Set(rows.map((x) => x.id)).size;
  fs.writeFileSync(file, `Debate a Stranger chat log, last ${days} days, ${debates} debates. Times: ${TZ}.\n\n` + formatTranscript(rows));
  console.log(`${debates} debates -> ${path.relative(root, file)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
