# Think Alike: paylaşım metinleri

Canlı: https://thinkalike.debateastranger.workers.dev (site İngilizce; kod ayrı depoda). Hepsi elle paylaşılır.

## Paylaşmadan önce

- [ ] Oyun sonu sohbeti canlıda olmalı (metinler ondan söz ediyor) ve sitedeki "No chat" ifadeleri ile gizlilik sayfası güncellenmiş olmalı (sohbet 30 gün saklanır).
- [ ] Telefonla iki ayrı internetten bir tam oyun oyna. Canlıda iki ayrı cihazla eşleşme henüz denenmedi.
- [ ] Siteyi bir kez `?ref=test` ile aç, sonra `thinkalike` klasöründe `npm run stats` ile `test` satırını gör.
- [ ] Ekran kaydı al (10-15 sn): soru, iki cevabın açılması, "Same!", sonuç. Link önizleme görseli var, ama tweet'e video ya da sonuç kartı eklemek daha iyi.
- [ ] Debate tweet'iyle aynı anda atma; ayrı bir günde, kendi tweet'i olsun.

## Kanal etiketleri

| Etiket | Nerede |
|---|---|
| `x` | Kendi İngilizce tweet'in |
| `xtr` | Kendi Türkçe tweet'in |
| `xfriend` | Arkadaşın İngilizce tweet'i |
| `xfriendtr` | Arkadaşın Türkçe tweet'i |
| `xreply`, `xreplytr` | Başka tweet'lere yanıtlar |
| `reddit-sp` | r/SideProject |
| `reddit-wg` | r/WebGames |
| `reddit-iib` | r/InternetIsBeautiful |
| `dm`, `dmtr` | DM mesajı |
| `card` | Sitenin paylaşım kartı kendisi ekliyor, elle kullanma |

## X: kendi hesap

### İngilizce (önerilen, ekran kaydıyla)

```
i made a website that matches you with a stranger and asks you both 10 this-or-that questions.

you answer in secret. then you find out how alike you are.

https://thinkalike.debateastranger.workers.dev/?ref=x
```

### İngilizce (alternatif, skor kartıyla)

Köşeli parantezleri gerçek oyunundan doldur; uydurma skor yazma.

```
i just matched [score]/10 with a stranger from [country].

cats or dogs, beach or mountains, that kind of thing. can you beat it?

https://thinkalike.debateastranger.workers.dev/?ref=x
```

### İlk yanıt

```
no sign-up. after the last question you land in a chat, leave whenever you like. if nobody else is online after 12 seconds you play against the crowd, and it says so.
```

### Türkçe (ayrı günde)

```
bir site yaptım: rastgele bir yabancıyla eşleşiyorsun, ikinize aynı 10 soru geliyor. kedi mi köpek mi, deniz mi dağ mı.

cevaplar gizli, sonunda ne kadar aynı kafada olduğunuz çıkıyor. (site İngilizce)

https://thinkalike.debateastranger.workers.dev/?ref=xtr
```

## X: arkadaş hesabı

Arkadaş kendi ağzından yazsın; siteyi kendisi yapmış gibi durmasın.

### Türkçe (asıl sürüm)

```
arkadaşım bir site yapmış, bir yabancıyla 10 soruda ne kadar aynı düşündüğünü ölçüyor.

ben [skor]/10 yaptım. geçebilen var mı

https://thinkalike.debateastranger.workers.dev/?ref=xfriendtr
```

### İngilizce

```
my friend made this: you and a random stranger answer 10 quick questions in secret, then see how many matched.

i got [score]/10. beat that.

https://thinkalike.debateastranger.workers.dev/?ref=xfriend
```

## Yanıtlar (başka tweet'lerin altına)

Her seferinde o tweet'e göre değiştir; saatte en fazla 3-4, çoğunda link koyma.

```
this is a solid test of whether a stranger is your kind of person. https://thinkalike.debateastranger.workers.dev/?ref=xreply
```

```
bunu bir yabancıyla test edebiliyorsun, aynı cevabı verecek mi: https://thinkalike.debateastranger.workers.dev/?ref=xreplytr
```

## Reddit

Her subreddit'te önce sidebar kurallarını oku; üçüne aynı gün gönderme. (r/WebGames kuralları kontrol edilmedi. r/InternetIsBeautiful'da kendi sitesini paylaşmaya karşı sıkı bir 90/10 kuralı uygulandığı anlatılıyor.)

### r/SideProject

Başlık:

```
I made a game where you and a stranger answer 10 this-or-that questions in secret and see how alike you are
```

Metin:

```
You press one button and get matched with a random person. You both get the same 10 questions with two answers each (cats or dogs, window or aisle, toilet paper over or under), 8 seconds per question. After each one you see both answers and what everyone else picked, and at the end you get a score out of 10.

The game itself is taps only. After the last question you both land in a chat, and you can leave whenever you like; chats are stored for 30 days. No sign-up. If nobody else is online you play against the most common answers, and it is clearly labeled.

https://thinkalike.debateastranger.workers.dev/?ref=reddit-sp

Question ideas are welcome.
```

### r/WebGames

Başlık:

```
Think Alike: 10 quick this-or-that questions with a random stranger, then see how many you matched
```

Link: `https://thinkalike.debateastranger.workers.dev/?ref=reddit-wg`

### r/InternetIsBeautiful

Başlık:

```
A site that pairs you with a stranger and shows how alike you are in ten questions
```

Link: `https://thinkalike.debateastranger.workers.dev/?ref=reddit-iib`

## DM

### İngilizce

```
I made a tiny game: you answer 10 this-or-that questions with a random stranger and see how alike you are. Takes a minute or two, no sign-up. Want to try? https://thinkalike.debateastranger.workers.dev/?ref=dm
```

### Türkçe

```
Küçük bir oyun yaptım: bir yabancıyla 10 kısa soruya cevap veriyorsun, ne kadar aynı düşündüğünüz çıkıyor. 1-2 dakika, kayıt yok (İngilizce). Dener misin? https://thinkalike.debateastranger.workers.dev/?ref=dmtr
```
