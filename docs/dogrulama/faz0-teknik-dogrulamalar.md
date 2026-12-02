# Faz 0 Resmî Teknik Doğrulamalar

Tarih: 2026-12-03  
Kapsam: [ADR-001](../adr/ADR-001-teknoloji-secimi.md) ve Rapor v2.1 `[DOĞRULANACAK]` maddeleri.

## 1. Meta WhatsApp Cloud API (Medya Ömrü & Webhook İmza)
- **İndirme URL ömrü:** `GET /{Media-ID}` ile alınan medya indirme URL'si **5 dakika** içinde geçersiz olur. URL veritabanında saklanmaz; `media_id` saklanır, indirme anında taze URL çekilir ve dosya S3'e aktarılır.
- **Medya ID ömrü:** Gelen webhook medya ID'si **7 gün**, yüklenen medya ID'si **30 gün** geçerlidir.
- **Webhook imzası:** Her istekte `X-Hub-Signature-256` (`sha256=<hex>`) başlığı ham gövde (raw body) + `META_APP_SECRET` ile HMAC-SHA256 ve `timingSafeEqual` kullanılarak doğrulanır.

## 2. Zoho CRM Widget SDK
- **SDK dosyası:** `https://live.zwidgets.com/js-sdk/1.2/ZohoEmbededAppSDK.min.js` (Zoho CDN'inde `Embeded` tek `d` ile yazılır).
- **Başlatma sırası:** Önce `ZOHO.embeddedApp.on("PageLoad", ...)` dinleyicileri tanımlanır, ardından `ZOHO.embeddedApp.init()` çağrılır.
- **Güvenlik (K10):** `PageLoad` içindeki `Entity` / `EntityId` verisi istemciden gelir; tek başına güvenilmez, sunucuda doğrulanır.
- **Yerel geliştirme:** `zet run` ile yerel widget Zoho sandbox/ortamında test edilebilir.

## 3. BullMQ & Redis
- **Redis sürümü:** En az Redis 5.0 gerekir; tam uyumluluk için **Redis >= 6.2.0** önerilir ([docker-compose.yml](../../docker-compose.yml) içindeki `redis:7` uygundur).
- **Grup bazlı rate limit:** Açık kaynak BullMQ v3+ içinde grup anahtarı (group rate limiting) kaldırılmıştır; grup bazlı hız sınırı yalnızca **BullMQ Pro** (`@taskforcesh/bullmq-pro`) ile gelir. Açık kaynak kullanımda küresel kuyruk hız sınırı veya kanal/iş bazlı ayrı kuyruk/gecikme stratejisi uygulanır.

## 4. QR Katmanı Lisansları (WAHA vs Evolution API — Faz 4)
- **WAHA (`devlikeapro/waha`):** Çift lisanslıdır. **WAHA Core** ücretsizdir ancak çoklu oturum ve gelişmiş motorlar kısıtlıdır; **WAHA Plus** ticari/ücretli lisans anahtarı gerektirir.
- **Evolution API (`evolution-foundation/evolution-api`):** Ek koşullu **Apache 2.0** lisanslıdır (ticari kullanım serbest; ancak arayüz/logo kaldırmama, kapalı kaynak sistemlerde yöneticiye bildirim ve v2.4+ sürümlerde lisans kaydı/heartbeat koşulları bulunur).
- **Sonuç:** Çoklu danışman şirket hattı (`qr_session`) için Faz 4 öncesi bütçe/lisans tercihi (WAHA Plus vs Evolution API) netleştirilir.
