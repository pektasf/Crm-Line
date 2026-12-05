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

## 7. Zoho CRM v8 — Kayıt güncelleme (Update Records)
Kaynaklar 2026-12-04 tarihinde okundu; okunan sayfalarda "son güncelleme" tarihi görünmüyor. Kod: `apps/worker/src/zoho-client.ts`. Karar: ADR-005 (K5 revizyonu).
- **[ONAYLANDI]** Uç nokta: `PUT {api-domain}/crm/{version}/{module_api_name}/{record_id}` (çoklu: `PUT /{module_api_name}`). Gövde `{ "data": [ {...} ] }`; kayıt nesnesinde `id` "mandatory" olarak listelenir (kod bu yüzden `id`'yi de gönderir). Yanıt `{ data: [{ code, details: { id, ... }, message, status }] }`; kısmi sonuçta HTTP 207. Kaynak: [Update Records](https://www.zoho.com/crm/developer/docs/api/v8/update-records.html).
- **[ONAYLANDI]** Yetki başlığı: `Authorization: Zoho-oauthtoken <token>` (aynı sayfa).
- **[ONAYLANDI]** Kapsam: `ZohoCRM.modules.ALL` veya `ZohoCRM.modules.{module_API_name}.{ALL|WRITE|UPDATE}`; eksikse `OAUTH_SCOPE_MISMATCH` (HTTP 401). Alan meta verisi için `ZohoCRM.settings.fields.READ` (veya `.ALL` / `settings.ALL`).
- **[ONAYLANDI]** Alan API adı doğrulama: `GET /crm/{version}/settings/fields?module={module_API_name}` yanıtında `api_name`; doküman girdilerde etiket değil `api_name` kullanılmasını önerir. Alternatif: Setup > Developer Hub > APIs and SDKs > API Names. Kaynak: [Field Meta](https://www.zoho.com/crm/developer/docs/api/v8/field-meta.html) (sayfanın yalnızca ilk bölümü okundu). Leads ve Contacts desteklenen modüller arasındadır.
- **[ONAYLANDI, kısmi]** DateTime: dokümandaki örnekler ofsetli ISO 8601 ve saniye çözünürlüklüdür (`2024-01-15T15:26:49+05:30`). `Z` ve milisaniye kabulü **sayfada yok** → kod `+00:00` ofsetli, milisaniyesiz biçim üretir. **[DOĞRULANACAK]** `Z`/milisaniye ve alanın gerçek tipi (tarih-saat mi, yalnızca tarih mi) tenant metadata'sından.
- **[DOĞRULANACAK]** Tek kayıt güncellemeye özel sayfa (`update-specific-record`) 404 döndü; tek kayıt uç noktasında gövdedeki `id`'nin zorunluluğu doğrulanamadı. Aynı `id` gönderildiği için zararsız beklenir.
- **[DOĞRULANACAK]** Picklist'e geçersiz değer: dokümanda `INVALID_DATA` (HTTP 400) yalnızca geçersiz kayıt id'si ve alan uzunluğu için açıklanıyor; picklist için ayrı hata kodu yazılmamış. Kod her `SUCCESS` dışı satır kodunu kalıcı hata (`zoho_<kod>`) sayar.
- **[DOĞRULANACAK]** Hız sınırı: `api-limits` sayfası eşzamanlılık aşımında `TOO_MANY_REQUESTS` hatasını anar; HTTP durum kodu ve `Retry-After` **sayfada yok**. Kod hem HTTP 429'u hem `TOO_MANY_REQUESTS` satır kodunu hız sınırı sayar. Kredi: insert/update/upsert için 10 kayıt başına 1 kredi, 24 saatlik kayan pencere; eşzamanlılık planına göre 5–25 (Free…Ultimate).
- **[DOĞRULANACAK]** `trigger` parametresi (workflow tetikleme) güncelleme sayfasında tanımlı değil; yalnızca `apply_feature_execution` (`layout_rules`, `criteria_validation_rule`) ve `skip_feature_execution` (`cadences`) var. Cadence yapılandırılmışsa varsayılan olarak çalışır. Güncelleme kayıtlarının varsayılan olarak onay sürecine girmesi de yazılmış → tenant ayarına bağlı. Kod `trigger` göndermez.
- **[ONAYLANDI]** Eşzamanlılık/kilit: ETag veya sürüm alanı **sayfada yok**. Yalnızca isteğe bağlı `If-Unmodified-Since` başlığı ve `ALREADY_MODIFIED` (412), `RECORD_LOCKED`/`NOT_APPROVED` (400) hataları var. Bu yüzden Zoho tarafında sürümlü yazma yapılamaz (ADR-005 "Kalan risk").
- **Okunamadı (2026-12-04):** token alma/yenileme sayfası (404). Sonradan okundu, bkz. §7.1.

### 7.1 Zoho OAuth refresh (okundu 2026-12-05)

Kaynaklar: `zoho.com/crm/developer/docs/api/v8/access-refresh.html`, `.../v8/token-validity.html`, `.../api/refresh.html`, `zoho.com/accounts/protocol/oauth/web-apps/access-token-expiry.html`.
- **[ONAYLANDI]** `POST {accounts}/oauth/v2/token`; parametreler `client_id`, `client_secret`, `grant_type=refresh_token`, `refresh_token`; sorgu dizesi, form gövdesi veya Basic başlığı kabul (kod form gövdesi kullanır). Yanıt: `access_token`, `expires_in` (3600 sn), `api_domain`, `token_type`.
- **[ONAYLANDI]** Sınırlar: refresh token'dan 10 dakikada en çok 10 access token, 15 aktif access token, kullanıcı başına 20 refresh token; refresh token süresiz (iptal edilene dek).
- **[ONAYLANDI]** Hesaplar adresleri: .com, .eu, .in, .com.au, .jp, .com.cn, .sa, zohocloud.ca. Veri merkezine özgü; yanlış adres `invalid_client`.
- **[DOĞRULANACAK]** Hata gövdesi biçimi ve HTTP durum kodları (yalnızca hata adları: `invalid_client`, `invalid_client_secret`, `invalid_code`); yenilemede yeni `refresh_token` dönüp dönmediği; Türkiye (`accounts.zoho.com.tr`) adresi sayfada yok.
- **Canlı kanıt (2026-12-05, insan onaylı):** EU veri merkezinde grant kodu refresh token'a çevrildi; refresh ile alınan token ile Leads kaydına PUT `SUCCESS` döndü. Hesap: süresi dolmuş free edition, sahte Lead (sandbox değil).

## 8. Meta WhatsApp Cloud API — Gelen medya indirme
Kaynaklar 2026-12-04 tarihinde okundu; iki sayfada da "son güncelleme" tarihi görünmüyor. Kod: `apps/worker/src/meta-media-client.ts`, `media.ts`. Karar: ADR-005.
Kaynaklar: [Media](https://developers.facebook.com/docs/whatsapp/cloud-api/reference/media), [Download media API](https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/media/media-download-api). Sayfa "non-preapproved" kaynak olarak işaretli.
- **[ONAYLANDI]** `GET /{media-id}` yanıt alanları: `messaging_product`, `url`, `mime_type`, `sha256`, `file_size`, `id`.
- **[ONAYLANDI]** Medya URL'si **5 dakika** geçerlidir. Media ID: API'den dönenler 30 gün, **webhook'taki ID'ler 7 gün** (ADR-005 ile uyumlu).
- **[ONAYLANDI]** İndirme isteği `Authorization: Bearer <erişim token'ı>` ister; token yoksa istek başarısız olur (`whatsapp_business_messaging` izinli kullanıcı token'ı).
- **[ONAYLANDI]** Durum kodları: 200 (`application/octet-stream`; MIME için yanıt `Content-Type`'ına bakılır), 400, **401 = geçersiz/eksik token**, **404 = medya yok veya URL süresi dolmuş** (yeni URL alınır; olmazsa token yenilenir), 500.
  - **Koda etkisi:** 401 artık süresi dolmuş URL değil, token sorunu sayılır (geçici hata, yeniden denenir; medya kalıcı "alınamadı" olmaz). 404 süresi dolmuş sayılır, bir kez yeni URL denenir. 403 ve 410 dokümanda **yok**; temkinli biçimde "süresi dolmuş" sayılır.
- **[DOĞRULANACAK]** **İndirme host'u:** sayfalarda örnek medya URL'si veya CDN alan adı **yok**; host listesi/sabit alan adı garantisi verilmiyor ve değişmeyeceği de söylenmiyor. Download API sayfasının taban adresi yalnızca `https://graph.facebook.com`. **Sonuç:** host allowlist'i dokümandan türetilemez; `META_MEDIA_DOWNLOAD_HOSTS` varsayılansız kalır. Gerçek host'lar yalnızca sandbox'ta, sahte/test numarasıyla alınan bir `GET /{media-id}` yanıtının `url` alanından operatör tarafından doğrulanıp yapılandırılır (kural 7: canlı hesap kullanılmaz). Doğrulama yapılana kadar medya kanalı üretimde açılmaz.
- **[DOĞRULANACAK]** **Yönlendirme (3xx):** iki sayfada da yönlendirmeden söz edilmiyor. Kod `redirect: "manual"` ile 3xx'i `redirect_blocked` sayar; sandbox'ta yönlendirme görülürse karar yeniden verilir.
- **[ONAYLANDI]** Gelen medya sınırı: Cloud API'de en fazla **100 MB**; daha büyükte webhook hata kodu 131052 (131053: MIME uyumsuz). Varsayılan `MEDIA_MAX_BYTES` = 104.857.600 (100 MiB) buna yakındır; Meta "MB"nin 10^6 mı 2^20 mı olduğunu belirtmiyor, 100 MiB üst sınır olarak bırakıldı. Tür sınırları: görsel 5 MB, ses/video 16 MB, belge 100 MB, sticker 100 KB (statik) / 500 KB (animasyonlu).
- **Okunmadı:** yanıt gövdesindeki alanların tam tipleri ve `file_size` biriminin ayrıntısı (kod `file_size`'a güvenmez).

### 8.1 Gerçek test numarasıyla doğrulama (2026-12-05)

Meta test numarası, Graph API v25.0, gelen resim (sahte içerik):
- `GET /{media-id}` yanıt alanları: `id, messaging_product, url, mime_type, sha256, file_size`.
- İndirme host'u: **`lookaside.fbsbx.com`** (https, 443). `META_MEDIA_DOWNLOAD_HOSTS` buna ayarlandı.
- İndirme `Authorization: Bearer` ile doğrudan **200** döndü; **yönlendirme (3xx) yok**. `content-type`/`content-length` meta veriyle uyumlu.
- Tek örnek; başka medya türleri (belge, ses, video) ve host çeşitliliği ayrıca gözlenmedi. Kod yönlendirmeyi zaten engeller (`redirect_blocked`), bu yüzden sonradan yönlendirme çıkarsa dağıtım değil medya düşer.
- WABA–uygulama aboneliği (`POST /{waba-id}/subscribed_apps`) olmadan Meta mesaj olayını uygulamanın webhook'una göndermedi; webhook doğrulaması (GET) yine de geçti. Abonelik sonrası olaylar geldi.
