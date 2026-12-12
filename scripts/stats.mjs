// Visit / channel (?ref=) counters per day (Turkey time), read from the D1 table events_daily (migration 0002).
// Runs on your own computer through wrangler, like export-chats.mjs.
//
//   npm run stats                       last 3 days, live database
//   npm run stats -- --days 14          last 14 days
//   npm run stats -- --local            the local `wrangler dev` database instead
//
// Analytics Engine (if it is ever enabled) is still readable with: bash scripts/stats.sh --ae [days]
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseWranglerJson } from './export-chats.mjs';

const DB = 'debate-chatlog';
const DAY_MS = 86_400_000;
const TR_OFFSET_MS = 3 * 3_600_000; // Turkey: UTC+3 all year, same as trDay() in src/env.ts

export const FUNNEL = ['page_view', 'queue_join', 'match', 'ai_match', 'debate_finish', 'card_share'];
const OTHER = ['invite_create', 'invite_join', 'report', 'ban', 'feedback', 'ai_call'];

/** First day (YYYY-MM-DD, Turkey time) of a `days`-long window ending today. */
export function sinceDay(now, days) {
  return new Date(now + TR_OFFSET_MS - (days - 1) * DAY_MS).toISOString().slice(0, 10);
}

/** Single line: passed as one argument to `wrangler --command`. */
export function statsSql(since) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error(`bad day: ${since}`);
  return (
    'SELECT day, ref, event, country, SUM(n) AS n FROM events_daily ' +
    `WHERE day >= '${since}' GROUP BY day, ref, event, country ORDER BY day, ref, event, country`
  );
}

export function checkStatsRow(r) {
  if (typeof r.day !== 'string' || typeof r.event !== 'string' || !Number.isFinite(r.n)) {
    throw new Error(`unexpected row from D1 (missing day/event/n): ${JSON.stringify(r).slice(0, 300)}`);
  }
}

/** Markdown tables: funnel per day and channel, other events per day, visits per country. */
export function formatStats(rows) {
  if (rows.length === 0) return 'No events in this period.\n';
  const add = (m, k, n) => m.set(k, (m.get(k) ?? 0) + n);
  const funnel = new Map(); // "day\tref" -> Map(event -> n)
  const other = new Map(); // day -> Map(event -> n)
  const countries = new Map(); // country -> page views
  for (const r of rows) {
    const n = Number(r.n);
    if (FUNNEL.includes(r.event)) {
      const k = `${r.day}\t${r.ref}`;
      if (!funnel.has(k)) funnel.set(k, new Map());
      add(funnel.get(k), r.event, n);
    } else {
      if (!other.has(r.day)) other.set(r.day, new Map());
      add(other.get(r.day), r.event, n);
    }
    if (r.event === 'page_view') add(countries, r.country, n);
  }
  const out = [];
  out.push('| Tarih | Kanal | Ziyaret | Kuyruğa giren | Eşleşen kişi | Yapay zekayla eşleşen | Biten tartışma (kişi) | Kart paylaşımı |');
  out.push('|---|---|---|---|---|---|---|---|');
  for (const [k, m] of funnel) {
    const [day, ref] = k.split('\t');
    out.push(`| ${day} | ${ref} | ${FUNNEL.map((e) => m.get(e) ?? 0).join(' | ')} |`);
  }
  const days = [...new Set(rows.map((r) => r.day))];
  out.push('', '| Tarih | Davet oluşturma | Davetten katılan | Rapor | Ban | Geri bildirim | AI çağrısı (~2,5 nöron) |', '|---|---|---|---|---|---|---|');
  for (const d of days) out.push(`| ${d} | ${OTHER.map((e) => other.get(d)?.get(e) ?? 0).join(' | ')} |`);
  if (countries.size) {
    out.push('', '| Ülke | Ziyaret |', '|---|---|');
    for (const [c, n] of [...countries].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) out.push(`| ${c} | ${n} |`);
  }
  return out.join('\n') + '\n';
}

function main(argv) {
  const local = argv.includes('--local');
  const di = argv.indexOf('--days');
  const days = di >= 0 ? Number(argv[di + 1]) : 3;
  if (!Number.isInteger(days) || days <= 0) {
    console.error('--days needs a positive whole number, e.g. --days 7');
    process.exit(1);
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const wrangler = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  const sql = statsSql(sinceDay(Date.now(), days));
  const r = spawnSync(process.execPath, [wrangler, 'd1', 'execute', DB, local ? '--local' : '--remote', '--json', '--command', sql], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  let rows;
  try {
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error(`wrangler failed (exit ${r.status}):\n${(r.stderr || r.stdout || '').slice(0, 1500)}`);
    rows = parseWranglerJson(r.stdout, checkStatsRow);
  } catch (e) {
    const hint = /no such table/.test(String(e.message))
      ? `\nThe events_daily table is missing: npx wrangler d1 migrations apply ${DB} ${local ? '--local' : '--remote'}`
      : '';
    console.error(`Stats failed: ${e.message}${hint}`);
    process.exit(1);
  }
  console.log(`Last ${days} days (Europe/Istanbul), ${local ? 'local' : 'live'} database:\n`);
  process.stdout.write(formatStats(rows));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
