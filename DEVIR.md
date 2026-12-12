# Devir notu

Son güncelleme: 2026-12-12 sabah. Güncel kod: `main`.

## OTONOM ÇALIŞMA (2026-12-12, kullanıcı evde değil, girdi gerektirmeden sürsün)
Yönetim sohbeti saatte bir kendini uyandırır: canlı site, `npm run stats`, `npm run feedback`, alt sohbetler; sonra sıradaki işi verir ve bu dosyayı günceller.

**Kullanıcının onayları**
- Debate: hata düzeltme, konular, açıklamalar ve aşağıdaki yeni özellik testler geçince sormadan yayınlanır. Canlı bozulursa önceki sürüme dönülür (`npx wrangler rollback`).
- Think Alike (`C:\GitHub\thinkalike`): yayınlanır, aynı Cloudflare hesabı, `workers.dev`, GitHub'da GİZLİ depo.
- YOK: para/ücretli plan/alan adı, tweet ya da başka paylaşım (yalnız metin hazırlanır), AI modeli değişikliği, veri silme. Gizlilik metni yalnız yeni özelliği dürüstçe anlatmak için güncellenir.
- İki site aynı ücretsiz limiti paylaşır (günde 100k istek): tüketimi izle, yaklaşırsa kullanıcıya yaz.

**Sıra**
1. Debate "Past debates" (kullanıcı isteği): geçmiş tartışmalar listesi, karşıdakinin çevrimiçi olup olmadığı, "Chat" ve "Rematch" düğmeleri. Yönetim kararları: geçmiş yalnız tarayıcıda (30 gün, silme onaylı); sohbet/rövanş ancak karşı taraf kabul ederse; engelle/kaldır; aynı filtre ve rapor; AI rakipte düğme yok; kimlik bilgisi gösterilmez.
2. Geri bildirim: daha eğlenceli/tartışmalı konular, ilk ekranda daha açık anlatım.
3. Think Alike yayını.
4. Think Alike paylaşım metinleri (`marketing/`, paylaşılmaz).
Same Second beklemede.

**Gelişmeler**
- 2026-12-12: yeni site Two Tongues (`C:\GitHub\twotongues`): 1e1 dil pratiği sohbeti, ülke filtreli; 18:30de YAYINDA (`2dd162b`). Canlıda iki ağdan deneme yapılmadı. Same Second yayında; 10 deneme dokunuşunun silinmesi kullanıcı onayı bekliyor.
- 2026-12-12 18:15: kullanıcı Same Second yayınını istedi; yayın ve paylaşım metni görevleri verildi. Room for Four zaten yayında. Same Second YAYINDA (18:18): https://samesecond.debateastranger.workers.dev (depo DeenizAcar/samesecond).
- Room for Four (kullanıcı istedi): `C:\GitHub\roomforfour`, 4 kişilik yalnız sohbet; kadın/erkek/karışık oda, 1 kişiyle açılır, cinsiyet seçilir, ülke+cinsiyet görünür. Geliştirme sohbeti yapıyor; kullanıcı "yayınla" dedi, yayın sohbetine verildi. YAYINDA (2026-12-12): https://roomforfour.debateastranger.workers.dev (`b70b22d`, sürüm f500af00); ayrıntı o deponun DEVIR.md dosyasında.
- 2026-12-12 öğleden sonra: TwoStrangers klon akımı araştırıldı. Öneri kullanıcıya sunuldu, cevap bekliyor: ayrı, yalnız sohbet sitesi; oda 2 kişiyle açılıp 4e dolar; cinsiyet ve ülke katı değil tercih. Onaysız yapılmaz.
- Think Alike aşama 1 (otomatik sohbet + skor bandı, `b4c8f48`) ve aşama 2 (Past matches, `1d59b8c`) yayında. Sorular sırasında kopma hâlâ oyunu bitiriyor. Kullanıcı adı paylaşımı kararı kullanıcıda.
- 2026-12-12: Think Alike hedefi "benzer birini bul ve tanış". Yayın sohbetinde: oyun sonunda otomatik sohbet + üstte skor bandı (aşama 1), Past matches (aşama 2). Açık soru: iki taraf onaylarsa kullanıcı adı paylaşımı.
- 2026-12-12: kullanıcı Think Alike paylaşımlarını yaptı; canlı kişi sayısı istendi, yayın sohbetine verildi. Saatlik kontrolde Think Alike sayaçlarına da bak (`thinkalike` klasöründe `npm run stats`).
- 2026-12-12 09:31 kontrolü: iki site 200; davet düzeltmesi sayaçta doğrulandı (Davetten katılan 2); yeni geri bildirim yok.
- Think Alike YAYINDA: https://thinkalike.debateastranger.workers.dev (gizli depo `DeenizAcar/thinkalike`, sürüm `c4e9d366`). Canlıda gerçek iki kişi eşleşmesi denenmedi (iki ayrı ağ gerekir). Eksik: og:image, iletişim adresi/geri bildirim kutusu.
- Think Alike og:image + iletişim adresi yayında (`8961fcd6`); paylaşım metinleri hazır: `marketing/thinkalike.md` (`1438f39`), paylaşılmadı. Paylaşmadan önce: iki ayrı ağdan canlı tur ve `?ref=test` sayaç kontrolü.
- Past debates YAYINDA (`ea99a6dd`). Sıradaki: 2. iş (konular + ilk ekran).
- 2. iş YAYINDA (`121c0ab8`): konular yenilendi + ilk ekranda "How it works" (aşağıda).

## Durum
- Canlı: https://debate.debateastranger.workers.dev (Cloudflare Workers + Durable Objects + D1).
- Yayında: kağıt teması, AGREE/DISAGREE, 2 dk tartışma, tam ekran yerleşim, ülke bayrakları, tüm tartışmaların 30 gün kaydı (D1 `debate-chatlog`).
- Raporlama: 1 saatte 3 farklı rapor = 24 saat ban; kullanıcıya bildirim gitmez (kullanıcı böyle kalsın dedi).
- Konuşmaları okuma: `npm run chats` (`-- --days 7`), çıktı `chatlogs/`. Canlı veritabanındaki hata `a438888` ile düzeltildi.
- Pazarlama dosyaları gözden geçirildi (`marketing/`, 2026-12-11): her link canlı adreste ve kanala özel `?ref=` etiketinde (tablo `posts.md` başında: xbio, x, xtr, xreply, xday2, reddit-sp/-iib/-webdev, hn, discord, seed, press, ph, xfriend, xfriendtr); X lansman metinleri iki hesaba göre yazıldı (`posts.md`: "X: kendi hesap", "X: arkadaş hesabı"; arkadaş 17:10-17:20 Türkçe paylaşır, `?ref=xfriendtr`; popüler tweet'lere yanıt şablonları `xreply`/`xreplytr`, saatte en fazla 3-4, çoğu linksiz); kontrol listesinin en üstünde "sayaçlar `?ref=test` ile doğrulanmadan link paylaşılmaz" ön koşulu; örnek kartlar canlı adresle yeniden çizildi. Hiçbir şey henüz paylaşılmadı.

## ŞU AN (2026-12-12 sabah, hesap geçişi)
- **Site yayıldı:** 2 günde ~1.345 ziyaret, 1.007 tartışma, 50+ ülke (TR 617, US 219, GB 78). Zirve TR saatiyle 03:00 (ABD akşamı). Ziyaretlerin çoğu kullanıcının tweet'lerinden gelmiyor (tweet'ler toplam ~1.060 görüntülenme): başkası bir yerde paylaşmış, kaynak bilinmiyor (hepsi `direct`). Kullanıcıya X'te `url:debateastranger` ile "En son" araması önerildi.
- Zayıf noktalar: eşleşenlerin ~%20'si tartışmayı bitiriyor, 8 kart paylaşımı, geri bildirimler soğuk ("Questions are bad", "sarmadı", "anlamadım", "disconnects randomly"). Sonraki öneriler (karar kullanıcıda): konuları güçlendirmek (daha komik/tartışmalı, belki Türkçe), paylaşımı çekici yapmak, geri dönen ziyaretçiyi anonim saymak (localStorage işareti).
- X yanıtları (alıntı tweet altında): "bu ne sitesi" ve "Bu açılmadı bende". İkincisi Geliştirme'ye iletildi: X uygulama içi tarayıcısında açılış, bağlanamayınca boş ekran yerine mesaj, Türkiye'de `workers.dev` erişim sorunu ihtimali (gerekirse özel alan adı, kullanıcı kararı).
- **YAYINDA (2026-12-12 sabah, sürüm `786fe4dd`):** davet + kopma + AI sınırı (1.000/gün) + canlı sayı + eski/uygulama içi tarayıcı düzeltmesi (`1d20452`, `342f3fc`). 69 test geçti. Canlıda üst bantta "4 people online now" görüldü. Davet linki, kopma/yeniden bağlanma ve X uygulama içi tarayıcısı gerçek telefonda DENENMEDİ: kullanıcı denemeli; birkaç saat sonra `npm run stats` içinde "Davetten katılan" 0 dan büyük olmalı, `npm run chats` içinde `drop` bitişleri görünmeli.
- **Yeni siteler (Think Alike, Same Second) yayın bekliyor:** kullanıcıya iki soru soruldu, cevap yok: (1) adres `*.debateastranger.workers.dev` mi yoksa üç site için tek alan adı mı, (2) hemen mi yoksa Debate düzeltmelerinden sonra tek tek, her birine ayrı tweet ile mi (öneri: ikincisi).
- AI modeli `llama-3.2-3b-instruct` için Cloudflare'de kullanımdan kaldırma tarihi görünüyor; değişiklik kararı kullanıcıda (aday `llama-3.1-8b-instruct-fast`).
- Bu hesaptaki alt sohbetler (diğer hesapta görünmez): Geliştirme `local_6f4e5e04…`, Cloudflare `local_ed964e11…`, Pazarlama `local_b67d12e1…`, Same Second `local_987cfa8c…`.

## Açık işler
### YAYINDA (2026-12-12, `121c0ab8`, commit `8866b8b`): yeni konular + "How it works"
- Canlıda ana sayfada "How it works" görünüyor; davet tartışması ve Past debates sohbet turu yeniden geçti. Geri alma: `npx wrangler rollback ea99a6dd-af4d-4639-8a42-fe96e4587233`.
- Geri bildirim: "Questions are bad", "sarmadı", "Anlamadım ki". Konular `scripts/topics-src.txt` içinde yeniden yazıldı (`npm run topics` → `data/topics.json`, 285 → 267). Sıkıcı ve cevabı belli olanlar çıktı (ör. "Walking is the best exercise", "Cheese makes everything better"). Siyasete yaklaşanlar çıktı (hayvanat bahçesi, bedava toplu taşıma, bahşiş, okul üniforması, veri ücreti, hayvan hakları). Yerine gündelik ve kışkırtıcı olanlar geldi ("Replying "k" is the rudest text possible.", "One horse-sized duck…", "Reclining your seat on a plane is fine.", "Couples should share their phone passwords.").
- Yeni test: konu metinlerinde siyaset/din/kimlik kelimesi yok (`test/matchmaker.test.ts`). En az konu sayısı 250'den 150'ye indi (son 50 konu tekrar edilmiyor).
- Ana sayfada başlığın altında "How it works": 3 adım (rastgele ifade ve taraf, gerçek görüşün olmak zorunda değil; 2 dk yazışma; ikiniz de oy verirsiniz) ve bir örnek.
- Denendi: 80 test, tip kontrolü, build; yerelde mobil görünüm ve iki sekme eşleşmesinde yeni konu geldi.

### YAYINDA (2026-12-12, `ea99a6dd`, commit `1d28409`): Past debates (geçmiş tartışmalar, sohbet, rövanş)
- Canlıda denendi: sayfalar 200, davetle tartışma, anahtar, "Online now", sohbet isteği, kabul, sohbet mesajı (hepsi `?ref=test`, "Deploy check" mesajlı). Tarayıcıda "Past debates (1)" kaydı aynı commit ile yerelde doğrulandı. İki ayrı cihazla arayüzden deneme yapılmadı.
- Ana sayfada "Past debates (N)" düğmesi. Liste yalnız tarayıcıda (`das.history`, 30 gün, en çok 30 tartışma, tartışma başına 120 mesaj): konu, taraf, sonuç, ülke, saat, mesajlar. Tek silme ve hepsini silme onaylı.
- Her insan-insan tartışmasında oda yeni `Contacts` Durable Object'inden (tek örnek, `src/contacts.ts`) iki rastgele anahtar alır, her oyuncuya kendi anahtarı (`contact` mesajı). Sunucuda yalnız iki anahtar + konu tutulur (IP/hash yok), 30 gün sonra silinir.
- Geçmişi olan tarayıcı sayfa açıkken tek WebSocket açar (`/ws/contacts`) ve anahtarlarını bildirir; "Online now" = karşı tarafın sayfası şu an açık. Liste açıkken 30 sn'de bir durum sorusu aynı soket üzerinden (HTTP isteği değil).
- Chat (10 dk, taraf/oy yok, konu eski tartışmanınki) ve Rematch (yeni rastgele konu, normal 2 dk tartışma) istek gönderir; karşı taraf Accept demeden başlamaz. Not now / "Don't let them contact me" (karşıya söylenmez, ona "Offline" görünür). Sınırlar (`src/contactrules.ts`): bekleyen tek istek, istek 60 sn'de düşer, "hayır" sonrası 10 dk, bağlantı başına günde 3, kişi başına saatte 10; banlı kişi istek gönderemez. Gelen istek yalnız sakin ekranlarda (ana sayfa, sonuç, bilgi, Past debates) açılır.
- Sohbette aynı filtre, hız sınırı, Report (rapor ayrıca o kişiyi engeller) ve 30 gün kayıt (D1 mode `chat`, rövanş `rematch`; `npm run chats` bunları etiketler). Yazışma varken çıkışta onay. Sohbet seriyi etkilemez.
- AI tartışmaları listede "AI" etiketli, düğmesiz. Gizlilik ve kurallar sayfaları güncellendi.
- Denendi: 79 test, tip kontrolü, build; yerelde iki ayrı köken (localhost / 127.0.0.1, 8789) ile uçtan uca: eşleşme, kayıt, çevrimiçi, istek, red, 10 dk bekleme, kabul, sohbet, filtre, çıkış onayı, rövanş, engelleme, hepsini sil onayı, mobil görünüm. Bekleme testi için süre geçici kısaltıldı, geri alındı.
- Tahmini ek tüketim: geçmişi olan her sayfa açılışında 1 Worker isteği (WebSocket) ve her insan tartışması başında 1 DO alt isteği; durum/istek mesajları açık soket üzerinden (DO'da 20 mesaj = 1 istek). Bugünkü trafikle günde ~1.000-2.000 istek, 100k sınırın ~%2'si.
- **Yayın adımları (Cloudflare sohbeti):** D1 göçü YOK. `wrangler.jsonc` içinde yeni DO sınıfı göçü `v2` (`Contacts`) var; normal yayın (`bash scripts/deploy-prod.sh`) bunu otomatik uygular. Geri alma: `npx wrangler rollback` (v2 göçü geri alınmaz ama zararsız; eski sürüm `Contacts`'ı kullanmaz).
- Canlıda denenmedi: iki ayrı cihazla bir tartışma, sonra iki tarafta Past debates'te "Online now" ve bir sohbet isteği.

### YAYINDA (2026-12-12, `786fe4dd`): davet + kopma + AI sınırı + canlı sayı + uygulama içi tarayıcı
Yönetim sohbetinin 4 maddelik acil isteği (kullanıcı onaylı). Uzak migration GEREKMİYOR (yeni değerler mevcut TEXT sütunlarına yazılıyor: end_reason `drop`, olay `ai_call`).
1. **Arkadaş daveti (135 oluşturma, 0 katılım):** sayaç değil, gerçek hata. Canlıda 3 günde yalnız 1 davet tartışması başlamış. Kök neden: davet eden linki göndermek için sayfadan çıkınca (WhatsApp, Share) telefon WebSocket'i kapatıyor, oda bunu "çıktı" sayıp siliniyordu; arkadaş linki açınca "This challenge has expired". Düzeltme: davet eden kopunca oda link süresi (10 dk) boyunca kalır; arkadaş gelirse davet edenin dönmesi için 60 sn bekler (arkadaşa "Your friend stepped away…"), dönünce tartışma başlar.
2. **Tartışma ortasında kopma:** kopma ile gerçek çıkış kayıtta ayrılmıyordu (ikisi de `left`). Tahmin (son 3 gün, insan-insan): 251 `left` bitişin 61'inde çıkan kişi son 15 sn'de yazıyordu (büyük olasılıkla kopma), 155'inde hiç yazmamıştı. Yani `left` bitişlerin ~%25'i, tüm insan tartışmalarının ~%12'si kopma olabilir. Düzeltme (`src/presence.ts`): her oyuncuya dönüş anahtarı; bağlantı koparsa oda 20 sn bekler (karşı tarafa "connection dropped, waiting…" / "They're back"), istemci sessizce yeniden bağlanır ve kaçırdığı mesajları alır; 20 sn'de dönmezse bitiş nedeni yeni `drop` (sonuçta "Your opponent's connection dropped"). Ayrıca: oda kapanma el sıkışmasını tamamlamıyordu (tarayıcı kopuşu geç fark ediyordu); sessizce ölen bağlantı için ping'e 10 sn pong bekçisi eklendi, sekme öne gelince de kontrol eder. Gerçek Leave/Next değişmedi (hemen biter, `left`/`skip`). Bundan sonra `drop` ve `left` kayıtta ayrı görünecek.
3. **AI sınırı:** 300 → 1.000/gün. Ölçüm: AI tartışması başına ortalama 1,65 bot mesajı (canlıda 797/483), çağrı başına ~2,5 nöron (fiyat: 4.625 / 30.475 nöron, milyon giriş / çıkış token başına) → tartışma başına ~4,3 nöron; 1.000 tartışma ≈ 4.300 / 10.000 nöron. Yeni sayaç `ai_call` (`npm run stats` içinde "AI çağrısı" sütunu) gerçek tüketimi gösterecek. Sınır dolunca kuyrukta "AI opponents are resting for today. Waiting for a real person…". **Dikkat:** Cloudflare sayfasında `llama-3.2-3b-instruct` için kullanımdan kaldırma tarihi 20.11.2026 yazıyor; şu an çalışıyor ama model değişikliği gerekebilir (kullanıcı kararı; aday `@cf/meta/llama-3.1-8b-instruct-fast`).
4. **Canlı sayı en üstte:** ana sayfa başlık bandının sağında "N people online now" (1 kişi: "1 person online now", 0: "Be the first one here"), 20 sn'de bir ve sekme öne gelince yenilenir. Sayı artık tahmin değil: kuyruktakiler + açık tartışmadaki kişiler (odalar başlayınca/bitince lobiye bildirir; insan-insan 2, AI 1 kişi, bot sayılmaz). Alttaki eski "N people debating now" satırı kaldırıldı (çift olmasın). Yayından hemen sonra o an süren tartışmalar sayılmaz, yeni başlayanlardan itibaren doğru.
5. **"Bu açılmadı bende" (X uygulama içi tarayıcı, Türkiye):** Aynı yayına eklendi. Bulunanlar ve yapılanlar:
   - Derleme hedefi Vite 8 varsayılanıydı (yaklaşık Safari 16.4 / Chrome 111). X'in iPhone'daki uygulama içi tarayıcısı telefonun Safari motorunu kullanır; iOS 15 ve 16'nın başı yeni sözdizimini çözemeyip sayfayı "Loading…" ekranında bırakabilir. Hedef Safari 14 / Chrome 87 / ES2019'a indirildi (`vite.config.ts`); çıktıda `??`, `?.` kalmadı. Kullanılan yeni özellikler zaten korumalı (`navigator.share`, `Intl.DisplayNames`), `localStorage` try/catch içinde, CSP başlığı yok. CSS'te `100dvh` için `100vh` yedeği eklendi (eski Safari'de tartışma ekranı yüksekliği bozulmasın).
   - Boş ekran yerine okunur hata: `index.html` içinde eski sözdizimiyle küçük bir açılış koruyucusu. Uygulama kodu yüklenemez ya da ilk ekrandan önce hata verirse veya 10 sn'de ilk ekran gelmezse "Couldn't start the app… Try opening it in your regular browser" ve adres kutusu; X/Instagram/TikTok gibi uygulama içi tarayıcıda ek satır: "In the X app: tap the ··· or share button at the top and choose Open in browser." Uygulama sonradan açılırsa kendi ekranı mesajın yerini alır.
   - Sayfa açılıp WebSocket hiç açılamıyorsa (bazı uygulama içi tarayıcılar engeller) kuyruk artık sonsuza kadar "Reconnecting…" demiyor: iki turdan sonra "Couldn't connect" ve aynı tarayıcıda açma yönergesi.
   - Yerelde denendi: normal açılışta mesaj çıkmıyor; uygulama kodu eksikken mesaj çıkıyor, X tarayıcı kimliğiyle X satırı da görünüyor. Gerçek X uygulamasında denenmedi.
   - **workers.dev ve Türkiye:** workers.dev için Türkiye'de engel haberi bulunamadı; canlıda 2 günde 617 Türkiye ziyareti var, yani genel olarak açılıyor. Ama emsal var: Kasım 2025'te kaçak maç yayınları yüzünden tüm `pages.dev` alanı (Cloudflare Pages) Türkiye'de erişime kapatıldığı haberleri çıktı. Paylaşılan bir alan adı başkalarının yüzünden engellenebilir. **Öneri (kullanıcı kararı):** kendi alan adı (ör. `debateastranger.com`) alıp Worker'a bağlamak. Yıllık ~10-15 USD; Cloudflare Registrar'dan alınırsa bağlama birkaç tıklama. Bağlarken `VITE_SITE_URL`, `marketing/` linkleri ve kartlardaki adres güncellenmeli; eski workers.dev adresi çalışmaya devam eder.
- Yerelde iki sekmeyle denendi: davet eden koparken arkadaş gelip bekledi, davet eden dönünce tartışma başladı; tartışmada kopma → bildirim, yeniden bağlanma, kaçan mesaj geldi, "They're back"; 20 sn dönmeyince karşı taraf forfeit kazandı; sayı 0 → 1 → 2 → 0; "AI resting" metni (sınır geçici olarak kapatılarak). 69 test geçiyor, build temiz. Gerçek telefonda (arka plana alma) denenmedi.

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
- İlk yayın `57f89745`; 20 sn bekleme `b0c94625` ile yayında, pazarlama metinleri de 20 sn. Kullanıcının telefondan tek başına girip AI ile tam tur denemesi bekleniyor; sonra `npm run stats -- --days 1` içinde `ai_match` görünmeli.
- Kullanıcı istedi (2026-12-11): sırada 20 sn kimse yoksa etiketli bir AI rakip (bir ara 10 sn yapıldı, sonra 20'ye geri alındı). Yerelde tek sekmeden uçtan uca denendi (eşleşme, açılış, cevaplar, oy, sonuç, kayıt, sayaç).
- Kurallar: gerçek insan her zaman önce (uyumlu iki kişi bekliyorsa bota gidilmez); kuyrukta "20 sn sonra AI" notu, eşleşmede "No one is online right now — debate an AI while you wait.", tartışma, oy ve sonuç ekranında "vs AI opponent"; bot raporlanamaz (Report düğmesi yok, sunucu yok sayar), oy vermez (kişinin oyu sonucu belirler). Bot mesajları insanlarla aynı filtreden geçer.
- Ayarlar tek yerde, `src/bot.ts`: model `AI_MODEL` (`@cf/meta/llama-3.2-3b-instruct`), `AI_WAIT_MS` 20 sn, `AI_DAILY_CAP` 1.000/gün (2026-12-12, yayın bekliyor), `AI_MAX_REPLIES` 8 mesaj/tartışma. Tahmin: tartışma başına ~25-35 nöron, 300 tartışma ≈ ücretsiz 10.000 nöron/gün sınırının altında (kesin değil, panelden izle).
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
