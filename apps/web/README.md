# @izgi/web — ürün arayüzü (tasarım önizlemesi)

Klinik WhatsApp iletişim panelinin M1 arayüzü. **Tamamı sahte veriyle** çalışır; gerçek
WhatsApp/Zoho hesabına, veritabanına veya ağa bağlanmaz. Mesaj gönderimi kapalıdır.

## Çalıştırma

```bash
pnpm install
pnpm --filter @izgi/web dev     # http://localhost:5174
pnpm --filter @izgi/web build   # dist/
pnpm --filter @izgi/web typecheck
```

Depo kökünden `pnpm typecheck`, `pnpm lint`, `pnpm test` bu uygulamayı da kapsar.

## Ekranlar

| Yol | Ekran |
| --- | --- |
| `#/inbox` | Üç sütunlu gelen kutusu; liste, sohbet, detay paneli |
| `#/inbox/:id` | Seçili sohbet (mobilde sohbet görünümü) |
| `#/lines` | Hatlar ve hat sağlığı |
| `#/connect` | QR ile hat bağlama, geri sayım ve süre dolması |
| `#/design` | Tasarım galerisi: renk, tipografi, bileşenler, durumlar |

Sol menünün altındaki **Demo durumu** seçicisiyle boş, hata, çevrimdışı, kısıtlı ve mesaj
boşluğu durumları denenebilir. QR ekranındaki "Taramayı simüle et" bağlanma sonrası görünümü
açar.

## Tasarım dili

Beş ayrı uzman incelemesinin (tipografi, renk/yüzey, hareket, sohbet/medya, sistem
tutarlılığı) ortak sonucu:

- **Tipografi:** 11 / 12.5 / 14 / 16 / 20 / 26 px'lik altı kademeli ölçek; yalnızca 400,
  600 ve 700 ağırlık. Başlıklar 1.3, gövde 1.5 satır yüksekliği.
- **Boşluk:** 4 px tabanlı ritim (`4 · 8 · 12 · 16 · 24 · 32`). Yarıçap 4–14 px arası
  ölçekli, kapsüller 999 px.
- **Renk:** `#0E9F6E` yalnızca nokta, tik ve odak gibi işaretlerde; dolgulu eylemler
  `#0B7A55` (beyaz metinle AA). Okunmamış sayacı `#B45309`. Yardımcı metin `#667080`.
- **Yüzeyler:** zemin → beyaz panel → `#EEF3F0` kontrol → `#E9F2ED` seçili. Seçim,
  satır solundaki 2 px vurgu çubuğuyla da belirtilir.
- **Hareket:** 90–220 ms arası geçişler; QR süre dolması, görsel büyütme, ses oynatma ve
  iskelet yükleme için sakin geri bildirim. `prefers-reduced-motion` hepsini kapatır.
- **Erişilebilirlik:** AA kontrast, görünür odak halkası (arama ve composer dahil),
  tek tip pasif durum, 24 px asgari / dokunmada 44 px hedef, modal odak tuzağı ve kapanışta
  odak iadesi.

Token'lar `src/styles.css` başındaki `:root` bloğunda; görsel karşılıkları `#/design`
sayfasındadır.

## Yapı

```
src/
  domain/     saf iş kuralları + birim testleri (filtre, önizleme, QR durumu, yönlendirme)
  data/       sahte sohbet ve hat verisi
  services/   sahte API sınırı (gecikme taklidi, iptal desteği)
  state/      çalışma alanı bağlamı (seçim, filtre, arama, demo durumu)
  components/
    shell/    dikey ray, menü, mobil üst bar
    inbox/    liste, sohbet, mesajlar, medya, composer, detay paneli
    lines/    hat kartları ve sağlık grafiği
    connect/  QR akışı
    design/   tasarım galerisi
    ui/       avatar, ikon, rozet, boş durum
  lib/        hash yönlendirme
```

## Sınırlar (bilinçli)

- Gönderim yok; composer kapalı ve bunu ekranda söyler.
- Zoho, WhatsApp ve medya çağrıları yok; "indir" ve "Zoho'da aç" eylemleri önizleme gereği
  pasiftir.
- Kalıcılık yok: sayfa yenilenince demo durumu sıfırlanır.
- Kimlik doğrulama, çok kiracılılık ve gerçek zamanlı akış M1 dışıdır.
