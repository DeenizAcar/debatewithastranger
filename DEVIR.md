# Devir notu

Son güncelleme: 2026-12-11. Güncel kod: `main`.

## Durum
- Canlı: https://debate.debateastranger.workers.dev (Cloudflare Workers + Durable Objects + D1).
- Yayında: kağıt teması, AGREE/DISAGREE, 2 dk tartışma, tam ekran yerleşim, ülke bayrakları, tüm tartışmaların 30 gün kaydı (D1 `debate-chatlog`).
- Raporlama: 1 saatte 3 farklı rapor = 24 saat ban; kullanıcıya bildirim gitmez (kullanıcı böyle kalsın dedi).
- Konuşmaları okuma: `npm run chats` (`-- --days 7`), çıktı `chatlogs/`. Canlı veritabanındaki hata `a438888` ile düzeltildi.
- Pazarlama dosyaları gözden geçirildi (`marketing/`, 2026-12-11): her link canlı adreste ve kanala özel `?ref=` etiketinde (tablo `posts.md` başında: xbio, x, xtr, xreply, xday2, reddit-sp/-iib/-webdev, hn, discord, seed, press, ph, xfriend, xfriendtr); X lansman metinleri iki hesaba göre yazıldı (`posts.md`: "X: kendi hesap", "X: arkadaş hesabı"; arkadaş 17:10-17:20 Türkçe paylaşır, `?ref=xfriendtr`; popüler tweet'lere yanıt şablonları `xreply`/`xreplytr`, saatte en fazla 3-4, çoğu linksiz); kontrol listesinin en üstünde "sayaçlar `?ref=test` ile doğrulanmadan link paylaşılmaz" ön koşulu; örnek kartlar canlı adresle yeniden çizildi. Hiçbir şey henüz paylaşılmadı.

## Açık işler
### YENİ SİTE (2026-12-11 gece): Think Alike, ayrı klasör `C:\GitHub\thinkalike`
- Kullanıcı uyumadan önce istedi: X'teki "i made a website" akımı için en az 2 yeni site. Birincisi Think Alike: yabancıyla eşleş, 10 "bu mu şu mu" sorusu, gizli cevap, sonunda "8/10 aynı düşündük" kartı. Sohbet yok.
- Durum: yerelde iki sekmeyle uçtan uca denendi, 15 test geçiyor. Yalnız yerel git (uzak depo yok), yayın yok. Ayrıntı ve yayın adımları o klasördeki `DEVIR.md`. Yayın, GitHub deposu ve alan adı kullanıcı onayı bekliyor.
- Not: o klasör bu repoda değil; diğer hesap/bilgisayar ancak klasör bir uzak depoya push edilince görebilir.
- İKİNCİ SİTE: Same Second, ayrı klasör `C:\GitHub\samesecond` (yalnız yerel git, uzak depo yok, yayın yok). Yabancıyla 5 tur: saat 1 sn sonra kararır, ikisi içinden sayıp aynı anda dokunmaya çalışır; sonunda "sync /100" kartı. Yerelde iki sekmeyle denendi, 17 test geçiyor. Ayrıntı ve yayın adımları o klasördeki `DEVIR.md`.

### BİTTİ (2026-12-11): sayaçlar canlıda açık
- D1 sayaçları yayında: uzak göç `0002_events.sql` uygulandı, yayın sürümü `bb9e8c09`. Canlıya `?ref=test` ile girildi, `npm run stats -- --days 1` tabloda `test | 1 ziyaret` (TR) gösterdi. Link paylaşımının önündeki ön koşul kalktı. (Bu `test` satırı sayılarda kalır, analizde yok say.)
- Sayıları okuma: `npm run stats -- --days N` (ya da `bash scripts/stats.sh N`).
- Analytics Engine: 2026-12-11 yeniden denendi, panel düğmesi yine tıklanmıyor. Artık şart değil; bağlantı `wrangler.jsonc`'de yorumda. İleride açılırsa yorumu geri aç (`bash scripts/stats.sh --ae`).
- Cloudflare Web Analytics: kurulmayacak (kullanıcı kararı); gizlilik sayfasındaki cümle çıkarıldı (`407939e`, yayında).

### YAYINDA (2026-12-11): yapay zeka rakip (Workers AI)
- Yayın sürümü `57f89745`, `env.AI` bağlı, canlıda şu an "after 10 seconds" (10 sn). **`main`'de 20 sn'ye geri alındı (kullanıcı isteği), yayın bekliyor.** `marketing/posts.md` içindeki "after 10 seconds" metinleri Pazarlama sohbetinde düzeltilecek. Kullanıcının telefondan tek başına girip AI ile tam tur denemesi bekleniyor; sonra `npm run stats -- --days 1` içinde `ai_match` görünmeli.
- Kullanıcı istedi (2026-12-11): sırada 20 sn kimse yoksa etiketli bir AI rakip (bir ara 10 sn yapıldı, sonra 20'ye geri alındı). Yerelde tek sekmeden uçtan uca denendi (eşleşme, açılış, cevaplar, oy, sonuç, kayıt, sayaç).
- Kurallar: gerçek insan her zaman önce (uyumlu iki kişi bekliyorsa bota gidilmez); kuyrukta "20 sn sonra AI" notu, eşleşmede "No one is online right now — debate an AI while you wait.", tartışma, oy ve sonuç ekranında "vs AI opponent"; bot raporlanamaz (Report düğmesi yok, sunucu yok sayar), oy vermez (kişinin oyu sonucu belirler). Bot mesajları insanlarla aynı filtreden geçer.
- Ayarlar tek yerde, `src/bot.ts`: model `AI_MODEL` (`@cf/meta/llama-3.2-3b-instruct`), `AI_WAIT_MS` 20 sn, `AI_DAILY_CAP` 300/gün, `AI_MAX_REPLIES` 8 mesaj/tartışma. Tahmin: tartışma başına ~25-35 nöron, 300 tartışma ≈ ücretsiz 10.000 nöron/gün sınırının altında (kesin değil, panelden izle).
- AI yoksa ya da hata verirse kişi kuyrukta beklemeye devam eder ve AI eşleşmesi 5 dk durur; site bozulmaz.
- Kayıt: `debates.mode = 'ai'`, `country1 = 'AI'` (B taraf bot); `npm run chats` "AI opponent (B is the AI)" yazar. Sayaç: `ai_match` olayı, `npm run stats` "Yapay zekayla eşleşen" sütunu. Çevrimiçi sayısı botu saymaz. Gizlilik sayfasına tek cümle eklendi.
- `wrangler.jsonc`'ye `"ai": { "binding": "AI" }` eklendi. Yeni D1 migration **yok** (tablo değişmedi).
- Yayın (Cloudflare sohbeti, kullanıcı onayıyla): `bash scripts/deploy-prod.sh`. Sonra kontrol: tek cihazdan gir, 20 sn bekle, "AI opponent" ile tartış; `npm run stats -- --days 1` içinde `ai_match` görünmeli. Workers AI ilk kullanımda panelde açılması gerekirse yayın hata vermez, kişi sadece insan bekler.

### YAYINDA (2026-12-11): geri bildirim ve iletişim adresi
- Uzak migration `0003_feedback.sql` uygulandı, yayın sürümü `cd0a1d82`. Canlıda Feedback penceresinden `?ref=test` ile deneme notu gönderildi, `npm run feedback -- --days 1` gösterdi ("deploy check, ignore", analizde yok say).
- Kullanıcı istedi (2026-12-11). Kod `main`'de, testler/derleme geçiyor, yerelde uçtan uca denendi (alt menü penceresi, sonuç ekranı satırı, filtre, saatte 5 sınırı, vazgeç onayı, `npm run feedback`, sayaç).
- İletişim: tek adres `debateastrangercontact@gmail.com`. Ana sayfa alt menüsü: Rules · Privacy · Feedback · Contact (`mailto:`). Gizlilik sayfasında "Contact" bölümü (kayıt silme ve sorular), kurallar sayfasında "Questions or problems".
- Geri bildirim: alt menüde "Feedback" penceresi ve sonuç ekranında isteğe bağlı tek satır. En çok 500 karakter, isim/e-posta yok, sohbetle aynı link/küfür filtresi, kişi başına saatte 5 (IP hash'iyle, Lobby belleğinde). Yazı varken kapatma, Esc, geri tuşu ya da sonuç ekranından ayrılma "Discard your message?" sorar; sayfa kapatmada tarayıcı uyarısı. Gönderince "Thanks" ve alan temizlenir.
- Veri: D1 tablo `feedback` (`migrations/0003_feedback.sql`: zaman, metin, ülke, ref, kaynak footer/result, varsa tartışma id). IP yok. 30 gün sonra günlük silmeyle gider (gizlilik sayfasında yazıyor). Okuma: `npm run feedback` (`-- --days N`, varsayılan 7). Sayaç: `feedback` olayı, `npm run stats` "Geri bildirim" sütunu.
- Yayın (Cloudflare sohbeti, kullanıcı onayıyla), sırayla:
  1. Uzak göç: `npx wrangler d1 migrations apply debate-chatlog --remote` (yalnız `0003_feedback.sql`)
  2. Yayın: `bash scripts/deploy-prod.sh` (göç çalıştırmaz, 1. adım şart; göç olmadan yayınlanırsa geri bildirim kaydedilmez ama site ve sohbet silme bozulmaz)
  3. Kontrol: siteye `?ref=test` ile gir, alt menüden "Feedback" ile kısa bir not gönder, sonra `npm run feedback -- --days 1` notu, `npm run stats -- --days 1` "Geri bildirim" 1 göstermeli.

### YAYINDA (2026-12-11): kazanma serisi + AI bekleme 20 sn + kısa AI mesajları
- Yayın sürümü `b0c94625`; canlı pakette "after 20 seconds" ve "in a row", gizlilik sayfasında seri cümlesi var. Canlıda seri ve bot tartışması uçtan uca denenmedi (kullanıcı telefonda deneyecek). Bot zayıf kalırsa öneri: `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (günlük sınırı ~80'e düşür).
- Kullanıcı 19:00 için X zamanlayıcısıyla düz bir tweet kuruyor; linklerde `?ref` istemiyor (uzun görünüyor). Önerildi, karar bekliyor: kısa kanal adresleri (`/x` gibi).
- Kullanıcı istedi (2026-12-11). Kod `main`'de, testler/derleme geçiyor, yerelde iki sekmeyle (iki ayrı tarayıcı deposu) denendi: berabere seriyi değiştirmedi, kazanan 1→2 ("2 wins in a row best: 3"), kaybeden "Streak ended at 2". Paylaşım kartı ekranda açılıp görülmedi (indirme gerektiriyor); lansmandan önce telefonda bir kart paylaşıp bakılmalı.
- Seri ("N wins in a row") yalnız tarayıcıda (localStorage `das.streak`), sunucuya hiçbir şey gitmez; depolama kapalıysa sessizce sayılmaz. Günlük seri yok. Kurallar `client/src/streak.ts` başında: insana karşı kazanma +1, kaybetme 0, berabere / anlaşamama değişmez, rakip kaçtı (forfeit) değişmez, kişi kendisi çıkarsa (Leave ya da Next) 0, AI tartışmaları hiç etkilemez, rapor/iptal/bağlantı kopması değişmez.
- Görünüm: sonuç ekranında 2+ ise "3 wins in a row" (altın vurgu) ve küçük "best: 5"; seri bozulunca "Streak ended at N". Paylaşım kartında yalnız kazanılan sonuçta ve 2+ ise "N WINS IN A ROW". Ana sayfada 2+ ise küçük satır. Sıfırlama düğmesi yok. Gizlilik sayfasına "Win streak" satırı eklendi.
- AI bekleme süresi 20 sn'ye geri alındı (`AI_WAIT_MS`, kuyruk metni, testler).
- AI mesajları kısaltıldı (canlıda kişiler uzun, resmi bot mesajlarından sonra erken çıkıyordu): `botPrompt` tek kısa cümle (en çok ~15 kelime), gündelik dil, akademik kalıp yok, son mesaja doğrudan cevap, "no" gibi kısa cevaplara kısa takılma; açılış 12 kelimenin altında. `cleanReply` en çok 140 karakter (cümle sonundan keser), yarı yarıya küçük harf başlangıç / son nokta yok. `max_tokens` 50. Model aynı (`@cf/meta/llama-3.2-3b-instruct`).
- Yerelde gerçek Workers AI ile denendi: "no" → "no? give me one reason", "i dont think so" → "that's it? come on, halo movie was a hit"; mesajlar 8-15 kelime. Kusur: 3B model arada anlamsız bir ifade üretebiliyor ("lombard star trek") ve örnek cümleleri aynen tekrar edebilir. Yetmezse (model değiştirilmedi, kullanıcı karar verir): `@cf/meta/llama-3.1-8b-instruct-fast` (mesaj başına nöron tahmini 3B ile aşağı yukarı aynı, ~2-3; 300 tartışma/gün yine ücretsiz kotada) ya da çok daha iyi ama pahalı `@cf/meta/llama-3.3-70b-instruct-fp8-fast` (tahmini ~15 nöron/mesaj, ~120/tartışma: ücretsiz 10.000 nöronla günde ~80 tartışma, `AI_DAILY_CAP` düşürülmeli). Fiyatlar bellekten tahmin, Workers AI fiyat sayfasından doğrulanmalı.
- Yayın (Cloudflare sohbeti, kullanıcı onayıyla): `bash scripts/deploy-prod.sh`. Uzak migration **yok**.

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
`npm test` · `npm run build` · `npx wrangler dev` · `bash scripts/deploy-prod.sh` (onayla) · `npm run chats` · `npm run stats` (`-- --days 7`, `-- --local`) · `npm run feedback` (`-- --days 7`)
