#!/usr/bin/env bash
# Kanal (?ref=) bazında günlük sayılar (Türkiye saati).
# Git Bash'te: bash scripts/stats.sh [gün sayısı, varsayılan 3]
#
# Varsayılan kaynak D1 (debate-chatlog, events_daily tablosu): npm run stats ile aynı (scripts/stats.mjs),
# yalnız `npx wrangler login` gerekir.
#
# İsteğe bağlı: bash scripts/stats.sh --ae [gün]  Workers Analytics Engine'den okur (hesapta açılırsa).
# Gerekenler (ortam değişkeni ya da repo kökünde git dışındaki .env.cloudflare dosyası):
#   CLOUDFLARE_ACCOUNT_ID=...   dashboard → Workers & Pages → Account ID
#   CLOUDFLARE_API_TOKEN=...    My Profile → API Tokens → Custom token: Account / Account Analytics / Read
set -euo pipefail
cd "$(dirname "$0")/.."

if [ "${1:-}" != "--ae" ]; then
  days="${1:-3}"
  [[ "$days" =~ ^[0-9]{1,2}$ ]] || { echo "Kullanım: bash scripts/stats.sh [--ae] [gün]" >&2; exit 1; }
  exec node scripts/stats.mjs --days "$days"
fi
shift

days="${1:-3}"
[[ "$days" =~ ^[0-9]{1,2}$ ]] || { echo "Kullanım: bash scripts/stats.sh --ae [gün]" >&2; exit 1; }

if [ -f .env.cloudflare ]; then
  set -a
  # shellcheck disable=SC1090
  source <(tr -d '\r' <.env.cloudflare)
  set +a
fi
: "${CLOUDFLARE_ACCOUNT_ID:?CLOUDFLARE_ACCOUNT_ID eksik (script başındaki açıklamaya bak)}"
: "${CLOUDFLARE_API_TOKEN:?CLOUDFLARE_API_TOKEN eksik (script başındaki açıklamaya bak)}"

# Olay yazımı: blob1 = olay, blob2 = ref, blob3 = ülke. Örnekleme için SUM(_sample_interval).
sql="SELECT formatDateTime(timestamp, '%Y-%m-%d', 'Europe/Istanbul') AS day, blob2 AS channel, blob1 AS event,
  SUM(_sample_interval) AS n
FROM debate_events
WHERE timestamp > NOW() - INTERVAL '$days' DAY
GROUP BY day, channel, event
ORDER BY day, channel
FORMAT TabSeparated"

# Token komut satırında görünmesin diye header stdin'den veriliyor.
rows="$(printf 'header = "Authorization: Bearer %s"\n' "$CLOUDFLARE_API_TOKEN" |
  curl -sS --fail-with-body --config - --data-binary "$sql" \
    "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/analytics_engine/sql")" ||
  { echo "Sorgu başarısız: $rows" >&2; exit 1; }

if [ -z "$rows" ]; then
  echo "Son $days günde olay yok."
  exit 0
fi

printf '%s\n' "$rows" | tr -d '\r' | awk -F '\t' '
  NF == 4 {
    day = $1; ch = $2; ev = $3; n = $4 + 0
    total[day, ev] += n
    if (!(day in seenDay)) { seenDay[day] = 1; days[++nd] = day }
    # Ban olayının kanalı yok; kanal tablosuna sadece kullanıcı akışı girer.
    if (ev == "page_view" || ev == "queue_join" || ev == "match" || ev == "ai_match" || ev == "debate_finish" || ev == "card_share") {
      v[day, ch, ev] += n
      if (!((day, ch) in seen)) { seen[day, ch] = 1; keys[++nk] = day SUBSEP ch }
    }
  }
  END {
    print "| Tarih | Kanal | Ziyaret | Kuyruğa giren | Eşleşen kişi | Yapay zekayla eşleşen | Biten tartışma (kişi) | Kart paylaşımı |"
    print "|---|---|---|---|---|---|---|---|"
    for (i = 1; i <= nk; i++) {
      split(keys[i], k, SUBSEP); d = k[1]; c = k[2]
      printf "| %s | %s | %d | %d | %d | %d | %d | %d |\n", d, c, v[d,c,"page_view"], v[d,c,"queue_join"], v[d,c,"match"], v[d,c,"ai_match"], v[d,c,"debate_finish"], v[d,c,"card_share"]
    }
    print ""
    print "| Tarih | Davet oluşturma | Davetten katılan | Rapor | Ban | Geri bildirim |"
    print "|---|---|---|---|---|---|"
    for (i = 1; i <= nd; i++) {
      d = days[i]
      printf "| %s | %d | %d | %d | %d | %d |\n", d, total[d,"invite_create"], total[d,"invite_join"], total[d,"report"], total[d,"ban"], total[d,"feedback"]
    }
  }'
