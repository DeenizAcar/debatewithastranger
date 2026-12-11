# Debate a Stranger

Kullanıcı Türkçe yazar. Kullanıcı iki ayrı Claude hesabı kullanır; iş hesaplar arasında bu repo üzerinden devredilir.

## Devir
- Kullanıcı "devir", "devam et" ya da "devir, devam et" derse: `git pull`, sonra [DEVIR.md](DEVIR.md) dosyasını oku ve oradan devam et. Kısa bir durum özeti ver.
- DEVIR.md her zaman güncel tutulur (limit uyarısı beklemeden): anlamlı her adımdan sonra (iş bitti, yayın yapıldı, karar verildi, yeni istek geldi) ilgili satırı güncelle, commit ve push et. Yarım iş varsa neyin kaldığını ve hangi dalda olduğunu yaz.
- Hesaplar birbirinin sohbetlerini ve belleğini göremeyebilir: sonraki oturumun bilmesi gereken her şey repoda olmalı. Parola, token, `.env`/`.dev.vars` içeriği yazılmaz.

## Çalışma kuralları
- Bir değişiklik bitip doğrulandığında sormadan commit, derleme ve push. Yayın (deploy) için kullanıcının onayı gerekir.
- İsteği tek yer için değil ilke olarak uygula (tüm ekran ve durumlar) ve neyi genişlettiğini söyle.
- Silme, geri alınamaz işlem ve kaydedilmemiş değişiklikte onay penceresi.
- Sitede emoji yok (tek istisna ülke bayrakları, Twemoji SVG). Tema: krem kağıt, kızıl/lacivert, serif başlık; renkler `marketing/tools/render.mjs` içinde.
- Aynı anda birden çok oturum çalışıyorsa herkes yalnız kendi dosyalarını commit eder; başlamadan `git pull`.
