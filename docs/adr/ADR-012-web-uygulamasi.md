# ADR-012: Ürün arayüzü `apps/web` (Vite + React, sahte veriyle)

Durum: ÖNERİ (tarafından hazırlandı, insan onayı bekliyor). Faz 2 kod kapısı K29 kapsamında
yalnızca yerel ve sahte veriyle çalışır; canlı/pilot veri, gerçek hat ve dağıtım bu ADR'nin
kapsamı dışındadır.

## Karar

- Ürün arayüzü `apps/web` altında **Vite + React + TypeScript SPA** olarak geliştirilir.
- Veri kaynağı **sahte servis** (`src/services/mock-api.ts`) arkasındadır. Arayüz gerçek API,
  veritabanı veya WhatsApp/Zoho hesabına bağlanmaz. Ağ katmanı geldiğinde yalnızca bu servis
  değiştirilir; bileşenler ve domain katmanı aynı kalır.
- Yönlendirme bağımlılıksız, hash tabanlıdır (`#/inbox/:chatId`, `#/lines`, `#/connect`,
  `#/design`). Sunucu tarafı yönlendirme gerekmez; statik olarak da servis edilebilir.
- Stil: tasarım belirteçleri tek `src/styles.css` içinde CSS değişkenleriyle tanımlanır.
  Tailwind veya UI kütüphanesi kullanılmaz (bağımlılık yüzeyi küçük kalsın, tasarım tek yerden
  okunsun).
- İş kuralları `src/domain/` altında saf TypeScript fonksiyonlarıdır (filtre, okunmadı, önizleme,
  QR yaşam döngüsü) ve Vitest ile test edilir.

## Neden

- Arayüz iskeleti için Vite, depoda zaten kullanılan araç (`apps/sandbox/web`) ve mevcut
  bağımlılıklarla uyumlu; ek çalışma zamanı ve sunucu gerektirmiyor.
- SPA, M1 için yeterli: tek klinik, tek hat, kimlik doğrulama ve SEO ihtiyacı yok.
- Sahte servis sınırı, gerçek API geldiğinde arayüzün yeniden yazılmasını önler.

## Sonuçlar

- Next.js (ADR-001) bu arayüz için **ertelenmiştir**. Sunucu tarafı render, oturum veya çok
  kiracılı yönlendirme ihtiyacı doğduğunda yeniden değerlendirilir; o zamana kadar bu ADR
  geçerlidir.
- Gönderim, Zoho yazma, medya indirme, kimlik doğrulama ve gerçek zamanlı akış bu dilimde
  **yoktur**. Composer bilinçli olarak kapalıdır.
- Tüm veri, ad, numara ve medya sahtedir; gerçek hasta verisi kullanılmaz (kural 1).

## Alternatifler

Next.js App Router (daha ağır, bu dilimde karşılığı yok), mevcut `apps/sandbox/web` panelini
genişletmek (sandbox kapsamı K30 ile sınırlı, ürün arayüzü değil).
