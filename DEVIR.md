# Devir notu

Son güncelleme: 2026-12-11. Güncel kod: `main`.

## Durum
- Canlı: https://debate.debateastranger.workers.dev (Cloudflare Workers + Durable Objects + D1).
- Yayında: kağıt teması, AGREE/DISAGREE, 2 dk tartışma, tam ekran yerleşim, ülke bayrakları, tüm tartışmaların 30 gün kaydı (D1 `debate-chatlog`).
- Raporlama: 1 saatte 3 farklı rapor = 24 saat ban; kullanıcıya bildirim gitmez (kullanıcı böyle kalsın dedi).
- Konuşmaları okuma: `npm run chats` (`-- --days 7`), çıktı `chatlogs/`. Canlı veritabanındaki hata `a438888` ile düzeltildi.
- Pazarlama dosyaları gözden geçirildi (`marketing/`, 2026-12-11): her link canlı adreste ve kanala özel `?ref=` etiketinde (tablo `posts.md` başında: xbio, x, xtr, xreply, xday2, reddit-sp/-iib/-webdev, hn, discord, seed, press, ph); kontrol listesinin en üstünde "sayaçlar `?ref=test` ile doğrulanmadan link paylaşılmaz" ön koşulu; örnek kartlar canlı adresle yeniden çizildi. Hiçbir şey henüz paylaşılmadı.

## Açık işler
### SIRADAKİ İŞ: sayaçları aç (link yayılmadan ÖNCE)
Kanal bazlı (`?ref=`) ve toplam ziyaretçi sayıları canlıda şu an toplanmıyor; geçmişe dönük toplanamaz.
0. **D1 yedeği hazır (kodda, main'de; henüz yayında değil).** `track()` artık Analytics Engine'e ek olarak D1'e (`debate-chatlog`, tablo `events_daily`: Türkiye günü, olay, ref, ülke, sayı; kişisel veri yok, 30 gün silmesi bu tabloya dokunmaz) yazıyor. Yerelde `?ref=test` ile doğrulandı. Canlıda açmak için (Cloudflare sohbeti, kullanıcı onayıyla), sırayla:
   - Uzak göç: `npx wrangler d1 migrations apply debate-chatlog --remote` (yalnız `0002_events.sql` uygulanır)
   - Yayın: `bash scripts/deploy-prod.sh`
   - Kontrol: siteye `?ref=test` ile gir, sonra `npm run stats -- --days 1` (ya da `bash scripts/stats.sh 1`); tabloda `test` satırı görünmeli.
   Analytics Engine yolu isteğe bağlı kaldı: `bash scripts/stats.sh --ae [gün]`.
1. Analytics Engine (artık şart değil): Cloudflare panelindeki etkinleştirme düğmesi çalışmamıştı, yeniden dene. Açılınca `8f69bcb` ile kaldırılan bağlantıyı `wrangler.jsonc`'ye geri koy.
2. Cloudflare Web Analytics: kurulmadı (token yok). Gizlilik sayfası kullanıldığını söylüyor; ya kur ya da o cümleyi çıkar.

### Diğer
- Lansmandan önce kullanıcı telefonda dener: iki ayrı internetten tam tur, paylaşım kartında doğru adres, davet linki ve DM önizlemesi.
- Lansman metinlerine canlı adres yazıldı (`marketing/posts.md`, basın e-postası, tohum mesajı).
- Lansman (kullanıcıda): X profil fotoğrafı ve kapağı birkaç gün önce; bio `i make strangers argue`; profil website alanına `?ref=xbio` ile site adresi. Liste: `marketing/launch-checklist.md`.
- `C:\GitHub\debatewithastranger-chatlog` worktree'si ve `chat-log` dalı birleşti, silinebilir (silmeden önce sor).

## Roller (yönetim düzeni)
Kullanıcı tek bir "yönetim sohbeti" ile konuşur; o, işi şu alanlara dağıtır:

| Rol | Alan |
|---|---|
| Geliştirme | `src/`, `client/`, `test/`, `migrations/`, `scripts/export-chats.mjs`, `scripts/stats.*`, `PLAN.md` |
| Cloudflare / yayın | `scripts/deploy-prod.sh`, `wrangler.jsonc`, `CLOUDFLARE` işleri, canlı kontrol |
| Pazarlama | `marketing/` |

"devir, devam et" denen oturum yönetim sohbetidir. Diğer sohbetler görünmüyorsa (başka hesap) küçük işleri kendisi yapar; büyük, ayrı işler için kullanıcıya yeni sohbet açmayı önerir. Limit harcamamak için gereksiz sohbet açma.

## Bu bilgisayara özgü (git'te yok)
`.env`, `.dev.vars` (`.dev.vars.example` kopyası; `DEV_MODE=1` yalnız yerelde) ve `npx wrangler login`. Başka bilgisayarda `npm install` sonrası bunlar gerekir. `HASH_SECRET` Cloudflare'de yüklü, değiştirme.

## Komutlar
`npm test` · `npm run build` · `npx wrangler dev` · `bash scripts/deploy-prod.sh` (onayla) · `npm run chats` · `npm run stats` (`-- --days 7`, `-- --local`)
