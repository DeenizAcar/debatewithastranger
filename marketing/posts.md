# Paylaşım metinleri

Hepsi kendi hesaplarından, elle paylaşılır.

**Paylaşmadan önce:** `SITE_URL` yazan her yeri gerçek adresle değiştir (Ctrl+H). Sonundaki `?ref=` kalsın.

**Özellik kontrolü:** Metinler PLAN.md Faz 1'e göre yazıldı. Oylama kesildiyse "win / vote" geçen cümleleri, "Challenge a friend" yetişmediyse o cümleleri sil.

---

## 1. X / Twitter

### Lansman tweet'i (ekine ekran kaydı)

Köşeli parantezi ekran kaydında gerçekten çıkan konuyla doldur. "made a site where..." ile başlama; bu kalıp kopya ve bot tweet'leriyle doldu (bkz. `research.md`).

```
i just spent 2 minutes defending [topic] against a total stranger.

i didn't pick the side. no camera, no signup.

SITE_URL/?ref=x
```

### Türkçe oyun tweet'i (Gün 1, mevcut kitleye)

```
"hikaye oynanıştan önemlidir" konusunu hiç tanımadığın birine karşı savunman gerekse kazanır mısın? tarafını seçemiyorsun.

bunun için bir site yaptım (konular İngilizce): SITE_URL/?ref=x
```

Bu konu havuzda yoksa tweet'i havuzdaki bir oyun konusuyla yaz.

### Taze TwoStranger tepki tweet'lerine yanıt (en fazla 2-3, her biri farklı metin)

Orijinal tweet'in altı çok kalabalık; son birkaç saatte atılmış, az yanıtlı ve görüntülenmesi yükselen tweet'leri seç.

```
took this idea and added the one thing the internet was missing: being forced to defend pineapple on pizza. SITE_URL/?ref=x
```

```
hours of chatting is impressive. now try 2 minutes of defending that cats are better than dogs when you're a dog person. SITE_URL/?ref=x
```

### Kendi tweet'inin altına ilk yanıt

```
no signup, no profile, messages aren't saved. if the queue is empty, hit "Challenge a friend" and send them the link.
```

### 2. gün

Görsel: kendi testlerinden ya da kullanıcıların paylaştığı kartlar. Kartta konu, taraf ve sonuç var, sohbet metni yok.

```
day 2 of strangers being assigned opinions they didn't ask for

SITE_URL/?ref=x
```

### 4-7. gün (günde 1-2)

```
someone out there is passionately defending that Gollum would make a good roommate. it could be you.

SITE_URL/?ref=x
```

```
you can be completely right and still lose. ask me how i know.

SITE_URL/?ref=x
```

```
nobody is prepared to argue against sleep.

SITE_URL/?ref=x
```

---

## 2. Reddit

Üçüne aynı gün ve aynı metinle gönderme. Her subreddit'te önce sidebar kurallarını oku.

### r/SideProject (2. gün)

Başlık:

```
I made a site where you debate a random stranger and you don't get to pick your side
```

Metin:

```
You hit one button, get matched with a stranger, and both of you see a random topic ("Pineapple belongs on pizza", that kind of thing). One of you has to AGREE with it, the other has to DISAGREE. You have 2 minutes of text chat, then you both vote on who won.

No signup, no profiles, messages aren't stored. No politics or religion in the topic list.

It runs on Cloudflare's free tier (Workers + Durable Objects, plain WebSockets).

SITE_URL/?ref=reddit

I'd love topic suggestions. The weirder the better.
```

### r/InternetIsBeautiful (3. gün)

> **Dikkat:** Bu sub'da sıkı bir 90/10 kuralı uygulandığı anlatılıyor (hesabın etkinliğinin çoğu tanıtım olmamalı). Hesabın geçmişi yoksa gönderi silinebilir. Güncel kuralları oku, emin değilsen önce moderatörlere yaz.

Başlık:

```
A site that matches you with a stranger, hands you a random topic and a random side, and makes you debate
```

Link gönderisi: `SITE_URL/?ref=reddit`

### r/webdev (sadece Cumartesi, "Showoff Saturday")

Başlık:

```
[Showoff Saturday] Real-time 1:1 debate matching on Cloudflare Durable Objects, free tier
```

Metin:

```
Debate a Stranger: you're matched with a random person, given a random topic and a random side, and you argue for 2 minutes.

Stack:
- Vite + vanilla TypeScript on the client
- One Worker serving static assets and routing WebSockets
- A single lobby Durable Object for matchmaking, one Durable Object per debate room
- WebSocket Hibernation, so idle connections don't burn duration
- Durable Object alarms for the round timers
- No chat storage; messages only pass through memory

SITE_URL/?ref=reddit

Happy to answer questions about the matching or the free-tier limits.
```

---

## 3. Hacker News (Show HN, 3. gün, 16:00-18:00 TR)

> **Önemli:** HN kuralları yapay zekâ ile yazılmış ya da düzeltilmiş yorumları yasaklıyor. Bu yüzden burada hazır paragraf yok: başlığı kullan, metni ve yanıtları aşağıdaki maddelerden **kendi cümlelerinle** yaz. Upvote isteme.

Başlık:

```
Show HN: Debate a Stranger – random topic, random side, anonymous 1:1 debate
```

Adres: `SITE_URL/?ref=hn`

İlk yorumda değinilecekler (her birinin kodda gerçekten böyle olduğunu kontrol et):

- Ne yapıyor: rastgele eşleşme, konu, taraf, 2 dakika, oylama
- Neden: yabancıyla sohbette konuşacak şey bulmak zor, burada konu ve taraf hazır geliyor
- Tek lobby Durable Object eşleştiriyor, her oda ayrı bir Durable Object
- WebSocket Hibernation ve alarm'lar; ücretsiz planda çalışıyor
- Hesap yok, mesaj saklanmıyor, ham IP tutulmuyor (günlük salt'lı hash)
- Zayıf yanı: moderasyon basit (rapor, otomatik ban, link ve küfür filtresi)

---

## 4. Discord

`#self-promo` / `#showcase` kanalına; böyle bir kanal yoksa atma.

```
Made a small game-ish site: you get matched with a stranger, get a random topic and a random side, and have 2 minutes to defend it. No signup.

SITE_URL/?ref=discord

If nobody's in the queue, hit "Challenge a friend" and drag someone in here into it.
```

Dil pratiği sunucuları için:

```
If you want English practice that isn't "where are you from": this matches you with a stranger and gives you a topic and a side to argue for 2 minutes. Text only, no signup.

SITE_URL/?ref=discord
```

---

## 5. Türkçe X tweet'i (en son)

```
twostrangers'ı sevenler için tartışmalı versiyonunu yaptım: yabancıyla eşleşiyorsun, konu da tarafın da rastgele. seçme hakkın yok. (konular İngilizce)

SITE_URL/?ref=x
```
