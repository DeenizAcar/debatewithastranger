#!/usr/bin/env node
// Dump the chat log (D1 "debate-chatlog") to a readable text file, oldest debate first, times in Europe/Istanbul.
// Runs on your own computer through wrangler; there is no web page or API that serves these logs.
//
//   node scripts/export-chats.mjs                 last 30 days from the live database
//   node scripts/export-chats.mjs --days 7        last 7 days
//   node scripts/export-chats.mjs --local         the local `wrangler dev` database instead
//
// Uses `wrangler d1 execute --command`: with --remote, `--file` only returns a summary, no rows.
//
// Output: chatlogs/chats-<date>-<time>.txt (chatlogs/ is git-ignored). Delete exports when you are done with them.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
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
      out.push(`${localTime(r.started_at)} (${TZ})   ${({ invite: 'friend challenge', ai: 'AI opponent (B is the AI)', rematch: 'rematch (from Past debates)', chat: 'chat (from Past debates, no sides)' })[r.mode] ?? 'random match'}`);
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

/** Rows per wrangler call. Pages keep each D1 response small, so long exports are never cut off. */
export const PAGE = 500;

/** One page of the export, oldest debate first. Single line: it is passed as one argument to `wrangler --command`. */
export function exportSql(sinceMs, offset = 0, limit = PAGE) {
  return [
    'SELECT d.id, d.started_at, d.mode, d.topic, d.side0, d.side1, d.country0, d.country1, d.ended_at, d.end_reason, d.ended_by,',
    'd.outcome0, d.outcome1, d.reported0, d.reported1, m.id AS mid, m.ts, m.slot, m.text',
    'FROM debates d LEFT JOIN messages m ON m.debate_id = d.id',
    `WHERE d.started_at >= ${Math.floor(sinceMs)}`,
    'ORDER BY d.started_at, d.id, m.ts, m.id',
    `LIMIT ${Math.floor(limit)} OFFSET ${Math.floor(offset)}`,
  ].join(' ');
}

/**
 * Rows from `wrangler d1 execute --json` output. wrangler may print other lines before the JSON; a reply without
 * a results array (as `--remote --file` gives: only a summary) is an error, not an empty export.
 * `check(row)` throws on a row of the wrong shape (default: a chat log row).
 */
export function parseWranglerJson(stdout, check = checkDebateRow) {
  const at = stdout.search(/^\s*\[/m);
  let parsed;
  try {
    parsed = JSON.parse(stdout.slice(at < 0 ? 0 : at));
  } catch {
    throw new Error(`wrangler did not return JSON. Its output began with:\n${stdout.slice(0, 400)}`);
  }
  if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('unexpected wrangler reply: expected a JSON array');
  const rows = [];
  for (const part of parsed) {
    if (!part || part.success === false) throw new Error(`D1 query failed: ${JSON.stringify(part?.error ?? part).slice(0, 400)}`);
    if (!Array.isArray(part.results)) {
      throw new Error(`unexpected wrangler reply (no rows, only: ${Object.keys(part).join(', ')}). It must be run with --command, not --file.`);
    }
    rows.push(...part.results);
  }
  for (const r of rows) check(r);
  return rows;
}

function checkDebateRow(r) {
  if (typeof r.id !== 'string' || !Number.isFinite(r.started_at)) {
    throw new Error(`unexpected row from D1 (missing id/started_at): ${JSON.stringify(r).slice(0, 300)}`);
  }
}

/**
 * Fetches every page until one comes back short. `query(sql)` returns the rows of one page. A message written
 * while the export runs can shift later rows by one between pages; duplicates are dropped (debate id + message id).
 */
export function fetchAll(query, sinceMs, page = PAGE) {
  const rows = [];
  const seen = new Set();
  for (let offset = 0; ; offset += page) {
    const got = query(exportSql(sinceMs, offset, page));
    for (const r of got) {
      const key = `${r.id}:${r.mid ?? "-"}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(r);
    }
    if (got.length < page) return rows;
  }
}

function main(argv) {
  const local = argv.includes('--local');
  const di = argv.indexOf('--days');
  const days = di >= 0 ? Number(argv[di + 1]) : 30;
  if (!Number.isFinite(days) || days <= 0) {
    console.error('--days needs a positive number, e.g. --days 7');
    process.exit(1);
  }

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  // The project's own wrangler, run by node directly: no shell, so the SQL argument is passed as is (also on Windows).
  const wrangler = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  const query = (sql) => {
    const r = spawnSync(process.execPath, [wrangler, 'd1', 'execute', DB, local ? '--local' : '--remote', '--json', '--command', sql], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 512 * 1024 * 1024,
    });
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error(`wrangler failed (exit ${r.status}):\n${(r.stderr || r.stdout || '').slice(0, 1500)}`);
    return parseWranglerJson(r.stdout);
  };

  let rows;
  try {
    rows = fetchAll(query, Date.now() - days * 86_400_000);
  } catch (e) {
    console.error(`Export failed: ${e.message}`);
    process.exit(1);
  }

  const dir = path.join(root, 'chatlogs');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = localTime(Date.now()).replace(' ', '-').replace(/:/g, '');
  const file = path.join(dir, `chats-${stamp}.txt`);
  const debates = new Set(rows.map((x) => x.id)).size;
  const messages = rows.filter((x) => x.ts != null).length;
  const head = `Debate a Stranger chat log, last ${days} days, ${debates} debates, ${messages} messages. Times: ${TZ}.\n\n`;
  fs.writeFileSync(file, head + (debates ? formatTranscript(rows) : 'No debates in this period.\n'));
  console.log(`${debates} debates, ${messages} messages -> ${path.relative(root, file)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
