// Site feedback (footer form and result screen), oldest first, read from D1 (table feedback, migration 0003).
// Runs on your own computer through wrangler, like export-chats.mjs.
//
//   npm run feedback                    last 7 days, live database
//   npm run feedback -- --days 30       last 30 days (older notes are deleted anyway)
//   npm run feedback -- --local         the local `wrangler dev` database instead
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localTime, parseWranglerJson, TZ } from './export-chats.mjs';

const DB = 'debate-chatlog';
const DAY_MS = 86_400_000;
const LIMIT = 2000;

/** Single line: passed as one argument to `wrangler --command`. */
export function feedbackSql(sinceMs) {
  return (
    'SELECT ts, text, country, ref, source, debate_id FROM feedback ' +
    `WHERE ts >= ${Math.floor(Number(sinceMs))} ORDER BY ts, id LIMIT ${LIMIT}`
  );
}

export function checkFeedbackRow(r) {
  if (!Number.isFinite(r.ts) || typeof r.text !== 'string') {
    throw new Error(`unexpected row from D1 (missing ts/text): ${JSON.stringify(r).slice(0, 300)}`);
  }
}

export function formatFeedback(rows) {
  if (rows.length === 0) return 'No feedback in this period.\n';
  return (
    rows
      .map((r) => {
        const where = r.source === 'result' ? `result screen${r.debate_id ? `, debate ${String(r.debate_id).slice(0, 12)}…` : ''}` : 'footer';
        return `${localTime(r.ts)}  ${r.country || 'XX'}  ref=${r.ref || 'direct'}  (${where})\n  ${r.text}`;
      })
      .join('\n\n') + '\n'
  );
}

function main(argv) {
  const local = argv.includes('--local');
  const di = argv.indexOf('--days');
  const days = di >= 0 ? Number(argv[di + 1]) : 7;
  if (!Number.isFinite(days) || days <= 0) {
    console.error('--days needs a positive number, e.g. --days 7');
    process.exit(1);
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const wrangler = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  const sql = feedbackSql(Date.now() - days * DAY_MS);
  const r = spawnSync(process.execPath, [wrangler, 'd1', 'execute', DB, local ? '--local' : '--remote', '--json', '--command', sql], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  let rows;
  try {
    if (r.error) throw r.error;
    if (r.status !== 0) throw new Error(`wrangler failed (exit ${r.status}):\n${(r.stderr || r.stdout || '').slice(0, 1500)}`);
    rows = parseWranglerJson(r.stdout, checkFeedbackRow);
  } catch (e) {
    const hint = /no such table/.test(String(e.message))
      ? `\nThe feedback table is missing: npx wrangler d1 migrations apply ${DB} ${local ? '--local' : '--remote'}`
      : '';
    console.error(`Feedback export failed: ${e.message}${hint}`);
    process.exit(1);
  }
  console.log(`Feedback, last ${days} days, ${rows.length} notes. Times: ${TZ}. ${local ? 'Local' : 'Live'} database.\n`);
  process.stdout.write(formatFeedback(rows));
  if (rows.length === LIMIT) console.log(`\n(Showing the first ${LIMIT}; use a shorter --days.)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
