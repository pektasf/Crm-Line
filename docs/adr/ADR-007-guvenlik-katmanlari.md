# ADR-007: Güvenlik katmanları (çok kiracılı), iç tehdit, operatör erişimi ve denetim zinciri
Durum: Taslak, **dördüncü revizyon (2026-12-06; K25/K26, security 2. tur N-bulguları, ADR-006 bölünmesi).** `security` yeniden incelemesi, hukuk teyidi ve insan onayı gerekli. Kod ve migration yazılmaz (kural 3, 5). Bağlı: K12–K27, ADR-002, ADR-006 (izinler, roller, takımlar, widget 11f), **ADR-006a (operatör, onaylar, custodian, kurtarma, break-glass, imha iptali)**, ADR-008, ADR-009, ADR-010 (QR, ingest 2.2), rapor v2.1 §13.5; `docs/inceleme/2026-12-06-adr-006-009-yeniden-inceleme.md`; T-27..T-30.

Etiketler: **[KARAR Kn]** ürün sahibi kararı. **[ÖNERİ]** onay bekler. **[AÇIK]** varsayım yapılmaz. **[doğrulanacak]** teyitsiz dış bilgi (kural 9). "Kapatıldı" **tasarım düzeyindedir**.

## Revizyon notu
| Kaynak | Değişiklik |
|---|---|
| ADR-006 bölünmesi | 7d/7f/11a–e/14c/3 atıfları 006a'ya; widget atfı ADR-006 §11f'e |
| N-5, ADR-010 2.2 | Ortak `izgi_ingest` yetkisi yok, program başına kısa ömürlü imzalı belirteç; **S6 ADR-010 2.2 ile kapandı, K28 ile onaylandı (2026-12-06)** |
| N-6 | K10 kapalı listesine "imha iptal talebi açma" (006a 14c) |
| K26-1, N-4 | K11 ADR-008 A-3.6 ile aynı; "depolama dolunca medya reddedilir" kalktı |
| K26-2/3, N-1 | Giriş (tenant, e-posta); alıcılar operatör teyidiyle sabit; kurtarılan CEO sahibi doğrulanır |
| N-16, K19, K25 | `messages.origin` yalnızca giden (ADR-008 0011); CRM onay kuyruğu yok; bayat "tek anahtar modeli" cümlesi düzeltildi; migration 0021–0025 çift tanımsız |

## Bağlam
Şirket hatlarındaki sohbetler (sağlık verisi, gruplar dahil, kalıcı) çok kiracılı platformda toplanır; CEO ve ekibin içerik yetkisi geniştir. Tek SQL enjeksiyonu yetki tablolarını yeniden yazabilir; audit zinciri ve QR sırları ek yüzeydir; SaaS tenantlar arası sızıntı ve operatör erişimini ekler. Tek katman yetmez.

## Katmanlar

**K0. DB rolleri, RLS, yetki tabloları, bağlam öncesi aramalar**
- Roller [ÖNERİ]: `izgi_migrator` (uygulama bağlanmaz), `izgi_app` (veri düzlemi), `izgi_authz` (yetki/kimlik değişimi, ayrı havuz), `izgi_lookup`, `izgi_audit_writer/reader`, `izgi_verifier` (salt okunur, bağımsız ortam), `izgi_ingest` (aşağıda). Hiçbirinde `BYPASSRLS`/superuser yok; roller bootstrap ile oluşur (ADR-002 §2).
- **`izgi_ingest` (N-5, ADR-010 2.2):** ortak/paylaşılan DB yetkisi **yoktur**; rol yalnızca **ingest uç noktasının** dar kimliğidir: ham olay tablosuna INSERT (SELECT/UPDATE/DELETE yok). WAHA programı DB/kuyruk kimliği taşımaz; program başına kısa ömürlü imzalı belirteçle (≤ 10 dk [ÖNERİ], `jti` ile iptal, tenant ve program kimliğine bağlı) olay gönderir. `organization_id` **yalnızca belirteçten** alınır, gövdedeki değer yok sayılır, uyuşmazlık reddedilir; program kapsamı dışı `channel_id` reddedilir; hat başına HMAC ayrıca geçerlidir. **K28:** `jti` istek bazlı tek kullanımlıktır (her istek yeni belirteç); tekrar gelen olaylar belirteçle değil idempotency anahtarı `(channel_id, channel_message_id)` ile elenir. Kabul edilen risk (ADR-010 2.2e): aynı şirketin programındaki hatlar arası izolasyon yok.
- **Tenant izolasyonu:** tüm tablolarda `organization_id`, `FORCE ROW LEVEL SECURITY`, bağlam işlem başına `SET LOCAL`, bağlamsız sorgu boş; havuzda sızma testi; arka plan işi bağlamsız başlamaz (T-29a).
- **`izgi_app` daraltma (K-3):** `users`'ta yalnızca zararsız kolonlara (son görülme) UPDATE; `status`, `email`, `zoho_user_id`, MFA, `recovery_restricted_until`, `role_assignments`, `roles`, izin tabloları, `admin_ceilings`, `chat_grants`, `channels` gizli alanları yalnızca SELECT. Yetki/MFA yalnızca `izgi_authz`'ın SECURITY DEFINER fonksiyonlarıyla değişir; her fonksiyon aynı transaction'da `authz_events` (INSERT-only) yazar, gerekiyorsa onay kaydını (006a 7d) doğrular. CI: `izgi_app` role_assignments'a yazamaz, MFA'yı kapatamaz, bağlamsız okuyamaz.
- **Bağlam öncesi aramalar (O-3, K26-2):** beş arama: giriş, davet belirteci, `widget_install_id`, Zoho bildirim bağlantı kimliği, webhook `phone_number_id`. **Giriş** şirket adresinden (alt alan/slug) tenantı çözer, hesap **(tenant, e-posta)** çiftiyle aranır; "bu e-posta hangi şirketlerde" sızmaz. Her arama ayrı, dar SECURITY DEFINER fonksiyondur (`izgi_lookup` sahip; sabit `search_path`; tek anahtarlı eşleşme), `organization_id` ve eşlenen kimlikten fazlasını döndürmez; belirteç özetle karşılaştırılır; yanıt/süre tekdüze; oran sınırlı, reddedilenler `audit_denied_logs`'a.
- **İmza sırrı:** her Zoho bildirim bağlantısı ve her hat için ayrı sır; tenantlar arası paylaşılmaz; DB'de yalnızca `secret_ref`; sabit zamanlı doğrulama. Meta uygulama sırrı platform başınaysa tenant ayrımı `phone_number_id` aramasından gelir, imza yalnızca "Meta'dan" kanıtıdır [doğrulanacak, ADR-003].
- **Kalan risk:** `izgi_authz`/`izgi_lookup` ele geçerse yetki yazılır/tenant haritası okunur. Önlem: dar fonksiyonlar, onay kaydı olmadan CEO/`grant.manage` değişimi reddi, DDL/DML denetimi (pgaudit **doğrulanacak**), alarm.

**K1. Kimlik ve oturum**
- MFA zorunlu; CEO/Admin için WebAuthn [K21] (ADR-006 10). Oturum süreleri ADR-006 10c; cihaza bağlı belirteç; step-up; rol/grant/MFA değişiminde anında iptal.
- **Giriş (K26-2):** her şirketin kendi adresi (alt alan/slug); giriş **(tenant, e-posta)** çiftiyle; tenantsız e-posta araması yok.
- **Davet:** yalnızca yetkisiz hesap açar; belirteç özeti, tek kullanımlık, 72 saat [ÖNERİ]; ikinci kanal kodu tüm rollerde (ADR-006 4); oran sınırı, sıçrama alarmı.
- **Kurtarma (006a 11b/c, K26-3):** bildirim alıcıları kayıt anında operatör teyidiyle sabit, değişimi yalnızca custodian M-of-N + 72 saat bekleme yapar; **kurtarılan/açılan CEO hesabının sahibi tenant dışı doğrulanır** (belge saklanmaz); hesap 72 saat içerik/dışa aktarma/gönderimden kısıtlı.
- **Widget:** Zoho kimliği sunucuda doğrulanır, belirteç ≤ 15 dk ve iptal edilebilir, `frame-ancestors` yalnızca Zoho alanları. **`content.view` yalnızca WebAuthn'li canlı oturuma cihaz bağıyla bağlı belirteçte ve Zoho kanıtı doğrulanınca** verilir; kanıt biçimi [doğrulanacak] iken içerik kapalı (**ADR-006 §11f**, ADR-008 **B-6**). Paylaşılan hesap yok.

**K2. Yetkilendirme:** ADR-006. Her istekte sunucuda (izin ∩ kapsam ∩ tenant), varsayılan ret, IDOR ve çapraz tenant testleri.

**K3. Veri koruma (K25; tek tanım ADR-009 A-2/A-3)**
- Gövde ve medya alan düzeyinde zarf şifreli: **tenant KEK (KMS/HSM) → sohbet başına tek DEK**, mesaj başına türetme yok. Sarılı DEK konumu, yedek penceresi, KEK sürümü, defter ve "en geç X gün" iddiası ADR-009 A-2, A-3, C-5, C-6'dadır. Kişi talebi = sohbet DEK imhası; şirket kapanışı = KEK imhası.
- **Çözme önce audit'e yazılır** (`access` zinciri); yazılamazsa çözülmez (fail-closed). Çözme yalnızca `packages/access` onayından sonra ayrı `crypto` modülünden; kimlik başına unwrap hız sınırı, toplu çözme alarmı. Çözülmüş içerik loga/kuyruğa/önbelleğe/Zoho'ya gitmez (K13).
- `content_hash` düz özet olmaz (ADR-009 A-4). Telefon/ad ve ADR-010 PII tabloları ADR-009 A-8'e göre şifreli + blind index (S5); Zoho'ya giden kopya imha kapsamı dışıdır.
- Ham payload sealed zarf, kısa TTL, epoch anahtarı imhasıyla biter (ADR-009 B-2, B-7). Loglarda içerik/telefon/token maskeli. Yedekler şifreli. Nesne yolları tenant önekli.

**K4. QR kanalı (K12–K14, K16, K18, K19, K23, K24)**
- **Tüm trafik yansır [K18]:** eşleşmesiz sohbetler ve **gruplar dahil** kalıcı saklanır; **Status alınmaz (K23)**. Şahsi konuşma yasağı politikadır (K14). **Telafi:** aydınlatma/onay kaydı hat bağlamadan önce (ADR-006 9c); "kısıtlı" işaretiyle filtre/gizleme, silinmez (ADR-006 9d); gruplar işaretli, Zoho'ya gitmez; erişim izin ∩ kapsam ∩ tenant; eşleşmesiz/kısıtlı erişim loglanır. **Hukuk teyidi:** m.6, çalışan izleme, grup üyesi üçüncü kişiler, aydınlatma, m.9, ilgili kişi hakları, saklama/imha (T-29b).
- **Oturum sırları:** bağlı cihaz anahtarları uygulama DB'sinde durmaz; ayrı gizli deposunda, hat/tenant başına ayrı anahtarla; okuma yalnızca ilgili worker kimliğine, her okuma audit; şüphede oturum sonlandırılıp yeniden eşleştirilir. WAHA oturum deposu şifrelemesi [doğrulanacak] (ADR-010 3.2).
- **Ingest (S6, ADR-010 2.2):** WAHA şirket başına tek program (K24-2); program DB'ye yazmaz, K0'daki belirteçli uç noktaya gönderir.
- **Bağlama/iptal (K23):** yönetici izin verirse kişi kendi hattını bağlar; QR taşıyıcı kimlik bilgisidir. `channel.link` step-up (WebAuthn) + aydınlatma kaydı; ana hatta ikinci kişi onayı [ÖNERİ]. QR yalnızca talebi başlatan oturumda, tek kullanımlık, TTL öneri 2 dk (yenileme **doğrulanacak**), ekran görüntüsü/log/depoya yazılmaz. `channel.revoke` bağlama onayından bağımsız, anında; bağlama/iptal audit'e ve CEO'lara bildirilir.
- **Kill switch:** `channel.revoke`/`manage`, platform kill switch'i ve otomatik duraklatma (hata, kopma, hız aşımı) hattı durdurur; durduran yeniden başlatamaz.
- **Telefondan yazılanlar:** yetki/hız sınırından geçmez. **`messages.origin ∈ platform|device|unknown` yalnızca giden mesajlar içindir; gelen mesajda NULL (tek tanım ADR-008 `0011`).** Telefon `device`: `sender_user_id` NULL, audit `actor_type=device`, sayaçlara dahil, arayüzde "cihazdan"; tanımsız `unknown` (alarm). Engellenemez, görünürlük sağlanır; yeni cihaz tespiti **doğrulanacak** (T-23).
- **Gönderim:** yetki + hız sınırı ve günlük tavan yetkiden bağımsız; yeni hatta ısınma; toplu/kampanya yok (K16); yeni numaraya ilk mesaj ayrı izin.
- **Kayıt seli (K19, K24-1, K26-1):** izgi'de CRM onay kuyruğu **yok**; onay/teyit/mükerrer Zoho'dadır. Lead isteği sınırı [ÖNERİ]: **hat başına günde 25, saatte 8; tenant başına günde 100**; idempotency `(organization_id, contact_id)`. Aşımda kayıt açma **bekler** (ADR-008 A-3.6); burada alarm ve sayaç. **Kayıt açma yalnızca hatta ilk kez yazan tekil sohbette**; grup ve geçmiş senkron Lead üretmez (O-9). Zoho'ya alan listesi **sabit**, değerler kaçışlı (ADR-008).
- QR kütüphaneleri sürüm sabitli, lisans/güvenlik taramalı, ayrı inceleme olmadan güncellenmez (T-23).

**K5. İç tehdit ve dışa aktarma**
- **`audit.view` içerik çözmez (O-7):** audit okuma redakte meta veridir; içerik yalnızca `content.view*` ve görüntüleme audit'iyle.
- Toplu dışa aktarma varsayılan yok: `data.export` + ikinci kişi onayı + gerekçe + log; çıktı imzalı, süreli, kullanıcıya bağlı; tek-CEO ve kurtarma sonrası 72 saatte kapalı (006a 11b). **İmha/saklama/hold** `data.erase`/`retention.manage`/`legal_hold.manage` izinlerinde, imha için tenant dışı 7 gün bekleme (006a 14c). Sızdırma kanallarında (dışa aktarma, kopyalama, yazdırma, medya indirme) yetki + log + filigran + oran sınırı; ekran fotoğrafı için caydırma.
- İçerik görüntülemeye hız sınırı ve anormallik alarmı (çok sohbet, saat dışı, sahibi olmadığı hat); CEO/Admin için de [ÖNERİ].
- **Filigran (onaylı):** görünür (kullanıcı + zaman) ve görünmez kullanıcıya özgü işaret; tek başına kanıt değil; medya filigranı **doğrulanacak**; ekran görüntüsü engeli yok (bilinçli); medya bağlantıları kısa ömürlü.
- Alarm alıcıları: tenant CEO'ları ve uyum kişisi (S3); CEO kendi eylemine alarm gelirse diğer CEO'lara; alarm/çapa ayarı iki CEO.

**K6. Denetim ve değişmezlik**
*Şema (taslak).* `audit_logs`'a `organization_id` (bileşik FK), `chain_id`, `seq` (`UNIQUE (organization_id, chain_id, seq)`), `actor_type` (`user|system|worker|zoho|device|operator|break_glass`), `source`, `reason`, `session_id`, `request_id`, `key_id`, `hash_version`. `metadata` içerik/telefon/token taşımaz (test).
- **Tenant başına zincir:** `authz` (yetki, onay, MFA, break-glass, çapa, imha, operatör/destek) ve `access` (içerik görüntüleme, gönderme, çözme); `platform` zinciri operatör eylemlerini taşır, tenant'a dokunan eylem tenant `authz` zincirine de yazılır.
- **Onay kanıtı (O-1):** 006a 7d onayları `approval_requests`'teki WebAuthn assertion, challenge ve `op_digest` ile `authz` zincirine yazılır; kanıt hash'i çapaya girer; onay başka işleme taşınamaz.
- **Kanonik serileştirme:** `row_hash = HMAC(key[key_id], hash_version ‖ organization_id ‖ chain_id ‖ seq ‖ önceki_hash ‖ kanonik_içerik)`; sabit alan sırası, UTF-8, UTC mikrosaniye, JSON kanonikleştirme (RFC 8785 benzeri, **doğrulanacak**); test vektörleri CI'da.
- **Fork önleme:** `audit_chain_heads` yazmada `FOR UPDATE`; `UNIQUE (…, prev_hash)`; yalnızca `izgi_audit_writer`. **Fail-closed:** audit aynı transaction'da; yazılamazsa eylem geri alınır. Reddedilenler `audit_denied_logs`'a (INSERT-only, oran sınırlı); yazım hatası işlemi durdurmaz ama alarm.
- **HMAC uygulama dışında:** KMS/HSM MAC veya ayrı imzalama servisi [doğrulanacak]; tenant başına türetilir. Uygulama ele geçse sahte yeni kayıt ekleyebilir ama **geçmişi sessizce yeniden yazamaz**.
- **Çapa / Merkle kökü:** zincir başları saatlik ve olay anında (CEO/Admin rolü, break-glass, MFA sıfırlama, çapa/alarm ayarı, **006a 7d onayları**, imha, kurtarma, hat bağlama/iptal) **Merkle kökü** olarak **HMAC'ten farklı asimetrik anahtarla** imzalanır (KMS/HSM); yazma-bir-kez depoya ve doğrulayıcıya gider.
- **Kim neyi doğrular (O-6):** **tenant satır HMAC'ini yeniden hesaplayamaz.** Tenant CEO/uyum kişisi kendi imzalı çapalarını **genel anahtarla**, kendi satırları için **Merkle kapsama kanıtını** ve `seq` sürekliliğini doğrular; başka tenant'ı göremez. Satır HMAC doğrulaması yalnızca bağımsız doğrulayıcıdadır (`platform.security`).
- **Bağımsız doğrulayıcı:** ayrı süreç/kimlik/hosting, salt okunur `izgi_verifier`, kendi çapa kopyası, ayrı dağıtım hattı. Kopma, atlanan `seq`, çapa uyuşmazlığı, imza hatasında platform güvenliğine ve tenantın CEO'larına alarm. Aynı kurumda kalırsa bağımsızlık kurumsaldır (S2). **Rotasyon:** yıllık ve şüphede; eski anahtarlar yalnızca doğrulama; geri yüklemede çapa doğrulama tatbikatı.

**K7. Uygulama ve ağ**
- Webhook: imza, tekrar koruması, hız sınırı (ADR-003); dış çağrılar host allowlist, yönlendirme yok; imzasız gövde kalıcı yazılmaz. **QR ingest ucu:** belirteç doğrulama, `jti` iptali, boyut/oran sınırı (K0). **Zoho bildirim ucu:** tenant'a özel opak kimlik, sabit zamanlı token, oran/boyut sınırı; bildirim yalnızca tek "pull" işi üretir (O-10).
- **Kayıt/davet e-postası kötüye kullanımı (O-11):** kayıtta e-posta/alan doğrulaması ve oran sınırı; **sabit şablon**; davet eden ve tenant başına alıcı/gün sınırı, sıçrama alarmı.
- CSP, `nosniff`, güvenli `Content-Disposition`, SSRF/girdi doğrulama, ASVS testi. Repo ve ajanlara gizli verilmez (kural 7, 8), CI sır taraması (D-3).

**K8. İzleme ve olay müdahale**
- Ayrı değiştirilemez güvenlik olayı akışı; alarm: yetki değişikliği, kendine yetki verme, break-glass/destek, MFA sıfırlama, dondurma, onaylayıcı ekleme, bildirim alıcısı değişimi, imha iptal talebi, hat bağlama/kopma/iptal, cihazdan gönderim artışı, zincir bozulması, çapa gecikmesi, anormal içerik erişimi, toplu çözme, çapraz tenant ret sıçraması, toplu owner ataması, kota aşımı.
- KVKK ihlal bildirimi (süre hukukla teyit; "72 saat" **doğrulanacak**): tenant (sorumlu) bildirir, platform (işleyen) tenanta gecikmeden bildirir. Runbook, sızma/yedek tatbikatı pilot öncesi.

**K9. Geliştirme ve ajan güvenliği:** kritik alanda insan incelemesi, yazan ≠ denetleyen, ajanlara canlı hesap/anahtar yok.

**K10. Operatör erişimi ve break-glass (006a §3, §11a–e)**
- **İlke [K17]:** operatör içeriği göremez. (i) tenant KEK'i yalnızca uygulama iş yükü kimliğine unwrap izni verir; (ii) operatör DB kimliği tenant bağlamsız satır görmez; (iii) üretim DB'ye doğrudan operatör oturumu yok; (iv) imzalı sürüm, iki kişili dağıtım, değişmez imaj; (v) operatör arayüzünde içerik alanı yok. **Dürüst sınır:** dağıtım yetkisi içeriğe giden kod yazabilir; tam engel BYOK/HYOK [AÇIK, 006a S6].
- **Operatör kapalı listesi (006a 3c):** tenant yaşam döngüsü (kapatma yalnızca CEO talebi + 7d), altyapı bakımı, kill switch (yalnızca durdurur), meta veri/sayaç, bağımsız audit doğrulaması, tenant dışı kimlik doğrulaması ve bildirim alıcısı teyidi, **imha iptal talebi açma (006a 14c, N-6)**. Bunlarda operatör onaylayıcı sayılmaz. **İmha iptal talebi:** operatör yalnızca `erasure_cancel_requests` kaydı **açar**; iptali **bir custodian veya talebi açandan farklı ikinci operatör KMS silme planlama penceresinde** uygular, en çok **7 gün** [ÖNERİ]; pencere bitince iptal edilemez. Operatör imhayı başlatamaz/onaylayamaz. **Operatörün KMS yönetim izni yoktur, bu madde onu vermez:** iptal, KMS politikası/principal değiştirmeden yalnızca planlanmış silmeyi iptal eden dar işlevle yürür; bu işlevin dar izinle ayrılabilirliği [doğrulanacak]. İşlem tenant zincirine ve bağımsız kanala yazılır; yinelenen talep alarm.
- **Break-glass izin izin (kapalı liste, O-5):** (a) CEO kurtarma: `breakglass.ceo_factor_reset`, `ceo_account_create`, `ceo_freeze`, `ceo_credentials_renew`. (b) altyapı: `breakglass.channels_pause_all`, `breakglass.key_rotate` (rotasyonu **başlatır**, politika değiştirmez), `breakglass.service_restore`. **Yasak (her kapsamda):** içerik/sohbet erişimi, yetki verme (CEO kurtarma dışı), gönderme, dışa aktarma, KEK unwrap, **KMS anahtar politikası değişimi, unwrap/decrypt izni verme, yeni KMS principal ekleme**, audit/çapa ayarı değişimi. Oturumda yalnızca `breakglass.*`; KMS yasakları politika ile zorlar.
- **Onaylayanlar:** (a) tenantın custodian'ları M-of-N (006a 7f; tenant dışı doğrulanmış, yaşlanmış, ayrı WebAuthn kimliği), her onay `approval_requests` kanıtıyla; ek olarak iki farklı operatör. **Bildirim alıcıları (K26-3, 006a 7g) operatör teyidiyle sabit; değişimi yalnızca custodian M-of-N + 72 saat bekleme yapar**; CEO/Admin/operatör tek başına değiştiremez. **Kurtarılan/açılan CEO hesabının sahibi tenant dışı doğrulanır** (belge saklanmaz). (b) için iki farklı `platform.*` kimliği ve tenantlara bildirim. Kimlik, zaman ve pay iki tarafın zincirine yazılır.
- **Kod ve iptal:** onaylardan sonra tenant, işlev kümesi ve istekçiye bağlı tek kullanımlık ≥ 128 bit kod (özeti saklanır, bant dışı, ≤ 15 dk; ikinci kullanım alarm + iptal); oturum ≤ 1 saat. **Anında iptal:** herhangi bir onaylayan, tenant CEO'su veya `platform.security` (`token_version` + KMS izni, önbellek ≤ 5 sn).
- **Sonrası:** break-glass çapayı tetikler; kurtarılan hesabın faktörleri/payları yenilenir; **kurtarılan CEO 72 saat içerik/dışa aktarma/gönderim kapalı** (006a 11b); tenant rapor alır. Destek erişimi: tenantın açtığı süreli, içeriksiz (006a 3d).

**K11. Kotalar (O-4, K26-1; ADR-008 A-3.6, ADR-009 A-10, ADR-010 5.2 ile aynı kural)**
Tenant, hat ve **kişi/sohbet** başına [ÖNERİ, paket/boyuta göre, K22]: (i) **giriş trafiği** (olay/sn, bayt/gün; webhook ve QR ingest) ve kişi/sohbet başına gelen **hız ve boyut tavanı**; (ii) **depolama** (paket sınırı, %80 uyarı); (iii) **KMS bütçeleri okuma (unwrap) ve yazma (şifreleme) için ayrı**, DEK önbelleği kısa TTL. **Aşımda:** kuyruk ayrımı/geri basınç, otomatik kısıtlama, alarm. **Gelen mesaj metni düşürülmez (K18); yalnızca medya indirme ertelenir** (meta veri iskeleti kalır). **Lead/kayıt açma kotası dolunca kayıt açma bekler**, sohbet görünür kalır, elle serbest bırakma yoktur (ADR-008 A-3.6). Kota değişimi `system.manage` + step-up; Lead sınırı yükseltme CEO + step-up (006a 7d). Depolama paket sınırı dolunca ek davranış [AÇIK, S7].

## Alternatifler
Satır değişmezliği tetikleyicisi imhayı (`legal_erase`) imkânsızlaştırır (ADR-002 §5). Reddedilenler: aynı anahtarla HMAC çapa imzası; tek paylaşımlı zincir; operatöre içerik break-glass'ı (K17); eşleşmesiz trafiğe şifreli karantina (K18); ortak `izgi_ingest` rolü/geniş DB yetkisi (ADR-010 2.2); operatöre KMS yönetim izni (imha iptali için bile); tenant'a HMAC anahtarı vermek; kotada mesaj metnini düşürmek; izgi'de CRM onay kuyruğu (K19).

## Riskler
- Hukuk (K7, K14, K18, T-29b); anahtar aracı, Türkiye hosting (K9) ve TSA seçilmeden K0/K3/K6/K10 uygulanamaz; KMS erişilemezse içerik çözülemez (fail-closed), kurtarma prosedürü şart.
- **Sohbet DEK deposu ve imha defteri yüksek değerli hedeftir (ADR-009 A-2 sadeleşmiş model):** sarılı blob yedekte/WAL'da da bulunur, KEK sürümü yaşadığı sürece açılır (A-2d); güvence defter + eski KEK sürümünün zamanla yok edilmesidir ("en geç X gün"). Defter erişimi/yedeği ayrı incelenir.
- **Bağlam öncesi fonksiyonlar** tenant haritasını sızdırabilir; (tenant, e-posta) girişi, tekdüze yanıt ve oran sınırı gerekir. **Ingest:** şirket içi hatlar arası izolasyon yok; program belirteci sızarsa ≤ 10 dk o şirkette sahte olay yazılabilir.
- **İmha iptal yetkisi** meşru imhayı geciktirebilir; custodian/operatör ikilisi baskı altında iptal edebilir; 7 gün sınırı ve zincir kaydı azaltır.
- **Merkle/çapa:** tenant satır HMAC'ini doğrulayamaz; güven imzalı çapaya ve doğrulayıcıya dayanır. **Kota** meşru tenant'ı geciktirir (metin düşmez, medya/kayıt açma gecikir). `izgi_authz`, `izgi_lookup`, ingest ucu, imzalama servisi, break-glass yolu yüksek değerli hedeflerdir. Eşikler öneridir.

## Açık sorular (ürün sahibi; varsayım yapılmaz)
- **S1** Hosting ve anahtar yönetimi (KMS/HSM, WORM depo, TSA); BYOK/HYOK (006a S6). KEK silme bekleme/geri alma ve yedek penceresi (ADR-009 Açık 4, 12).
- **S2** Bağımsız doğrulayıcı işletmesi; tenant "uyum kişisi"; tenant dışı doğrulama yöntemi (006a S2).
- **S3** Çapa sıklığı (öneri saatlik + olay), alarm alıcıları; `channel.link` ikinci kişi onayı.
- **S4** Lead sınırı değerleri (öneri 25/8/100); saklama/imha ve grup üyesi politikası (hukuk; ADR-009 Açık 2, 5). Aşım davranışı ADR-008 A-3.6 ile kararlı.
- **S5** Telefon/ad şifreleme kapsamı: ADR-009 A-8 (ADR-010 dahil) önerilir, onay bekler.
- **S6** **ADR-010 §2.2 ile kapandı, K28 ile onaylandı (2026-12-06, ürün sahibi).** WAHA yönetim API'si oturum başına yetki [doğrulanacak].
- **S7** Kota değerleri; depolama paket sınırı dolunca ek davranış (metin düşmez, K26-1).
- **Doğrulanacak:** KMS/HSM MAC ve asimetrik imza, KMS planlanmış silmeyi iptal işlevinin dar izni, TSA, pgaudit, JSON kanonikleştirme, WhatsApp QR yenileme, bağlı cihaz denetimi, medya filigran, KVKK ihlal süresi, Meta imza sırrı kapsamı.

## Etkilenen dosyalar ve tablolar (yazılmadı)
Belge: ADR-002 (roller, RLS, zincir, `izgi_lookup`), ADR-006, ADR-006a (3c/14c'deki "ADR-007'ye eklenecek" notu karşılandı), ADR-008, ADR-009, ADR-010; `karar-kaydi.md` K8 notu; `takip.md` T-27..T-30; `openapi.yaml` (ingest, ilgili fazda).
Taslak migration (**yazılmadı**, insan onayı sonrası; ADR-008 0005–0011, ADR-009 0012–0016, ADR-006 0017–0020 (0019 006a'da), **ADR-007 0021–0025**, ADR-010 0026–0031). **Burada tanımlanmayanlar (çift tanım yok):** `messages.origin`, `chat_kind`, Lead sayaç/idempotency (ADR-008 `0011`); `tenant_keks`, `data_keys`, `tenant_ingest_quotas` (ADR-009 `0015`); `approval_requests`, `custodians`, `notification_recipients`, `erasure_cancel_requests` (006a `0019`); ingest belirteç kaydı `jti` (ADR-010 `0031`); `zoho_connections.secret_ref` (ADR-008 `0009`).
- `0021_db_roles_grants_authz_events`: kolon düzeyi GRANT/REVOKE (`izgi_app` daraltma), `BYPASSRLS`'siz roller, `FORCE RLS`, `authz_events` (INSERT-only), SECURITY DEFINER iskeleti.
- `0022_audit_chain_columns`: `audit_logs` yeni alanlar, `audit_chain_heads`, `audit_denied_logs`, `audit_anchors` (Merkle kökü, imza), benzersizlik kısıtları.
- `0023_qr_secrets_and_ingest`: `channel_secrets` (`secret_ref`), `channel_link_sessions`, `device_ingest_events` (ham olay; yalnızca ingest ucunun dar rolüyle INSERT; ortak `izgi_ingest` yetkisi yok).
- `0024_operator_breakglass`: `breakglass_codes`, `breakglass_permissions`, `operator_events` (imha iptal talebi eylemi dahil).
- `0025_precontext_lookups_quotas`: beş `lookup_*` SECURITY DEFINER fonksiyonu (giriş: tenant adresi/slug + e-posta) + `izgi_lookup`; KMS okuma/yazma bütçesi ve depolama uyarı sayaçları (tablo adı sözlükte netleşir).
