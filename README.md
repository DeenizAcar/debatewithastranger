# Debate a Stranger

Anonymous 1:1 text debates: random stranger, random topic, random side (agree or disagree), 2 minutes, then vote.
Cloudflare Workers + Durable Objects (SQLite, WebSocket Hibernation), Vite + vanilla TypeScript client.
See [PLAN.md](PLAN.md) for the product plan. Deployment lives in CLOUDFLARE.md (separate chat).

## Run locally

```sh
npm install
cp .dev.vars.example .dev.vars     # HASH_SECRET + DEV_MODE=1 (local only)
npm run build                      # client → client/dist
npx wrangler dev                   # http://localhost:8787
```

Two tabs on one machine share an IP, and the same IP is never matched with itself. With `DEV_MODE=1`
add `?devip=<anything>` to make each tab look like a different person:
`http://localhost:8787/?devip=alice` and `http://localhost:8787/?devip=bob`.

Shorter debates for testing: `npx wrangler dev --var DEBATE_SECONDS:20`.

## Scripts

| Command | What it does |
|---|---|
| `npm test` | vitest: matchmaking, votes, rate limits, message filter, tokens |
| `npm run typecheck` | strict TypeScript for worker and client |
| `npm run bots -- --n 200 --url http://localhost:8787` | load test with fake clients (refuses non-local hosts; needs `DEV_MODE=1`) |
| `npm run topics` | `scripts/topics-src.txt` → `data/topics.json` |
| `node scripts/build-flags.mjs <twemoji checkout>` | copies Twemoji flag SVGs into `client/public/flags/` |

## Layout

```
src/worker.ts      router: /ws/lobby, /ws/room/:id, /api/online, /api/invite, /api/e, /r/:id, static assets
src/lobby.ts       Lobby DO: queue (stored on socket attachments, survives hibernation), matching, bans (SQLite)
src/room.ts        Room DO: topic, roles, reveal → debate → vote via alarms, relay, reports
src/matchmaker.ts  pure logic (tested)
src/moderation.ts  IP hashing, room tokens, link/contact filter, EN+TR swear masking
src/protocol.ts    message types shared with the client
client/            Vite app: screens, share card (canvas 1080x1350), rules & privacy pages
```

## Credits

Flag graphics are from [Twemoji](https://github.com/jdecked/twemoji) (© Twitter, Inc. and other contributors), licensed under [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/). They live in `client/public/flags/` (see `LICENSE.txt` there) and are served from our own site.

## Config

- `wrangler.jsonc` vars: `DEBATE_SECONDS`, `REVEAL_SECONDS`, `REPORT_BAN_THRESHOLD`. Secret: `HASH_SECRET`.
- `client/public/og.png` is a copy of `marketing/og-image.png` (marketing owns the design).
- `.env` (build time, not committed; copy `.env.example`): `VITE_SITE_URL` (absolute URL used in OG/Twitter tags; update after the first deploy)
  and `VITE_CF_BEACON_TOKEN` (Cloudflare Web Analytics token; empty = off).
- Never set `DEV_MODE` in production. Without it the Worker refuses to run on a missing/weak `HASH_SECRET` (16+ chars) or a missing `cf-connecting-ip` header and answers 503.
