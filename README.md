# Şampiyon Ahır 🏆🐎

Mobil (ve her modern tarayıcı) için bir **at yarışı takım menajerliği**
oyunu — "Track Star: Team Manager Idle" (Cool Cats Games) gibi spor
menajerlik oyunlarından ilham alındı, ancak **tüm görseller, isimler ve
kod tamamen özgün** — hiçbir grafik/asset kopyalanmadı.

Tamamen **vanilla HTML/CSS/JS** — build aracı, framework veya harici
bağımlılık yok. PWA olarak paketlendi: Safari'den **Paylaş → Ana Ekrana
Ekle** ile gerçek bir uygulama gibi kurulabilir, internetsiz de çalışır.

## Oynanış

- **Ahır (kadro)**: 10 özgün at ırkı (sıradan → nadir → efsanevi öncesi →
  efsanevi), her biri Hız/Dayanıklılık/İvme istatlarıyla.
- **Avcılık (gacha)**: 🪙 jetonla "Yetenek Avcısı" (efsanevi hariç) veya 💎
  elmasla "Şampiyon Kutusu" (efsanevi dahil) banner'ından yeni at kazan;
  pity/garanti sistemi (10 çekimde garanti nadir üstü, şampiyon
  kutusunda 40 çekimde garanti efsanevi).
- **Dokunmalı antrenman**: bir at + bir istat seç, hareketli işaretçiyi tam
  zamanında "DUR!" ile durdur — ne kadar merkeze yakınsan o kadar çok XP
  kazanırsın. Enerji tüketir (zamanla dolar, mağazadan da doldurulabilir).
- **Otomatik yarışlar**: canvas'ta render edilen, kamera takipli, yandan
  görünüşlü bir pist — atın gerçek zamanlı koşu animasyonu (dörtnala
  bacak hareketi), toz parçacıkları, bitiş çizgisi, 1./2./3. konfeti.
  Hız/Dayanıklılık/İvme + yarış mesafesine göre değişen ağırlıklar +
  küçük bir şans faktörü sıralamayı belirler.
- **20 yarış, 5 lig** (Bronz→Gümüş→Altın→Platin→Şampiyonlar), her ligin
  son yarışı özel; zorluk otomatik ölçeklenir.
- **Yıldız sistemi**: 1. olursan 3, 2-3. olursan 2, diğer sıralarda 1
  yıldız.
- **Mağaza (IAP)**: elmas paketleri + başlangıç paketi + enerji doldurma —
  açıkça belirtilmiş **DEMO mod** (gerçek ödeme alınmıyor; gerçek
  entegrasyon için Stripe/RevenueCat + backend gerekir).

## Görsel tema

Tüm at temsilleri (kadro kartları, avcılık sonuçları, canlı yarış sahnesi)
`theme.js`'teki **tek bir `drawHorse()` çizim fonksiyonundan** üretilir —
düz vektör, dörtnala bacak animasyonlu bir at silüeti; ırk rengi kaplamaya,
nadirlik (epik/efsanevi) hafif bir auraya yansır. Böylece her ekranda
tutarlı, özgün bir sanat yönü olur.

## Dosya yapısı

```
index.html    Uygulama iskeleti (ana ekran, ahır, antrenman, avcılık, yarışlar, mağaza, yarış sahnesi)
style.css     Tüm görünüm (sıcak "gün batımı pisti" teması)
theme.js      Paylaşılan "at" çizim fonksiyonu (kart ikonları + canlı yarış aynı çizimi kullanır)
app.js        Veri (atlar/yarışlar/lig), durum, kayıt, avcılık/gacha, antrenman, meta arayüz
race.js       Yarış motoru + canvas render döngüsü (kamera takibi, toz, bitiş çizgisi, konfeti)
manifest.json PWA manifesti
sw.js         Service worker (offline çalışma için önbellekleme)
icons/        Uygulama ikonları (script ile üretildi)
scripts/gen_icons.py  İkonları üreten Python betiği (yalnızca stdlib)
```

## Yerelde çalıştırma

```bash
python3 -m http.server 8080
# tarayıcıda http://localhost:8080 aç
```

## Dengelemeyi ayarlamak

Tüm oyun verisi `app.js`'in başındaki **AT TANIMLARI** / **YARIŞ / LİG
TANIMLARI** bölümlerinde: `HORSE_DEFS`, `RACE_TYPES`, `LEAGUE_NAMES`,
`generateRivals()`. Yeni bir at eklemek için `HORSE_DEFS`'e yeni bir satır
eklemek yeterli; yeni bir lig eklemek için `LEAGUE_NAMES`'e bir isim
eklemek yeterli (zorluk otomatik formülle hesaplanır).

## Kayıt güvenliği — ilerleme asla sıfırlanmaz

`app.js`'teki `SAVE_KEY` ve mevcut at id'leri kalıcı bir sözleşmedir:
bunlar hiçbir güncellemede değiştirilmez. Yeni özellikler her zaman
`freshState()`'e **eklenerek** tanıtılır; `loadState()` eski bir kayıtta
bulunmayan alanları otomatik olarak güvenli varsayılanla doldurur, mevcut
hiçbir veriyi silmez. Tek istisna, Ayarlar sekmesindeki **"Oyunu
Sıfırla"** butonudur — bu tamamen kullanıcının kendi tercihiyle, iki onay
adımından geçerek tetiklenir.

## Gizlilik

Oyun tamamen tarayıcıda çalışır. Hiçbir veri bir sunucuya gönderilmez;
ilerleme yalnızca cihazının `localStorage`'ında tutulur.
