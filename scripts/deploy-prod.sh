#!/usr/bin/env bash
# Canlı yayın. Git Bash'te: bash scripts/deploy-prod.sh   (önce: npx wrangler login)
# Kontroller geçmeden yayınlamaz; HASH_SECRET yoksa ilk yayınla birlikte yükler.
# Commit edilmemiş değişiklik varken durur (bilerek geçmek için: ALLOW_DIRTY=1).
set -euo pipefail
cd "$(dirname "$0")/.."

die() { echo "HATA: $*" >&2; exit 1; }
wr() { npx --no-install wrangler "$@"; }

[ -d node_modules ] || npm ci

if [ "${ALLOW_DIRTY:-}" != "1" ] && [ -n "$(git status --porcelain)" ]; then
  git status --short
  die "commit edilmemiş değişiklik var"
fi

who="$(wr whoami 2>&1)" || die "$who"
if grep -qi "not authenticated" <<<"$who"; then die "giriş yapılmamış: npx wrangler login"; fi

# vite.config.ts bu değişkenlere ortam değişkeni olarak varsayılan atadığı için .env dosyası
# tek başına etkisiz kalıyor; derlemeden önce dışa aktar.
if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1090
  source <(grep -E '^VITE_[A-Z_]+=' .env | tr -d '\r' || true)
  set +a
fi

npm run typecheck
npm test
npm run build

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# Secret ilk yayınla birlikte gider; böylece site bir an bile secret'sız çalışmaz.
# Listeleme başka bir nedenle başarısız olursa dur: secret'ı yanlışlıkla değiştirme.
deploy_args=()
need_secret=0
if list="$(wr secret list 2>&1)"; then
  grep -q '"HASH_SECRET"' <<<"$list" || need_secret=1
elif grep -qiE "10007|not found|does not exist" <<<"$list"; then
  need_secret=1
else
  die "secret listesi alınamadı: $list"
fi
if [ "$need_secret" = 1 ]; then
  echo "HASH_SECRET yok, yeni değer üretiliyor."
  hex="$(openssl rand -hex 32)"
  printf 'HASH_SECRET=%s\n' "$hex" >"$tmp/secrets.env"
  deploy_args=(--secrets-file "$tmp/secrets.env")
fi

wr deploy ${deploy_args[@]+"${deploy_args[@]}"} | tee "$tmp/deploy.log"

# OG etiketlerindeki adres gerçek adresle aynı mı? workers.dev tahmini yanlışsa düzeltip tekrar yayınla.
live="$(grep -oE 'https://[a-z0-9.-]+\.workers\.dev' "$tmp/deploy.log" | head -n 1 || true)"
built="$(grep -oE 'rel="canonical" href="[^"]*"' client/dist/index.html | sed -E 's/.*href="//; s#/?"$##')"
if [ -n "$live" ] && [ "$live" != "$built" ] && [[ "$built" == *.workers.dev ]]; then
  echo "OG adresi $built, gerçek adres $live. .env güncellenip tekrar yayınlanıyor."
  touch .env
  { grep -v '^VITE_SITE_URL=' .env || true; echo "VITE_SITE_URL=$live"; } >"$tmp/env"
  cp "$tmp/env" .env
  export VITE_SITE_URL="$live"
  npm run build
  wr deploy
fi

echo
echo "Yayında: ${live:-<adres çıktıda bulunamadı>}"
echo "Canlı loglar: npx wrangler tail    Geri alma: npx wrangler rollback"
