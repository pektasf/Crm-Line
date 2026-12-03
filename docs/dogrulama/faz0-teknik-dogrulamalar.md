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

## 5. OpenAPI 3.1 Sözleşmesi Doğrulamaları
Kapsam: [`docs/api/openapi.yaml`](../api/openapi.yaml) içindeki `[DOĞRULANACAK]` işaretleri. Kaynaklar 2026-12-03 tarihinde okundu. İşaretler izlenebilirlik için openapi.yaml'da kalır (G0 sonrası kaldırılabilir).

### 5.1 Meta Webhook Verify (`hub.*`) — `[ONAYLANDI]`
openapi.yaml: L59–78 (işaret L65).
- **Akış:** Meta, abonelik kurulumunda callback URL'ye **GET** atar: `?hub.mode=subscribe&hub.challenge=<...>&hub.verify_token=<...>`.
- **Parametre adları:** `hub.mode` (her zaman `subscribe`), `hub.verify_token`, `hub.challenge` — sözleşmedekilerle aynı.
- **Yanıt:** Token eşleşirse **HTTP 200** ve gövde olarak `hub.challenge` değeri; geçersizse 400'lü bir kod ya da 200 dışı herhangi bir durum. Sözleşmedeki **403** bu kurala uygundur.
- **Not:** Meta `hub.challenge` değerini sayı olarak tarif eder; query string olarak gelir ve aynen geri döndürülür, `type: string` uygundur.
- **Kaynak:** [Create a webhook endpoint (WhatsApp)](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint), [Graph API Webhooks — Getting Started](https://developers.facebook.com/docs/graph-api/webhooks/getting-started).

### 5.2 Yanıt Penceresi (24 saat) — `[ONAYLANDI]`
openapi.yaml: L227–230 (işaret L230), L646–652 (işaret L648). Rapor v2.1 Bölüm 10.1.
- **Süre:** Kullanıcı mesaj attığında (veya aradığında) **24 saatlik** "customer service window" başlar; süre dolmadan yeni mesaj/arama gelirse sayaç **24 saate sıfırlanır**.
- **Pencere açıkken:** Serbest servis mesajları (metin, medya, konum, kişi, interaktif, tepki vb.) gönderilebilir.
- **Pencere kapalıyken:** Yalnızca **önceden onaylı şablon** mesaj gönderilebilir — sözleşmedeki `reply_window_closed` / `template_not_approved` (422) kuralıyla uyumlu.
- **`last_inbound_at` tabanı:** Uygun. Not: Meta pencereyi gelen **aramalar** da açar; Faz 4 arama/QR kapsamı gelirse `last_inbound_at` güncelleme kuralı gözden geçirilir.
- **Bilinen sorun (Meta):** Nadiren pencere içinde yanıt verilemeyebilir; gönderim hatası 422 değil, Meta hata kodu olarak ele alınır.
- **Kaynak:** [WhatsApp — Service messages / Customer service windows](https://developers.facebook.com/docs/whatsapp/conversation-types). Fiyatlandırma (SERVICE kategorisi) bu kapsamda doğrulanmadı.

### 5.3 `zoho_proof` Biçimi — `[DOĞRULANACAK]` (onay bekliyor)
openapi.yaml: L110–119 (işaret L119), L847–853 (işaret L853).
- **Durum:** Resmî Zoho kaynağıyla henüz doğrulanmadı. Widget SDK'nın (bkz. §2) sunucuda doğrulanabilir, imzalı bir kullanıcı kanıtı (token/imza) sağlayıp sağlamadığı ve bunun Zoho OAuth / sunucu tarafı API ile nasıl doğrulanacağı belirlenmeli.
- **Bağlayıcı kural (K10, AGENTS.md kural 4):** Biçim ne olursa olsun widget beyanı sunucuda Zoho ile doğrulanmadan güvenilmez; eşleşmeyen kullanıcı reddedilir.
- **Yapılacak:** Zoho Widget SDK ve Zoho OAuth resmî dokümanından kanıt mekanizması doğrulanır; sonuç ADR olarak yazılır. Bu madde kapanana kadar `/widget/session` implementasyonu başlamaz.
- **Kaynak:** Zoho CRM Widget SDK / Zoho OAuth dokümantasyonu (okunacak).

## 6. Meta "messages" webhook yükü (gelen mesaj) — `[ONAYLANDI]` (kısmi)
Kaynak 2026-12-03 tarihinde okundu; sayfada "son güncelleme" tarihi yok.
- **Yapı:** `object = "whatsapp_business_account"`, `entry[].changes[].field = "messages"`, `value.metadata.phone_number_id`, `value.contacts[]` (`profile.name`, `wa_id`, `user_id`), `value.messages[]` (`from`, `from_user_id`, `id`, `timestamp`, `type`, `text.body`).
- **timestamp:** Unix saniyesi, metin olarak (ör. `"1749416383"`).
- **`from` / `wa_id` her zaman gelmez:** kullanıcı adı benimsemiş ve telefon numarası paylaşılmayan kişide yoktur; `user_id` / `from_user_id` (BSUID) her zaman gelir. Belge kullanıcıların BSUID ile tanımlanmasını öneriyor. `wa_id`'nin telefon numarasına eşit olduğu garanti edilmiyor.
- **Sonuç (worker, ADR-004):** `from` yoksa mesaj kaydedilmez, olay `orphan` olur. `contacts.phone_e164` `wa_id`'den türetilmez. BSUID için şemada kolon yoktur: yeni migration kararı gerekir.
- **[DOĞRULANACAK]:** Aynı `value` içinde `messages[]` ile `statuses[]` birlikte gelebilir mi (belgede yok). Kod iki diziyi bağımsız ele alır. Durum, BSUID ve `unsupported` sayfaları okunmadı.
- **Kaynak:** [WhatsApp webhooks reference — messages](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages).
