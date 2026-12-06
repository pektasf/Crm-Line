# Zoho owner değişimi, widget, birleştirme/dönüştürme doğrulaması (T-24)

Tarih: 2026-12-06. Erişim tarihi her madde için 2026-12-06. Kaynak: yalnızca resmî Zoho dokümantasyonu ve Zoho topluluk (Kaizen) yazıları; hiçbir Zoho hesabına istek atılmadı. Durum etiketleri: **doğrulandı** (kaynak URL ile), **kısmen** (kaynak var ama ayrıntı eksik), **doğrulanamadı**. Doğrulanamayan hiçbir madde kod kararına dayanak yapılmaz (AGENTS.md kural 9).

Not: sayfa içerikleri bir özetleme aracı üzerinden okundu. Sayısal değerler (kredi, limit) uygulamaya geçmeden önce asıl sayfadan insan gözüyle bir kez daha teyit edilmelidir.

## a) Owner değişimini algılama

### a1. Notifications API (kanal/abonelik)
- Abonelik: `POST {api-domain}/crm/v8/actions/watch`, gövdede `watch` dizisi; alanlar `channel_id` (zorunlu), `events` (zorunlu), `notify_url` (zorunlu), `token` (isteğe bağlı), `channel_expiry`, `notify_on_related_action`, `return_affected_field_values`, `notification_condition`. **Doğrulandı** (https://www.zoho.com/crm/developer/docs/api/v8/notifications/enable.html, 2026-12-06).
- Event biçimi `{modül_api_adı}.{işlem}`; işlemler create, delete, edit, all (örn. `Leads.edit`). **Doğrulandı** (aynı URL).
- Token en fazla 50 karakter; callback'te aynen geri gelir, kaynağı doğrulamak içindir. Bu, imza değil paylaşılan sır doğrulamasıdır; HMAC imzası olduğuna dair kanıt **doğrulanamadı**. **Doğrulandı** (aynı URL).
- Kapsam (scope): `ZohoCRM.notifications.{ALL|WRITE|CREATE}`; abonelik detayını okumak için `READ`/`ALL`. **Doğrulandı** (enable ve get-details sayfaları: https://www.zoho.com/crm/developer/docs/api/v8/notifications/get-details.html).
- Süre: kanal ömrü en fazla abonelikten itibaren 1 hafta; belirtilmezse veya aşılırsa 1 saat. V2-V3'te azami 1 gün, V4'ten itibaren 1 hafta. **Doğrulandı** (enable sayfası; Kaizen #170: https://help.zoho.com/portal/en-gb/community/topic/kaizen-170-faqs-on-notification-apis).
- Yenileme: süre dolmadan Enable API ile yeniden abone olunur (1 günlük kanal için 23 sa 55 dk önerilir) veya PATCH ile `channel_expiry` uzatılır. Sil-yeniden-oluştur önerilmez, çünkü aradaki değişiklikler kaçabilir. PUT tüm ayrıntıyı değiştirir; PATCH yalnızca gönderilenleri. **Doğrulandı** (Kaizen #170). Bu, platformda zamanlanmış bir yenileme işi ve kapanma boşluğu için mutabakat (reconciliation) gerektirir (tasarım çıkarımı).
- Callback gövdesi örneği: `server_time`, `query_params`, `module`, `resource_uri`, `ids`, `affected_fields`, `operation` (örnekte `insert`), `channel_id`, `token`. **Doğrulandı** (enable sayfası). Güncelleme için `operation` değerinin tam metni (`update` mi `edit` mi) resmî sayfada tanımlı değil; Kaizen #170 örneği `update` gösteriyor. **Kısmen**; gerçek değer sandbox'ta görülmeden koda yazılmaz.
- Varsayılan olarak alan ayrıntısı gelmez; `return_affected_field_values: true` ile `affected_fields` ve `affected_values` (yeni değerler) gelir. **Doğrulandı** (Kaizen #170). Parametre adı bir FAQ'da `return_affected_values` geçiyor, referans `return_affected_field_values` diyor: tutarsızlık. Referans adı esas alınmalı, sandbox'ta test edilmeli. **Kısmen.**
- Owner alanının (`Owner`) `affected_fields` içinde gelip gelmediği ve değerin biçimi (kullanıcı ID'si mi, ad mı): **doğrulanamadı**. Güvenli tasarım: bildirimi yalnızca "bu kayıt değişti" ipucu say, güncel owner'ı `GET /crm/v8/{modül}/{id}` ile çek.
- `notification_condition` (`field_selection`) ile yalnızca seçilen alanlar değişince bildirim (API v6+), en fazla 2 nesne, grup başına en çok 10 alan. **Doğrulandı** (enable sayfası). Owner alanını bu koşulda kullanabilme: **doğrulanamadı**.
- `notify_on_related_action` varsayılan true: ilişkili kayıt eylemleri (örn. Contact değişince Account) da bildirim üretir; gürültü için false önerilir. **Doğrulandı** (Kaizen #170).
- Gecikme: resmî ifade "near real-time"; sayısal SLA yok. Toplu işlemlerde (bulk) işlem süresi bildirim başına 100 ms'yi aşarsa gecikme olabilir, bu yüzden callback hızlı 200 dönüp kuyruğa atmalı. **Doğrulandı** (overview: https://www.zoho.com/crm/developer/docs/api/v8/notifications/overview.html; Kaizen #170).
- Yeniden deneme, sıralama garantisi, teslim garantisi, başarısız teslimde kanalın otomatik kapanması: **doğrulanamadı** (hiçbir resmî sayfada yok). Tasarım: at-least-once/at-most-once varsayılmaz; periyodik mutabakat (örn. Get Records `modified_since` veya COQL) şart.
- Aktif kanalları listeleme: GET `actions/watch` (`channel_id` zorunlu, `page`, `per_page` varsayılan 200, `module`). Dönüşte `channel_expiry` vardır. **Doğrulandı** (get-details sayfası).
- Kanal sayısı üst sınırı ve sürümden bağımsız edition (Free/trial) uygunluğu: **doğrulanamadı**.
- Notifications API'nin hangi edition'larda açık olduğu: **doğrulanamadı**. Widget için bkz. b.

### a2. Workflow Rule + Webhook
- Workflow tetikleyicileri: Create, Edit, Create or Edit, Field Update. Webhook, workflow'a anlık (instant) eylem olarak bağlanır; kural başına en çok 6 webhook (1 anlık + 5 zamana bağlı); webhook başına en çok 10 CRM alanı gönderilir. **Kısmen** (arama özeti; kaynaklar: https://www.zoho.com/developer/help/extensions/automation/webhooks.html, https://www.zoho.com/developer/help/extensions/automation/workflow-rules.html). Bu iki sayfa extension (geliştirici) bağlamıdır; CRM yönetici kılavuzuyla birebir aynı olduğu doğrulanamadı.
- Sahiplik değişiminin workflow tetiklediği: bir yardım belgesi, kayıt sahipliği değişince, Mass Update ve Macro ile değişince workflow'ların tetiklendiğini söylüyor. **Kısmen** (arama özetinde, sayfanın tam URL'si doğrulanmadı).
- Günlük webhook kotası edition'a bağlı; sayılar kaynaklar arasında tutarsız (Professional için 25.000/50.000/500.000 gibi değerler geçiyor). **Doğrulanamadı**: güncel değer için https://www.zoho.com/crm/complete-feature-list.html elle teyit edilmeli.
- "Field Update" tetikleyicisi bir topluluk yanıtında Professional'da yok denmiş; **doğrulanamadı**.
- Webhook'un yalnızca Owner değişince atılabilmesi, payload'da owner'ın gelmesi: **doğrulanamadı** (resmî teyit yok).
- Workflow'un müşteri hesabında müşteri yöneticisi tarafından kurulması gerekir (platform kendi başına kuramaz; Workflow/Actions API'si ile kurulabilir: https://www.zoho.com/crm/developer/docs/api/v8/config-workflow.html, ayrıntı **doğrulanmadı**).

### a3. Öneri (ADR girdisi, karar değil)
Birincil: Notifications API (`Leads.edit`, `Contacts.edit`, `notify_on_related_action: false`) + bildirimde gelen ID için kaydı API ile çekip owner'ı doğrulama. İkincil/güvence: kanal yenileme işi ve periyodik mutabakat taraması. Workflow+Webhook yalnızca yedek seçenek. Bu öneri a1'deki "doğrulanamadı" kalemleri sandbox'ta test edilmeden kesinleşmez.

## b) Zoho CRM Widget

- Widget türleri/yerleşimleri: Web Tab, Custom Button, Custom Related List, Dashboard, Wizard, Signal, Settings, Blueprint. **Doğrulandı** (https://www.zoho.com/crm/developer/docs/widgets/ ve Kaizen #147: https://help.zoho.com/portal/en/community/topic/kaizen-147-frequently-asked-questions-on-zoho-crm-widgets). "Detail Page widget" adlı ayrı bir tür resmî sayfada geçmiyor; detay sayfasında widget'a Related List veya Button ile ulaşılır (**kısmen**).
- Edition: Professional, Enterprise, Ultimate; Developer Permissions profil yetkisi gerekli; Enterprise/Ultimate'te en çok 200 widget. Free/Standard/deneme için bu sayfa bilgi vermiyor; deneme sürümü uygunluğu **doğrulanamadı**. **Doğrulandı** (widgets ana sayfası).
- Dosya sınırı: 250 dosya, 25 MB toplam, dosya başı 5 MB. **Doğrulandı** (Kaizen #147).
- SDK: `https://live.zwidgets.com/js-sdk/1.2/ZohoEmbededAppSDK.min.js` (Kaizen #147; topluluk yazıları 1.4 sürümünü de gösteriyor). Mevcut sürüm: **doğrulanamadı**; faz0 belgesindeki 1.2 ile uyumlu, ama 1.4 kontrol edilmeli.
- Başlatma: önce `ZOHO.embeddedApp.on("PageLoad", fn)`, sonra `ZOHO.embeddedApp.init()`. **Doğrulandı** (https://www.zoho.com/crm/developer/docs/widgets/create-widget.html).
- Mevcut kullanıcı: `ZOHO.CRM.CONFIG.getCurrentUser()` ad, ID, rol, profil döner. **Doğrulandı** (create-widget sayfası). `users[0].email` kullanımı topluluk örneği (**kısmen**).
- Kayıt bilgisi: `PageLoad` verisinde `Entity` ve `EntityId` (topluluk yanıtları). Resmî sayfa payload alanlarını belgelemiyor. **Kısmen.** İstemci tarafı veri olduğundan sunucuda doğrulanmadan güvenilmez (AGENTS.md kural 4).
- Harici barındırma: widget "External" olarak barındırılabilir (Base URL girilir); zip ile dahili barındırma da var. **Doğrulandı** (create-widget). Üretimde harici URL'nin HTTPS ve ek gereksinimleri: **doğrulanamadı**.
- Connection: `ZOHO.CRM.CONNECTION.invoke("bağlantı_adı", {url, method, ...})` ile üçüncü taraf çağrısı Zoho üzerinden yapılır; SDK referansı help.zwidgets.com ve zohocrm.dev'de. **Kısmen** (yalnızca arama sonucu; sayfa içeriği okunmadı). Connection'ın bizim sunucumuza kullanıcı kimliğini taşıyıp taşımadığı: **doğrulanamadı**.
- Sunucu tarafı kimlik doğrulama için Zoho'nun önerdiği yöntem: resmî bir "widget -> harici sunucu kimlik kanıtı" (JWT/imzalı kullanıcı bağlamı) dokümanı **bulunamadı**. Çıkarım (kanıtsız): widget iframe'i kendi sunucumuza `getCurrentUser` verisini düz gönderirse sahtelenebilir. Sunucunun, kendi OAuth token'ıyla Zoho API'den (`/crm/v8/users?type=CurrentUser` benzeri değil; bizim token'ımızla `Users` ve kayıt çekme) kullanıcı ve kayıt sahipliğini doğrulaması ya da Connection üzerinden Zoho'nun kendi çağrısını kanıt olarak kullanması gerekir. Hangisinin mümkün olduğu sandbox'ta denenmeli.
- Üçüncü taraf çerez: Zoho widget'ına özgü resmî bir çerez/iframe kısıtı sayfası **bulunamadı**. Genel olarak tarayıcılar (Safari, Chrome gizli mod) çapraz site çerezlerini engeller (Zoho Learn: https://help.zoho.com/portal/en/kb/zoho-learn/general-section/admin-settings/articles/managing-third-party-cookies, **kısmen**). Tasarım çıkarımı: oturum için çerezle değil, kısa ömürlü bearer token (bellekte) kullan; `SameSite=None; Secure` yalnızca yedek.
- `frame-ancestors`/CSP: Zoho'nun hangi origin'lerle iframe açtığı (`*.zoho.com`, `*.zoho.eu`, `crm.zoho.*` vb.) resmî olarak **doğrulanamadı**. Widget sunucusunun `Content-Security-Policy: frame-ancestors` değeri, hesap veri merkezinin CRM etki alanlarını içermeli; kesin liste sandbox'ta DevTools ile görülerek belgelenmeli.

## c) Leads ve Contacts: silme, birleştirme, dönüştürme

- Merge: `POST /crm/v8/{modül}/{master_id}/actions/merge`; master ID'si hayatta kalır, yinelenen (en çok 2) kayıtlar silinir. Modüller: Leads, Contacts, Accounts, Potentials, Vendors, özel modüller. 1000'den fazla ilişkili kaydı olan child için iş zamanlanır (`job_id`). **Doğrulandı** (https://www.zoho.com/crm/developer/docs/api/v8/merge-records.html). Merge'in Notifications API'de hangi event'i (delete mi, edit mi) ürettiği: **doğrulanamadı**. Tasarım: silinen child ID'leri sohbet-kayıt bağında "çözülemiyor" olarak ele alınmalı, merge sonrası master'a yönlendirme için mutabakat/API cevabı yetmez; bu yüzden insan onaylı yeniden bağlama akışı gerekebilir.
- Silinen kayıtlar: `GET /crm/v8/{modül}/deleted?type=all|recycle|permanent`; alanlar `id`, `display_name`, `type`, `deleted_by`, `created_by`, `deleted_time`. Geri dönüşüm kutusunda 60 gün, kalıcı silinenler için 120 güne kadar sorgulanır. **Doğrulandı** (https://www.zoho.com/crm/developer/docs/api/v8/get-deleted-records.html). Silmeyi push olarak almak: `Leads.delete` event'i bildirimde tanımlı (a1), davranışı sandbox'ta **doğrulanmalı**.
- Dönüştürme: Convert Lead yanıtı `Contacts`, `Accounts`, (varsa) `Deals` için yeni ID'ler döner; mevcut Contact/Account verilirse onların ID'leri döner. Yani Lead ID'si ile Contact ID'si **farklıdır** (yeni Contact için). **Doğrulandı** (https://www.zoho.com/crm/developer/docs/api/v8/convert-lead.html; Kaizen #137: https://help.zoho.com/portal/en/community/topic/kaizen-137-lead-conversion-using-zoho-crm-apis).
- Aynı lead tekrar dönüştürülürse `ID_ALREADY_CONVERTED`. **Doğrulandı** (Kaizen #137).
- Dönüşüm sonrası Lead kaydı: yardım SSS'ine göre dönüşen lead'ler "Converted Leads" görünümüne taşınır, lead detayı görüntülenemez, geri alınamaz (**kısmen**, arama özeti: https://help.zoho.com/portal/en/kb/crm/faqs/sales-force-automation/lead-management/articles/faqs-on-leads-management). Lead ID'sinin API'den hâlâ okunup okunamadığı ve Lead ile Contact arasındaki eşlemenin API'de nasıl alınacağı: **doğrulanamadı**. Yedekte `ConvertedLeadRecords` dosyasında eşleme var (yalnızca topluluk bildirimi).
- Dönüşümün bildirimi: resmî sayfa bu eylemin Notifications API'de hangi event'leri ürettiğini (Leads.delete/edit, Contacts.create) söylemiyor: **doğrulanamadı**. Dönüşümde `notify_lead_owner`/`notify_new_entity_owner` yalnızca e-posta bildirimidir (varsayılan false). Tasarım: kaynak olarak Convert Lead API çağrısının yanıtı yalnızca bizim kendi çağrılarımız için yeterli; Zoho arayüzünden yapılan dönüşümler için mutabakat taraması ve `Contacts.create` + Lead silinme/değişim eşlemesi sandbox'ta test edilmeli.

## d) API sınırları

- Kredi (24 saatlik pencere): Free 5.000; Standard 50.000 + kullanıcı×250 (üst sınır 100.000); Professional 50.000 + kullanıcı×500 (üst 3.000.000); Enterprise 50.000 + kullanıcı×1.000 (üst 5.000.000); Ultimate 50.000 + kullanıcı×2.000 (üst sınır yok). **Doğrulandı** (https://www.zoho.com/crm/developer/docs/api/v8/api-limits.html).
- Eşzamanlılık (kuruluş ve uygulama başına): Free 5, Standard 10, Professional 15, Enterprise 20, Ultimate 25; dakikalık ayrı limit yok. **Doğrulandı** (aynı URL).
- Maliyetler: Get Users 1 kredi; kayıt yazma 10 kayıt başına 1; Convert Lead 5; Merge Records 50; Get Deleted Records 2; COQL 1-3. **Doğrulandı** (aynı URL).
- Notifications API için ayrı kredi/hız limiti, Enable çağrısının maliyeti ve gelen callback'in kredi tüketimi: **doğrulanamadı** (api-limits sayfasında yok).
- Deneme/ücretsiz sürümde Notifications API ve widget kullanılabilirliği: **doğrulanamadı** (widget için Professional+ doğrulandı).

## e) Veri merkezi, hesap ve API alan adları

- Zoho'nun listelediği veri merkezleri: ABD, Kanada, Hindistan, Singapur, Birleşik Krallık, İrlanda, Hollanda, Avustralya, Çin, Japonya, Suudi Arabistan, BAE. **Türkiye listede yok**, hizmet verilen konum olarak da geçmiyor. **Doğrulandı** (https://zoho.com/know-your-datacenter.html).
- Hesap kayıt sırasında seçilen ülkeye göre veri merkezine atanır. **Doğrulandı** (aynı URL). Türk bir müşterinin hangi veri merkezine düştüğü (ülke seçimi/EU): **doğrulanamadı**.
- OAuth ve API alan adları: EU için `https://accounts.zoho.eu` ve `https://www.zohoapis.eu`, ABD için `https://accounts.zoho.com`, Çin için `https://accounts.zoho.com.cn` / `https://www.zohoapis.com.cn` (https://www.zoho.com/crm/developer/docs/api/v8/multi-dc.html, **kısmen**, özet diğer DC'ler için API alan adını vermedi). Hindistan `.in`, Avustralya `.com.au`, Japonya `.jp`, Kanada `.zohocloud.ca` hesap alanları aynı sayfada geçti. İsteklerde sabit alan adı kullanma; token yanıtındaki `api_domain` esas alınmalı, ama bu alanın token yanıtında geldiği bu çalışmada okunan sayfada **doğrulanamadı**.
- Erişim token'ı 1 saat geçerli; refresh token kullanıcı iptal edene kadar. **Doğrulandı** (https://www.zoho.com/crm/developer/docs/api/v8/oauth-overview.html).
- Müşteri verisi AB'de mi: Türkiye hesabının EU DC'de olacağı varsayımı resmî olarak **doğrulanamadı**; KVKK/yurt dışı aktarım yorumu hukuk teyidi gerektirir.

## Ürün sahibine açık sorular

1. Hedef müşterinin Zoho CRM edition'ı nedir (Free/Standard/Professional+)? Widget ve (muhtemelen) birçok API özelliği Professional+ gerektirir; Standard ve altında widget yok.
2. Müşteri hesabı hangi veri merkezinde (US/EU/diğer)? Tek DC mi, çok DC mi desteklenecek?
3. Sandbox veya deneme hesabı sağlanabilir mi? Doğrulanamayan kalemler (owner'ın `affected_fields`'ta gelmesi, merge/convert event'leri, `operation` değerleri, frame-ancestors listesi, widget'tan sunucuya kimlik kanıtı) yalnızca canlı olmayan bir sandbox'ta test edilerek kapanır; kural 7 uyarınca canlı hesap kullanılmayacak, onay verilir mi?
4. Mutabakat taraması ve kanal yenileme işi (kapanma boşluğu için) kabul edilebilir mi, yoksa "anlık owner" zorunlu mu? Kabul edilebilir gecikme (saniye/dakika) nedir?
5. Dönüşüm/birleştirme sonrası sohbetin yeni Contact kaydına otomatik mi yoksa insan onayıyla mı bağlanacağı (T-24 a)?
6. Zoho arayüzünde widget kullanmayan kullanıcı olacak mı? Widget kimlik kanıtının zayıf kalması durumunda platformda ayrı oturum açma kabul edilir mi?
7. Müşteri yöneticisi widget kurulumu (Developer Permissions, connection) ve gerekirse workflow kurulumunu üstlenir mi?
8. Veri merkezi Türkiye dışında kalacağı için KVKK/yurt dışı aktarım yorumu hukuk tarafından teyit edildi mi?
