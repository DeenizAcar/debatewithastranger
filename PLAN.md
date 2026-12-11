# Debate a Stranger — Ürün ve Teknik Plan

> Bu dosya site geliştirmesi yapan Claude Code sohbeti içindir. Repoyu açınca: "PLAN.md'yi oku, Faz 1'i (MVP) uygula" demen yeterli.
> Cloudflare hesabı, `wrangler.jsonc`, secret'lar ve yayın CLOUDFLARE.md'de (3. sohbet). Bu sohbet projeyi kurar, ilk commit'i atar ve kodu yazar; deploy etmez.
> Pazarlama işleri MARKETING.md'de. Oradaki teknik istekler (paylaşım kartı, OG etiketleri, analitik) bu planın Faz 1'ine eklendi.

## 1. Ürün özeti

Anonim, kayıtsız, tek tıkla giriş yapılan bir tartışma chat'i. İki yabancı eşleşir, ekranda 5 saniye boyunca rastgele bir konu görünür. Biri **SAVUNAN**, diğeri **ÇÜRÜTEN** rolünü alır ve yazılı olarak tartışırlar.

**Referanslar (Aralık 2026'da viral olanlar):**

- **twostranger.com:** Tek tıkla 1:1 yazılı chat. Hesap ve profil yok, mesajlar saklanmıyor. Karşı tarafın sadece ülke bayrağı görünüyor. Skip ve rapor butonları var. Rapor edilen kişi bir daha seninle eşleşmiyor. Chat içinde mini oyunlar var.
- **Benzer bir klon:** Tek Node.js + Socket.IO süreci, her şey bellekte, veritabanı yok. IP yerine tuzlanmış hash tutuluyor. Filtreler 10 saniye sonra gevşiyor.
- **somanystrangers.pages.dev:** 10 kişilik oda ya da 1:1 mod. Herkes küçük bir piksel yaratık olarak görünüyor. 1:1'de bayraklar iki taraf da 3 mesaj yazana kadar gizli. Mute, block ve report var. Cloudflare'in ücretsiz alt alan adında yayında.

**Farkımız:** Sohbet değil, oyunlaştırılmış tartışma. Rastgele konu, rastgele rol, süre ve sonunda oylama.

## 2. Temel ilkeler

- **Sıfır sürtünme:** Sayfa açılır, cinsiyet ve tercih seçilir (bunlar hatırlanır), "Tartışmaya Başla" butonuna basılır. Kayıt yok.
- **Yasal satır:** Butonun altında tek satır metin olur: "Girerek 18 yaşından büyük olduğunu ve kuralları kabul ettiğini onaylarsın." Ekstra tık gerekmez.
- **Kalıcı kayıt yok:** Mesajlar sadece sunucu belleğinden geçer, diske yazılmaz.
- **Mobil öncelikli:** Trafiğin büyük kısmı X ve Reddit'ten, çoğu telefonla gelecek.
- **Sıfır maliyetle başla:** Her şey Cloudflare'in ücretsiz planında ve ücretsiz alt alan adında çalışır.

## 3. Teknoloji (Cloudflare, ücretsiz)

| Katman | Seçim | Not |
|---|---|---|
| Sunucu | Cloudflare Workers + Durable Objects (SQLite tabanlı, Free planda mevcut) | Socket.IO yok. Native WebSocket ve **WebSocket Hibernation API** kullanılır |
| Ön yüz | Vite + vanilla TypeScript, tek sayfa | Aynı Worker'dan "static assets" olarak sunulur, tek deploy yeterli |
| Adres | `debateastranger.<hesap>.workers.dev` | Ücretsiz. Sonra özel alan adı bağlanabilir |
| Araç | Wrangler CLI, `wrangler dev` ile yerel test | `npm create cloudflare@latest` ile başlanır |
| Dil | TypeScript (strict) | |

### Free plan sınırları (tasarımı bunlara göre yap)

- Günde 100.000 istek. Gelen WebSocket mesajları 20:1 oranında sayılıyor, yani 1 milyon mesaj 50.000 istek ediyor. Sınır 00:00 UTC'de sıfırlanır.
- Sınır aşılınca o türdeki işlemler hata verir. İstemci bunu yakalamalı ve "Şu an çok yoğunuz, birazdan tekrar dene" ekranını göstermeli.
- Viral olunca aylık 5 dolarlık Workers Paid plana geçilir. Kodda değişiklik gerekmez.

**İstek tasarrufu:**

- `typing` olayını en fazla 3 saniyede bir gönder.
- Çevrimiçi sayacını push etme. İstemci 15 saniyede bir sorgulasın ya da sayaç sadece kuyruk ekranında gösterilsin.
- Hibernation kullan, böylece boşta duran bağlantılar süre ücreti yazmaz.

### Mimari

```
Tarayıcı ──WS──► Worker (router)
                    │
                    ├─► Lobby DO   (tek örnek, idFromName("lobby"))
                    │     kuyruk, eşleştirme, online sayısı, ban listesi
                    │
                    └─► Room DO    (her eşleşme için yeni, newUniqueId())
                          konu, roller, zamanlayıcılar (alarm), mesaj aktarımı, oylama
```

**Akış:**

1. İstemci `/ws/lobby` adresine WebSocket açar ve Lobby DO'ya bağlanır.
2. Eşleşme bulununca Lobby bir Room ID üretir ve iki istemciye `matched { roomId }` gönderir.
3. İstemciler lobby bağlantısını kapatır ve `/ws/room/<roomId>` adresine bağlanır.
4. Room DO, iki kişi de bağlanınca `reveal` olayını gönderir. 10 saniye içinde biri bağlanmazsa oda iptal edilir ve bağlanan kişi kuyruğa geri döner.
5. Zamanlayıcılar Durable Object **alarm** API'si ile tutulur.

Room odaları kısa ömürlüdür. Oda bitince depolamayı temizle (`deleteAll`).

### Klasör yapısı

```
/src
  worker.ts            # fetch router: /ws/lobby, /ws/room/:id, /api/online, statik dosyalar
  lobby.ts             # Lobby Durable Object
  room.ts              # Room Durable Object
  matchmaker.ts        # saf eşleştirme fonksiyonları (test edilebilir)
  moderation.ts        # filtre, rate limit, ban
  topics.ts
  protocol.ts          # ortak mesaj tipleri (istemci de import eder)
/data
  topics.json
/client
  index.html
  src/main.ts
  src/screens/         # home, queue, reveal, debate, result
  src/share-card.ts    # sonuç kartı görseli (canvas → PNG)
  src/styles.css
/test
  matchmaker.test.ts   # vitest
wrangler.jsonc
```

## 4. Kullanıcı akışı

1. **Ana ekran:** Logo ve tek cümlelik açıklama. Üç seçim var:
   - Cinsiyet: Erkek / Kadın / Belirtmek istemiyorum
   - Eşleşme: Herkesle / Sadece kendi cinsiyetimle. Cinsiyet "belirtmek istemiyorum" ise bu seçenek pasif olur.
   Site tamamen İngilizce (arayüz ve konular).

   Seçimler localStorage'da tutulur. Erişim try/catch içinde olmalı.
2. **Kuyruk:** "Finding an opponent…" ekranı, çevrimiçi kişi sayısı ve iptal butonu.
3. **Konu gösterimi (5 sn):** Ekranın ortasında büyük harflerle konu ve kullanıcının rolü görünür ("YOU: FOR" / "YOU: AGAINST"). Geri sayım 5-4-3-2-1. Bu sırada yazı alanı kilitlidir.
4. **Tartışma:**
   - Konu ve rol ekranın üstünde sabit kalır.
   - Karşı tarafın sadece ülke bayrağı görünür.
   - Süre 2 dakika (11 Aralık 2026: 3 dk → 2 dk).
   - Butonlar: **Sonraki** (skip), **Rapor**, **Ayrıl**.
5. **Bitiş:** "Kim kazandı?" oylaması (Ben / O / Berabere). Ardından sonuç gösterilir ve iki buton çıkar: **Paylaşım kartı indir/paylaş** ve **Yeni Tartışma**.

## 5. Eşleştirme algoritması (Lobby DO içinde)

```ts
type Seeker = {
  ws: WebSocket;
  gender: 'm' | 'f' | 'x';      // x = belirtmedi
  pref: 'any' | 'same';         // same yalnız gender != 'x' iken
  ipHash: string;
  country: string;              // request.cf.country
  blocked: Set<string>;
  joinedAt: number;
};

function compatible(a: Seeker, b: Seeker) {
  if (a.ipHash === b.ipHash) return false;
  if (a.blocked.has(b.ipHash) || b.blocked.has(a.ipHash)) return false;
  if (a.pref === 'same' && a.gender !== b.gender) return false;
  if (b.pref === 'same' && b.gender !== a.gender) return false;
  return true;
}
```

- **Tek Lobby:** `idFromName("lobby")`. Yeni gelen kişi, kuyruktaki en eski uyumlu kişiyle eşleşir.
- **Gevşeme:** `pref: same` olan bir kullanıcı 15 saniye içinde eşleşmezse istemcide "herkesle eşleşmek ister misin?" teklifi çıkar. Tercihi kullanıcının onayı olmadan değiştirme.
- **Son rakip:** Kullanıcının son rakibi 60 saniye boyunca `blocked` listesinde kalır. Bu listeyi Room bitince istemci kendisi gönderir.
- **Bellek:** Kuyruk bellekte tutulur. Hibernation sonrası bellek sıfırlanırsa WebSocket'lere `serializeAttachment` ile eklenmiş Seeker verisinden yeniden kurulur.

## 6. Tartışma odası (Room DO)

- Oda oluşunca konu rastgele seçilir. Son 50 konu tekrar etmez; bu bilgi Lobby'de tutulur ve odaya parametre olarak geçilir.
- Roller rastgele dağıtılır.
- `reveal { topic, role, endsAt }` gönderilir. 5 saniye sonra alarm tetiklenir ve `debate_start { endsAt }` gönderilir. 120 saniye sonra ikinci alarm tetiklenir ve `debate_end` gönderilir.
- Reveal sırasında gelen mesajlar reddedilir.
- Bağlantı kopunca diğer tarafa `opponent_left` gider.
- Oylama: iki oy gelince ya da 15 saniye dolunca `result` gönderilir. Sonuç kuralları:
  - İki taraf aynı kişiyi seçerse o kişi kazanır.
  - İkisi de kendini seçerse "anlaşamadınız 😄" mesajı çıkar.
  - Biri berabere derse berabere sayılır.

### Konu havuzu

Başlangıçta en az 250 İngilizce konu olmalı. Global ve Türk kitleye hitap etsin, ABD'ye özel kültürel referanslardan kaçın. Kategoriler eğlenceli, teknoloji, günlük hayat, oyun-film-dizi ve felsefe-lite. **Siyaset, din ve kimlik konularına girilmez.**

```json
[
  { "id": "pineapple-pizza", "text": "Pineapple belongs on pizza.", "cat": "fun" },
  { "id": "remote-work", "text": "Remote work is more productive than the office.", "cat": "life" }
]
```

## 7. WebSocket protokolü (JSON, `protocol.ts`)

Her mesaj `{ t: string, ...veri }` biçimindedir.

| Yön | t | Veri |
|---|---|---|
| İ→S (lobby) | `join` | `{ gender, pref, blocked: string[] }` |
| S→İ (lobby) | `queue` | `{ online }` |
| S→İ (lobby) | `matched` | `{ roomId, token }` (token: odaya katılım için imzalı, tek kullanımlık) |
| S→İ (room) | `reveal` | `{ topic, role: 'pro' \| 'con', endsAt, opponentCountry }` |
| S→İ (room) | `start` | `{ endsAt }` |
| İ→S (room) | `msg` | `{ text }` (en fazla 500 karakter) |
| S→İ (room) | `msg` | `{ from: 'me' \| 'them', text, ts }` |
| İ→S (room) | `typing` | — (en fazla 3 sn'de bir) |
| İ→S (room) | `skip` / `leave` | — |
| İ→S (room) | `report` | `{ reason }` |
| S→İ (room) | `end` | `{ reason: 'time' \| 'left' \| 'skip' }` |
| İ→S (room) | `vote` | `{ winner: 'me' \| 'them' \| 'draw' }` |
| S→İ (room) | `result` | `{ outcome: 'win' \| 'lose' \| 'draw' \| 'disagree', topic, role }` |
| S→İ (her ikisi) | `banned` | `{ until }` |
| S→İ (her ikisi) | `busy` | — (kota doldu, sonra dene) |

## 8. Moderasyon (MVP'de zorunlu)

- **Kimlik:** `ipHash = sha256(CF-Connecting-IP + günlük salt)`. Salt, bir Worker secret'ı ile tarihin birleşiminden üretilir. Ham IP hiçbir yerde saklanmaz.
- **Ülke:** `request.cf.country` kullanılır. Doğrulama yapılmaz, VPN kullanılıyorsa VPN'in ülkesi görünür.
- **Rapor:** Raporlanan kişi raporlayanın block listesine girer. Room DO, raporu Lobby'ye iletir. Aynı ipHash 1 saat içinde 3 farklı kişiden rapor alırsa 24 saat ban yer. Ban listesi Lobby DO'nun SQLite deposunda tutulur ve süresi dolanlar temizlenir.
- **Rate limit (DO içinde, bellekte):** Saniyede en fazla 2 mesaj, dakikada en fazla 20 mesaj, dakikada en fazla 10 `join`.
- **Mesaj filtresi:** Link, e-posta, telefon numarası ve @kullanıcıadı engellenir. İngilizce ve Türkçe küfürler maskelenir (Türk kullanıcı çok gelecek) (`***`).
- **Faz 2:** TÜBİTAK hakaret tespiti modeli buraya entegre edilebilir.

## 9. Fazlar

### Faz 1 — MVP
- [x] `npm create cloudflare@latest` ile proje kurulumu, Worker + statik dosyalar + iki DO sınıfı (SQLite tabanlı)
- [x] Lobby: kuyruk, eşleştirme, cinsiyet filtresi, online sayısı (10'un altındaysa istemcide gösterilmez; sahte/şişirilmiş sayı yok)
- [x] Kuyruk ekranında "Challenge a friend" butonu (kimse yokken de arkadaş çağrılabilsin)
- [x] Room: konu ve rol, 5 sn reveal, 3 dk tartışma, skip/ayrıl, oylama
- [x] Moderasyon: rapor, block, ban, rate limit, link ve küfür filtresi
- [x] İstemci: 5 ekran, mobil uyumlu, koyu tema, otomatik yeniden bağlanma, `busy` ekranı
- [x] **Paylaşım kartı:** Sonuç ekranında canvas ile 1080x1350 PNG üretilir. İçinde konu, rol, sonuç ve site adresi yazar. `navigator.share` destekleniyorsa doğrudan paylaşılır, desteklenmiyorsa indirilir.
- [x] **OG/Twitter meta etiketleri** ve 1200x630 önizleme görseli (link paylaşılınca güzel görünsün)
- [x] **Analitik:** Cloudflare Web Analytics (ücretsiz, çerezsiz). Ek olarak sayfa açılışı, kuyruğa girme, eşleşme, tartışmayı bitirme ve kart paylaşımı olayları Workers Analytics Engine ile sayılır. _(Analytics Engine binding `EVENTS` hazır. Web Analytics için `.env` → `VITE_CF_BEACON_TOKEN` doldurulmalı.)_
- [x] **Arkadaşını davet et:** "Challenge a friend" butonu özel oda linki üretir (`/r/<roomId>`). Linke tıklayan kişi doğrudan o odaya düşer. Viral döngü bunun üzerine kurulu.
- [x] `?ref=` parametresi okunsun (hangi kanaldan gelindiği) ve olaylara eklensin
- [x] Konu havuzu: 250 İngilizce konu
- [x] Kısa kurallar ve gizlilik sayfası
- [x] Testler: `matchmaker` için vitest. Ayrıca 200 sahte istemciyle yük testi script'i (`scripts/bots.ts`, sadece yerel/test için; canlıda bot kullanıcı **yok**).
- [x] Yayın CLOUDFLARE.md sohbetinde yapılır. Bu sohbet `npm run build` ve `wrangler dev` ile yerelde çalışır hale getirir.

**Pazarlama sohbetinden istekler (11 Aralık 2026):**
- [x] **İlk commit'ten önce:** repo kökündeki `.env` `.gitignore`'da değil ve GitHub reposu şu an public. `.env` ignore listesine eklensin.
- [x] Cloudflare Web Analytics `?ref=` sorgu parametresini kaydetmiyor. Zaman sıkışsa da en azından "sayfa açılışı" ve "eşleşme" olayları `ref` ile birlikte kalsın.
- [x] Rapor ve ban sayısı da olay olarak sayılsın (lansmanda moderasyonu izlemek için).
- [x] OG görseli hazır: `marketing/og-image.png` (1200x630), statik dosyalara kopyalanıp meta etiketlerinde kullanılsın.
- [x] Paylaşım kartı tasarım referansı: `marketing/share-card-examples/` (renkler ve yerleşim `marketing/tools/render.mjs` içinde).

**Cloudflare sohbetinden istekler (11 Aralık 2026):**
- [x] `src/env.ts` içindeki `secret()`, `HASH_SECRET` yoksa herkese açık `dev-only-value` değerine düşüyor; secret'sız bir canlı yayında oda token'ları sahte üretilebilir. Varsayılan yalnız `DEV_MODE === '1'` iken kullanılsın, aksi halde hata verilsin. (`scripts/deploy-prod.sh` secret'ı ilk yayınla yüklüyor; bu ikinci güvence.) _Yapıldı: `DEV_MODE` dışında secret yoksa, `dev-only-value` ise ya da 16 karakterden kısaysa hata atılır, istemci 503/busy görür, logda sebep yazar. Aynı ilkeyle `cf-connecting-ip` başlığı yoksa ortak `0.0.0.0` kimliğine düşmek de yalnız `DEV_MODE`'da serbest._
- [x] Canlı adres `https://debate.debateastranger.workers.dev` oldu (`astranger` alınmıştı): `vite.config.ts` ve `.env.example` içindeki varsayılan `VITE_SITE_URL` bununla güncellensin. _Yapıldı._
- [x] `vite.config.ts` içindeki `process.env.VITE_… ??=` satırları `.env` dosyasını eziyor (ortam değişkeni `.env`'den önce gelir): adres ve Web Analytics token'ı yerel `npm run build` ile hiç uygulanmıyor. `loadEnv` ile okunup yalnız `.env`'de de yoksa varsayılan atansın. (Yayın script'i şimdilik `.env`'yi kendisi dışa aktarıyor.) _Yapıldı: `loadEnv` repo kökünden okunuyor; sıra ortam değişkeni > `.env` > varsayılan, üçü de denendi. Yayın script'indeki dışa aktarma artık gerekmiyor ama zararı yok._
- Not: Analytics Engine hesapta açılamadığı için `EVENTS` bağlantısı `wrangler.jsonc` içinde geçici olarak kapalı; olaylar şimdilik toplanmıyor (kodda değişiklik gerekmiyor).
- Web Analytics için kod değişikliği gerekmiyor: token `.env` → `VITE_CF_BEACON_TOKEN` yeterli.

#### Faz 1 notları (site sohbeti)
- Yazışma kaydı (`chat-log` dalı, 11 Aralık 2026): her tartışma D1 `debate-chatlog`a yazılır (başlangıç/bitiş UTC, konu, AGREE/DISAGREE, ülke kodları, mesajlar, bitiş nedeni, sonuç, rapor işareti; IP/IP hash/cinsiyet yok). 30 gün (`CHATLOG_RETENTION_DAYS`) sonra günlük cron siler. Okuma yalnız yerelden: `npm run chats` → `chatlogs/` (git dışı), Europe/Istanbul saatiyle. Raporlama davranışı aynı. Gizlilik, kurallar, ana ekran ve README buna göre güncellendi.
- Geri bildirim 2 (11 Aralık 2026): taraflar FOR/AGAINST yerine AGREE/DISAGREE ("Your side: AGREE", kartta "My side: AGREE"). Süre 2 dakika (`DEBATE_SECONDS=120`). Tüm ekranlar pencereyi doldurur: üst başlık (ve tartışmada yazı çubuğu) tam genişlik, içerik ortada okunaklı sütunda; kurallar/gizlilik sayfaları da aynı.
- Arkadaş geri bildirimi (11 Aralık 2026): mesaj kutusu 168px'e kadar kendiliğinden büyür, kaydırma çubuğu görünmez; diğer kaydırma çubukları ince ve temaya uygun. Ülke kodu yerine bayrak + ülke adı (reveal, tartışma, sonuç, paylaşım kartı). Bayraklar Twemoji SVG'leri (CC-BY 4.0), `client/public/flags/` içinde kendi sitemizden sunulur; yeniden üretmek için `scripts/build-flags.mjs`. Bilinmeyen ülkede beyaz bayrak + "Somewhere", kartta bayraksız "a stranger". Emoji yasağının tek istisnası bayraklar.
- OG etiketleri `.env` içindeki `VITE_SITE_URL`'den üretilir (canlı: `https://debate.debateastranger.workers.dev`; `.env` yoksa varsayılan da bu).
- Çevrimiçi sayısı tahmindir: kuyruktakiler + son ~3,5 dakikadaki eşleşme × 2. Erken biten odalar da sayılır; 10'un altında hiç gösterilmez.
- Yerel testte aynı makinedeki sekmeler aynı IP'yi paylaştığı için `.dev.vars` içinde `DEV_MODE=1` ve URL'de `?devip=...` kullanılır. Canlıda `DEV_MODE` tanımlanmaz.
- Pazarlama istekleri: `.env` git dışında (`.env.example` commit'li, değer yoksa `vite.config.ts` varsayılan kullanır). `page_view`, `queue_join`, `match`, `debate_finish`, `card_share`, `invite_create`, `invite_join`, `report`, `ban` olayları Analytics Engine'e `[olay, ref, ülke]` olarak yazılır. `client/public/og.png` = `marketing/og-image.png` kopyası. Paylaşım kartı ve site renkleri `marketing/tools/render.mjs` paletine göre.
- Bir tartışmadan "Leave" ile çıkan hükmen kaybeder; kalan kişi "won by forfeit" sonucu ve paylaşım kartı alır. "Report" tartışmayı bitirir ve raporlayanı yeni rakibe geçirir.

### Faz 2 — Oyunlaştırma
- Turlu tartışma (açılış / cevap / kapanış); her turda sadece sırası gelen yazabilir
- Kazanma serisi (localStorage'da tutulur)
- "Konuyu değiştir" oyu: iki taraf da isterse konu değişir
- Günün konusu: herkes aynı konuyu tartışır, X ve Reddit paylaşımları için iyi bir kanca olur
- **Oda modu** (somanystrangers'tan esinli): 10 kişi, 5'e 5 takım tartışması

### Faz 3 — Ölçek ve gelir
- Workers Paid plan (aylık 5 dolar), özel alan adı
- Lobby'yi bölgelere ayırma (yük artarsa)
- Premium özellikler: konu kategorisi seçme, reklamsız kullanım; "kahve ısmarla" bağış linki

## 10. Ayarlar (`wrangler.jsonc` vars / secrets)

```
DEBATE_SECONDS=120
REVEAL_SECONDS=5
REPORT_BAN_THRESHOLD=3
HASH_SECRET=<wrangler secret put HASH_SECRET>
```

## 11. Öncelik ve açık sorular

**HIZ HER ŞEYDEN ÖNEMLİ:** TwoStranger dalgası şu an sürüyor. Faz 1'i 48 saat içinde yayına almak hedef. Bir madde gecikiyorsa sırayla kes: önce analitik olayları, sonra rate limit inceliği, en son oylama. Paylaşım kartı ve OG etiketleri **kesilmez**, pazarlamanın temeli onlar.

1. **Tartışma süresi:** (varsayılan: 2 dakika)
2. **Alan adı:** (varsayılan: şimdilik workers.dev, viral olursa debateastranger.com)
