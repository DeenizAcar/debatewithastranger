# Devir notu

Son güncelleme: 2026-12-11. Güncel kod: `main`.

## Durum
- Canlı: https://debate.debateastranger.workers.dev (Cloudflare Workers + Durable Objects + D1).
- Yayında: kağıt teması, AGREE/DISAGREE, 2 dk tartışma, tam ekran yerleşim, ülke bayrakları, tüm tartışmaların 30 gün kaydı (D1 `debate-chatlog`).
- Raporlama: 1 saatte 3 farklı rapor = 24 saat ban; kullanıcıya bildirim gitmez (kullanıcı böyle kalsın dedi).
- Konuşmaları okuma: `npm run chats` (`-- --days 7`), çıktı `chatlogs/`. Canlı veritabanındaki hata `a438888` ile düzeltildi.
- Pazarlama dosyaları gözden geçirildi (`marketing/`, 2026-12-11): her link canlı adreste ve kanala özel `?ref=` etiketinde (tablo `posts.md` başında: xbio, x, xtr, xreply, xday2, reddit-sp/-iib/-webdev, hn, discord, seed, press, ph); kontrol listesinin en üstünde "sayaçlar `?ref=test` ile doğrulanmadan link paylaşılmaz" ön koşulu; örnek kartlar canlı adresle yeniden çizildi. Hiçbir şey henüz paylaşılmadı.

## Açık işler
### BİTTİ (2026-12-11): sayaçlar canlıda açık
- D1 sayaçları yayında: uzak göç `0002_events.sql` uygulandı, yayın sürümü `bb9e8c09`. Canlıya `?ref=test` ile girildi, `npm run stats -- --days 1` tabloda `test | 1 ziyaret` (TR) gösterdi. Link paylaşımının önündeki ön koşul kalktı. (Bu `test` satırı sayılarda kalır, analizde yok say.)
- Sayıları okuma: `npm run stats -- --days N` (ya da `bash scripts/stats.sh N`).
- Analytics Engine: 2026-12-11 yeniden denendi, panel düğmesi yine tıklanmıyor. Artık şart değil; bağlantı `wrangler.jsonc`'de yorumda. İleride açılırsa yorumu geri aç (`bash scripts/stats.sh --ae`).
- Cloudflare Web Analytics: kurulmayacak (kullanıcı kararı); gizlilik sayfasındaki cümle çıkarıldı (`407939e`, yayında).

### SÜRÜYOR: yapay zeka rakip (Workers AI)
- Kullanıcı istedi (2026-12-11): sırada 20 sn kimse yoksa etiketli bir AI rakip. Gerçek insan her zaman önce, ekranda AI olduğu yazar, gizli bot yok.
- Sağlayıcı: Cloudflare Workers AI (ücretsiz kota, anahtar yok). Grok/Cursor anahtarları bu iş için uygun değil (ayrı ücretli API / kullanım şartları).
- Geliştirme sohbetinde yapılıyor, `main`. Yayın kullanıcı onayıyla.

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
