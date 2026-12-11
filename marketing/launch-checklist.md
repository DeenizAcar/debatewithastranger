# Lansman kontrol listesi

> **Ön koşul: Sayaçlar açılıp `?ref=test` ile doğrulanmadan hiçbir link paylaşılmaz.** Bio dahil, arkadaşlara gönderilen tek bir link bile. Kanal sayıları geçmişe dönük toplanamaz (bkz. `DEVIR.md`).

Saatler Türkiye saati. Site canlı: https://debate.debateastranger.workers.dev (henüz hiçbir yerde paylaşılmadı). Gün 1, sayaçlar doğrulanıp aşağıdaki testler geçtikten sonraki ilk gün. Dalga 4 Aralık'ta başladı, her gün gecikme fırsatı daraltıyor. Her kanalın `?ref=` etiketi `posts.md`'nin başındaki tabloda.

## Gün 0 (lansmandan önce)

- [ ] X profili (lansmandan birkaç gün önce): profil fotoğrafı, kapak, bio `i make strangers argue`. Eski postları silme.
- [ ] X website alanı: `https://debate.debateastranger.workers.dev/?ref=xbio` (sayaçlar doğrulandıktan sonra ekle).
- [ ] 2-3 arkadaşa lansman tweet'ini alıntılamalarını önceden sor (takipçi az olduğu için ilk itme bu).
- [ ] Reddit: hesabın yaşı ve karması yeterli mi bak; normal yorumlarla karma topla.
- [ ] Hacker News hesabı var mı bak.
- [ ] Alan adı alınacak mı, karar ver (`research.md`).
- [ ] Cloudflare'e kart ekle (Workers Paid'e gece uğraşmadan geçebilmek için).
- [ ] 30-50 kişilik çağrı listesini çıkar.

## Yayın sonrası test (paylaşımdan önce, hepsi geçmeli)

- [ ] İki ayrı ağdaki iki telefon eşleşiyor
- [ ] Reveal → tartışma → oylama → sonuç tam tur
- [ ] Paylaşım kartında doğru site adresi yazıyor
- [ ] "Challenge a friend" linki açan kişi doğru odaya düşüyor
- [ ] Linki bir DM'e yapıştırınca önizleme görseli çıkıyor
- [ ] Gizlilik sayfası yazışmaların 30 gün saklandığını söylüyor
- [ ] Rapor butonu ve link/küfür filtresi çalışıyor
- [ ] Sayaçlar açık: `?ref=test` ile girince `bash scripts/stats.sh` çıktısında `test` kanalı görünüyor
- [ ] Paylaşılacak her linkte canlı adres ve kendi kanal etiketi var (`posts.md` tablosu); olmayan özellikler metinden silindi

## Gün 1

| Saat | İş |
|---|---|
| 14:00 | Yukarıdaki testleri bitir |
| 15:00 | Ekran kaydını çek (`demo-video-script.md`) |
| 16:00 | Discord ve çevre çağrısı (`seed-message.md`) |
| 16:50 | Siteye kendin gir, kuyrukta insan var mı bak |
| 17:00 | X lansman tweet'i + ilk yanıt (`posts.md`, "X: kendi hesap"); profile sabitle |
| 17:10-17:20 | Arkadaş hesabı Türkçe paylaşır: lansman tweet'ini alıntılar ya da ayrı post atar (`posts.md`, "X: arkadaş hesabı", `?ref=xfriendtr`). Diğer arkadaşlar da alıntılasın |
| 17:20-22:00 | Popüler tartışma / hot take / TwoStranger tweet'lerine yanıt (`posts.md`, "Popüler tweet'lere yanıt"): saatte en fazla 3-4, her biri konuya uydurulmuş, çoğu linksiz |
| 17:30 | Discord paylaşımları |
| 19:00 | Türkçe oyun tweet'i |
| 17:30-22:00 | Canlı izle: yanıtları cevapla, hata varsa geliştirme sohbetine ilet, komik kartları topla |
| 20:00 | Cloudflare istek sayısına bak (günlük sınır 100.000; yaklaşıyorsa Paid plana geç) |
| 22:00 | `metrics.md`'ye ilk satırı gir |

Günlük kota 00:00 UTC'de (03:00 TR) sıfırlanır.

## Gün 2

- [ ] r/SideProject
- [ ] "Day 2" tweet'i, bu kez link ilk yanıtta (`?ref=xday2`)
- [ ] `metrics.md`

## Gün 3

- [ ] Repo açık kaynak olacak mı, karar ver (Show HN'den önce)
- [ ] 16:00-18:00 Show HN
- [ ] r/InternetIsBeautiful (kuralları okuduktan sonra)
- [ ] `metrics.md`

## Cumartesi

- [ ] r/webdev Showoff Saturday

## Gün 4-7

- [ ] Günde 1-2 kart tweet'i
- [ ] İlgi tutarsa Product Hunt ve basın e-postası (`press-email.md`)
- [ ] İkinci Türkçe tweet (`posts.md` 5. bölüm)
- [ ] Her gün `metrics.md`, rapor ve ban sayısı
