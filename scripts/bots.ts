// Load test: N fake clients queue up, get matched, debate, vote. LOCAL/TEST ONLY.
// There are never bot users on the live site; this script refuses non-local hosts.
//
//   npx wrangler dev --var DEBATE_SECONDS:20        (in another terminal; needs DEV_MODE=1 in .dev.vars)
//   node scripts/bots.ts --n 200 --url http://localhost:8787 --rounds 1
//
// Runs on Node 22+ (native TypeScript stripping + global WebSocket).

type Msg = { t: string; [k: string]: unknown };

const args = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i]!.replace(/^--/, ''), process.argv[i + 1] ?? '');
const N = Number(args.get('n') ?? 200);
const BASE = args.get('url') ?? 'http://localhost:8787';
const ROUNDS = Number(args.get('rounds') ?? 1);
const TIMEOUT_S = Number(args.get('timeout') ?? 300);

const host = new URL(BASE).hostname;
if (!['localhost', '127.0.0.1', '[::1]', '::1'].includes(host) && !host.endsWith('.localhost') && !host.endsWith('.test')) {
  console.error(`Refusing to run bots against ${host}: local/test hosts only.`);
  process.exit(1);
}
const WS = BASE.replace(/^http/, 'ws');

const stats = { queued: 0, matched: 0, revealed: 0, started: 0, msgsSent: 0, msgsRecv: 0, results: 0, forfeits: 0, cancelled: 0, errors: 0, filtered: 0, rate: 0 };
const LINES = ['That is simply not true.', 'Think about it for a second.', 'Here is my counterpoint.', 'Evidence says otherwise.', 'I respectfully disagree.'];

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function bot(i: number): Promise<void> {
  return new Promise((resolveBot) => {
    let rounds = 0;
    const devip = `bot${i}`;
    const gender = (['m', 'f', 'x'] as const)[i % 3];
    const pref = i % 10 === 0 && gender !== 'x' ? 'same' : 'any';

    const queue = () => {
      const lobby = new WebSocket(`${WS}/ws/lobby?devip=${devip}&ref=bots`);
      // Like the real client: a 'same' seeker accepts everyone after 15 s.
      let relax: ReturnType<typeof setTimeout> | undefined;
      lobby.onopen = () => {
        lobby.send(JSON.stringify({ t: 'join', gender, pref, blocked: [] }));
        if (pref === 'same') relax = setTimeout(() => lobby.readyState === WebSocket.OPEN && lobby.send(JSON.stringify({ t: 'join', gender, pref: 'any', blocked: [] })), 15_000);
      };
      lobby.onclose = () => clearTimeout(relax);
      lobby.onerror = () => stats.errors++;
      lobby.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as Msg;
        if (m.t === 'queue') stats.queued++;
        else if (m.t === 'matched') {
          stats.matched++;
          lobby.close();
          room(String(m.roomId), String(m.token));
        } else if (m.t === 'err') {
          if (m.code === 'rate') stats.rate++;
        } else if (m.t === 'busy' || m.t === 'banned') {
          stats.errors++;
          resolveBot();
        }
      };
    };

    const room = (roomId: string, token: string) => {
      const ws = new WebSocket(`${WS}/ws/room/${roomId}?token=${token}&devip=${devip}&ref=bots`);
      let talking: ReturnType<typeof setInterval> | undefined;
      let done = false;
      let cancelled = false;
      const next = () => {
        if (cancelled) {
          cancelled = false;
          setTimeout(queue, 200);
          return;
        }
        if (done) return;
        done = true;
        clearInterval(talking);
        rounds++;
        if (rounds < ROUNDS) setTimeout(queue, 200 + Math.random() * 500);
        else resolveBot();
      };
      ws.onerror = () => stats.errors++;
      ws.onclose = () => next();
      ws.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as Msg;
        switch (m.t) {
          case 'reveal':
            stats.revealed++;
            break;
          case 'start':
            stats.started++;
            // ~1 message every 4 s: well under the 2/s and 20/min limits
            talking = setInterval(() => {
              ws.send(JSON.stringify({ t: 'typing' }));
              ws.send(JSON.stringify({ t: 'msg', text: LINES[Math.floor(Math.random() * LINES.length)] }));
              stats.msgsSent++;
            }, 3000 + Math.random() * 2000);
            break;
          case 'msg':
            if (m.from === 'them') stats.msgsRecv++;
            break;
          case 'end':
            clearInterval(talking);
            if (m.reason === 'time') {
              const choices = ['me', 'them', 'draw'];
              setTimeout(() => ws.send(JSON.stringify({ t: 'vote', winner: choices[Math.floor(Math.random() * 3)] })), Math.random() * 3000);
            }
            break;
          case 'result':
            stats.results++;
            if (m.forfeit) stats.forfeits++;
            break;
          case 'cancelled':
            stats.cancelled++;
            cancelled = true; // the room closes next; onclose puts us back in the queue
            break;
          case 'err':
            if (m.code === 'filtered') stats.filtered++;
            if (m.code === 'rate') stats.rate++;
            break;
        }
      };
    };

    queue();
  });
}

const t0 = Date.now();
const timer = setInterval(() => console.log(`[${Math.round((Date.now() - t0) / 1000)}s]`, JSON.stringify(stats)), 5000);
const all: Promise<void>[] = [];
for (let i = 0; i < N; i++) {
  all.push(bot(i));
  await sleep(10); // ramp up
}
const finished = await Promise.race([Promise.all(all).then(() => true), sleep(TIMEOUT_S * 1000).then(() => false)]);
clearInterval(timer);
console.log('FINAL', JSON.stringify(stats));
const expectedResults = N * ROUNDS;
const ok = finished && stats.errors === 0 && stats.results >= expectedResults;
console.log(ok ? `PASS (${stats.results}/${expectedResults} results)` : `FAIL (finished=${finished}, results=${stats.results}/${expectedResults}, errors=${stats.errors})`);
process.exit(ok ? 0 : 1);
