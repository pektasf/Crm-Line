# ADR-007: Güvenlik katmanları (çok kiracılı), iç tehdit, operatör erişimi ve denetim zinciri
Durum: Taslak, **üçüncü revizyon (2026-12-06; T-30 güvenlik bulguları, K19 sadeleştirme, K23, K24)**. `security` yeniden incelemesi, hukuk teyidi ve insan onayı gerekli. Kod ve migration yazılmaz (kural 3, 5). Bağlı: K12–K24, ADR-002, ADR-006 (kim neyi yapar), ADR-008, ADR-009, ADR-010 (QR mimarisi), rapor v2.1 §13.5; `docs/inceleme/2026-12-06-adr-006-009-yeniden-inceleme.md`; takip T-27..T-30.

Etiketler: **[KARAR Kn]** ürün sahibi kararı. **[ÖNERİ]** onay bekler (sayılar pilotta ayarlanır). **[AÇIK]** varsayım yapılmaz. **[doğrulanacak]** resmî kaynakla teyit edilmemiş dış bilgi (kural 9). "Kapatıldı" ifadeleri **tasarım düzeyindedir**.

## Revizyon notu
| Kaynak | Değişiklik | Durum |
|---|---|---|
| security O-3, O-4 | K0 bağlam öncesi arama fonksiyonları + imza sırrı kapsamı; K11 giriş/depolama/KMS kotası | Tasarım |
| security Y-4 | K3 tek anahtar modeli (DEK DB dışı, imha defteri DB dışı); ADR-009 hizalanır | Tasarım; ADR-009 bekler |
| security O-1, O-6 | K6 onay kanıtı çapaya; "tenant doğrulayabilir" iddiası HMAC ile tutarlı daraltıldı (asimetrik çapa/Merkle) | Tasarım |
| security O-5, O-7 | K10 break-glass (b) izin izin, KMS politika/unwrap yasağı; K5 `audit.view` içerik çözmez | Tasarım |
| security O-8, O-11 | K5/K7: veri hakları izinleri, imha bekleme; kayıt/davet kötüye kullanımı | Tasarım; hukuk |
| security K-1, K-2 | K10 custodian kimliği/kurtarma kısıtı ADR-006 7, 11 ile hizalı | Tasarım |
| K19, K24 | K4: izgi'de onay kuyruğu yok; Lead sınırı [ÖNERİ]; grup/geçmiş kayıt açmaz | Kararlı |
| Tutarlılık | Migration 0021–0025; `messages.origin` platform\|device\|unknown; widget atfı ADR-008 **B-6** | Düzeltildi |

## Bağlam
Şirket hatlarındaki sohbetler (sağlık verisi, gruplar dahil, kalıcı) çok kiracılı platformda toplanır; CEO ve ekibin içerik yetkisi geniştir. Veri düzlemindeki tek SQL enjeksiyonu yetki tablolarını yeniden yazabilir; audit zinciri ve QR sırları ek yüzeydir; SaaS tenantlar arası sızıntı ve operatör erişimini ekler. Tek katman riski taşıyamaz.

## Katmanlar

**K0. DB rolleri, RLS, yetki tablolarının korunması, bağlam öncesi aramalar**
- Roller [ÖNERİ]: `izgi_migrator` (uygulama bağlanmaz), `izgi_app` (veri düzlemi), `izgi_authz` (yetki/kimlik değişimi, ayrı havuz), `izgi_lookup` (aşağıda), `izgi_audit_writer/reader`, `izgi_verifier` (salt okunur, bağımsız ortam), `izgi_ingest` (QR worker, K4). Hiçbirinde `BYPASSRLS`/superuser yok; roller bootstrap ile oluşur (ADR-002 §2).
- **Tenant izolasyonu:** tüm tablolarda `organization_id`, `FORCE ROW LEVEL SECURITY`, bağlam işlem başına `SET LOCAL`, bağlamsız sorgu boş; havuzda sızma testi; arka plan işi bağlamsız başlamaz (T-29a).
- **`izgi_app` daraltma (K-3):** geniş UPDATE yeni migration ile kalkar. `izgi_app` `users`'ta yalnızca zararsız kolonlara (son görülme) UPDATE; `status`, `email`, `zoho_user_id`, MFA, `role_assignments`, `roles`, izin tabloları, `admin_ceilings`, `chat_grants`, `channels` gizli alanları yalnızca SELECT. Yetki/MFA yalnızca `izgi_authz`'ın SECURITY DEFINER fonksiyonlarıyla (davet kabul, faktör, rol, askı, dondurma) değişir; her fonksiyon aynı transaction'da `authz_events` (INSERT-only) ve gerekiyorsa onay kaydını (ADR-006 7d) doğrulayıp yazar. CI: izgi_app role_assignments'a yazamaz, MFA'yı kapatamaz, bağlamsız okuyamaz.
- **Bağlam öncesi aramalar (O-3):** tenant belli olmadan beş arama gerekir: giriş (e-posta→hesap), davet belirteci, `widget_install_id`, Zoho bildirim bağlantı kimliği, webhook `phone_number_id`. Her biri **ayrı, dar SECURITY DEFINER fonksiyondur** (`izgi_lookup` sahip; sabit `search_path`; tek anahtarlı eşleşme, serbest sorgu yok), `organization_id` ve eşlenen kimlikten fazlasını döndürmez; belirteç/bağlantı kimliği özeti ile karşılaştırılır; yanıt ve süre tekdüzedir (numaralandırma yok); oran sınırlı, reddedilenler `audit_denied_logs`'a. Sonuçla tenant bağlamı kurulur, sonra RLS'li normal yol. `izgi_app`'e bu tablolar için geniş SELECT verilmez.
- **İmza sırrı kapsamı:** her Zoho bildirim bağlantısı ve (mümkünse) her hat için ayrı sır; tenantlar arası paylaşılmaz; DB'de yalnızca `secret_ref`; doğrulama sabit zamanlı, sır bağlantıya özgü. Meta uygulama sırrı platform uygulaması başınaysa tenant ayrımı `phone_number_id` aramasından gelir ve imza yalnızca "Meta'dan" kanıtıdır [doğrulanacak, ADR-003]. İmza doğrulanmadan tenant bağlamında yazma yok.
- **Kalan risk:** `izgi_authz`/`izgi_lookup` yolu ele geçerse yetki yazılabilir/tenant haritası okunur. Önlem: dar parametreli fonksiyonlar, onay kaydı olmadan CEO/`grant.manage` değişimi reddi, DDL/DML denetimi (pgaudit veya eşdeğeri **doğrulanacak**), alarm. Audit okuma kaydı ayrı akışa yazılır (D-4).

**K1. Kimlik ve oturum**
- MFA zorunlu; CEO/Admin için WebAuthn [KARAR K21] (ADR-006 10). Oturum süreleri ADR-006 10c; cihaza bağlı belirteç; step-up; rol/grant/MFA değişiminde anında iptal.
- **Davet:** yalnızca yetkisiz hesap açar; belirteç özeti, tek kullanımlık, 72 saat [ÖNERİ]; ikinci kanal kodu tüm rollerde (ADR-006 4); gönderime oran sınırı, sıçrama alarmı.
- **Widget:** Zoho kimliği sunucuda doğrulanır, belirteç ≤ 15 dk ve iptal edilebilir, `frame-ancestors` yalnızca Zoho alanları. **`content.view` yalnızca WebAuthn'li canlı platform oturumuna cihaz bağıyla bağlı belirteçte ve Zoho kanıtı doğrulanınca** verilir; kanıt biçimi [doğrulanacak] iken içerik kapalı (ADR-006 11e, ADR-008 **B-6**). Paylaşılan hesap yok.

**K2. Yetkilendirme:** ADR-006. Her istekte sunucuda (izin ∩ kapsam ∩ tenant), varsayılan ret, IDOR ve çapraz tenant testleri.

**K3. Veri koruma (tek anahtar modeli, K24-4)**
- `messages.content` ve medya alan düzeyinde **zarf şifreli** (ADR-009): **tenant başına KEK** (KMS/HSM veya gizli yöneticisi, uygulama ortamı dışında) → DEK. DEK kapsamı ADR-009'dadır (kişi/kayıt, hastasız sohbette sohbet); kapsam yazarken sabittir, kayıt bağı sonradan kurulunca değişmez (sonuç ADR-009 [AÇIK]). Tenant KEK'i başka tenant'ı açmaz; KEK imhası tenant verisini okunamaz kılar.
- **Tek model:** sarılı DEK **veritabanında ve yedeğinde/WAL'da bulunmaz**; anahtar deposunda (KMS/gizli yönetici) durur, DB'de yalnızca `key_ref` işaretçisi. **İmha defteri** (`destroyed` kayıtları) de DB dışındadır: yazma-bir-kez, tenant `authz` çapasına bağlı; DB geri yüklenince defter yeniden uygulanır. İmhanın kanıtı KMS silme olayı + defter + çözme-başarısızlığı testidir (ADR-009 C). ADR-009 A-2/A-9/C-5 bu modele hizalanır.
- **Çözme önce audit'e yazılır:** unwrap/çözme, kimlik/karar/kapsamla önce `access` zincirine yazılır; yazılamazsa çözülmez (fail-closed). Çözme yalnızca `packages/access` onayından sonra ayrı `crypto` modülünden; kimlik başına unwrap hız sınırı, toplu çözme alarmı. Çözülmüş içerik loga/kuyruğa/önbelleğe/Zoho'ya gitmez.
- `content_hash` düz özet olmaz: ayrı anahtarlı HMAC veya hiç (ADR-009). Telefon/ad şifresizdir; [ÖNERİ] alan şifreleme + blind index (S5); o zamana dek "korumasız" risk kayıtlı. **Zoho'ya giden kopya imha kapsamı dışıdır** (tenant'a bildirilir; Zoho'da silme tenantın işi).
- Zoho'ya içerik gitmez (K13). Loglarda içerik/telefon/token maskeli. Ham payload şifreli, kısa TTL (ADR-009; WAL izi, imha DEK ile). Yedekler şifreli, geri yükleme testi. Nesne yolları tenant önekli.

**K4. QR kanalı (K12–K14, K16, K18, K19, K23, K24)**
- **Tüm trafik yansır [KARAR K18]:** eşleşmesiz sohbetler ve **gruplar dahil** alınır, kalıcı saklanır; **WhatsApp Status alınmaz (K23)**. Şahsi konuşma yasağı politikadır (K14). **Telafi kontrolleri:** (i) hat bağlamadan önce aydınlatma/onay kaydı (ADR-006 9c); (ii) "kısıtlı" işaretiyle filtre/gizleme, silinmez (ADR-006 9d); (iii) gruplar işaretli, Zoho'ya gitmez; (iv) erişim izin ∩ kapsam ∩ tenant; (v) eşleşmesiz/kısıtlı erişim loglanır. **Hukuk teyidi:** m.6, çalışan izleme, grup üyesi üçüncü kişiler, aydınlatma, m.9, ilgili kişi hakları, saklama/imha (T-29b).
- **Oturum sırları:** bağlı cihaz anahtarları (klonlama riski) uygulama DB'sinde durmaz; ayrı gizli deposunda, hat ve tenant başına ayrı anahtarla; okuma yalnızca ilgili worker kimliğine; her okuma audit; şüphede oturum sonlandırılıp yeniden eşleştirilir.
- **Worker izolasyonu:** hat başına izole worker; ya `izgi_ingest` ile tek ham olay tablosuna INSERT (SELECT/UPDATE yok) ya da hat başına kısa ömürlü imzalı belirteçle ingest uç noktası; seçim [AÇIK] (S6). Başka hat/tenant verisi görülmez. WAHA şirket başına tek program (K24-2); şirketler arası ortak süreç yok.
- **Bağlama/iptal (K23):** yönetici izin verirse kişi kendi hattını bağlar; eşleştirme QR'ı taşıyıcı kimlik bilgisidir. `channel.link` step-up (WebAuthn, tek işlem) + aydınlatma kaydı; ana hatta ikinci kişi onayı [ÖNERİ]. Kısa ömürlü, tek kullanımlık eşleştirme: QR yalnızca talebi başlatan oturumda, TTL öneri 2 dk (WhatsApp QR yenilemesi **doğrulanacak**), ekran görüntüsü/log/depoya yazılmaz, oturum sırrı doğrudan gizli deposuna. `channel.revoke` bağlama onayından bağımsız, anında; bağlama/iptal audit'e ve CEO'lara bildirilir.
- **Kill switch:** `channel.revoke`/`manage`, platform kill switch'i ve otomatik duraklatma (hata, kopma, hız aşımı) hattı durdurur; durduran yeniden başlatamaz.
- **Telefondan yazılan mesajlar:** yetki/hız sınırından geçmez; `messages.origin ∈ platform|device|unknown` (ortak sözlük): telefon `device`, `sender_user_id` NULL, audit `actor_type=device`, sayaçlara dahil, arayüzde "cihazdan"; tanımsız kaynak `unknown` (alarm). Engellenemez, görünürlük sağlanır; yeni cihaz tespiti **doğrulanacak** (T-23).
- **Gönderim:** yetki + hız sınırı ve günlük tavan yetkiden bağımsız; yeni hatta ısınma; toplu/kampanya yok (K16); yeni numaraya ilk mesaj ayrı izin.
- **Spam/kayıt seli (K19, K24-1):** izgi'de CRM onay kuyruğu **yok**; kayıt/onay Zoho'dadır. Zoho'ya Lead isteği sınırı [ÖNERİ, pilotta]: **hat başına günde 25 ve saatte 8, tenant başına günde 100**; Lead idempotency `(organization_id, contact_id)`. Aşım davranışı (beklet/düşür) ADR-008'de; burada alarm ve sayaç. **Kayıt açma yalnızca hatta ilk kez yazan tekil sohbette**; grup ve geçmiş senkron Lead üretmez (O-9). Zoho'ya giden alan listesi **sabit**, değerler kaçışlıdır (CRM'e enjeksiyon/formül kaçışı, ADR-008). Mükerrer Zoho'nun işidir [doğrulanacak].
- QR kütüphaneleri sürüm sabitli, lisans/güvenlik taramalı, ayrı inceleme olmadan güncellenmez (T-23).

**K5. İç tehdit ve dışa aktarma**
- **`audit.view` içerik çözmez (O-7):** audit okuma redakte meta veridir; içerik yalnızca `content.view*` ve görüntüleme audit'iyle.
- Toplu dışa aktarma/tüm geçmişi indirme varsayılan yok: ayrı `data.export` + ikinci kişi onayı + gerekçe + log; çıktı imzalı, süreli, kullanıcıya bağlı; tek-CEO ve kurtarma sonrası 72 saatte kapalı (ADR-006 11b). **İmha/saklama/hold** `data.erase`/`retention.manage`/`legal_hold.manage` izinlerinde, imha için tenant dışı 7 gün bekleme + operatör geri alma penceresi (ADR-006 14c); imha onay kanıtı K6'dadır. Sızdırma kanalları: dışa aktarma, kopyalama, yazdırma, medya indirme, API yanıtı, giden mesaj, ekran fotoğrafı; ilk dördü yetki + log + filigran + oran sınırı, fotoğraf caydırma.
- İçerik görüntülemeye hız sınırı ve anormallik alarmı (çok sohbet, saat dışı, sahibi olmadığı hat); CEO/Admin için de eşik var [ÖNERİ].
- **Filigran (onaylı):** görünür (kullanıcı + zaman) ve görünmez kullanıcıya özgü işaret; tek başına kanıt değil; medya filigranı **doğrulanacak**; yazdırmada içerik gizli; ekran görüntüsü engeli yok (bilinçli); medya bağlantıları kısa ömürlü.
- Alarm alıcıları: tenant CEO'ları ve uyum kişisi (S3); CEO kendi eylemine alarm gelirse diğer CEO'lara; alarm/çapa ayarı iki CEO.

**K6. Denetim ve değişmezlik**
*Şema (taslak).* `audit_logs`'a `organization_id` (bileşik FK), `chain_id`, `seq` (`UNIQUE (organization_id, chain_id, seq)`), `actor_type` (`user|system|worker|zoho|device|operator|break_glass`), `source`, `reason`, `session_id`, `request_id`, `key_id`, `hash_version`. `metadata` içerik/telefon/token taşımaz (test).
- **Tenant başına zincir:** `authz` (düşük hacim: yetki, onay, MFA, break-glass, çapa, imha, operatör/destek) ve `access` (yüksek hacim: içerik görüntüleme, gönderme, çözme); `platform` zinciri operatör eylemlerini taşır, tenant'a dokunan eylem tenant `authz` zincirine de yazılır.
- **Onay kanıtı (O-1):** ADR-006 7d onayları `approval_requests` satırındaki WebAuthn assertion, challenge ve `op_digest` ile birlikte `authz` zincirine yazılır; kanıt hash'i çapaya girer; onay başka işleme taşınamaz (challenge işlem özetine bağlı).
- **Kanonik serileştirme:** `row_hash = HMAC(key[key_id], hash_version ‖ organization_id ‖ chain_id ‖ seq ‖ önceki_hash ‖ kanonik_içerik)`; sabit alan sırası, UTF-8, UTC mikrosaniye, JSON kanonikleştirme (RFC 8785 benzeri, **doğrulanacak**); sürümler test vektörleriyle CI'da.
- **Fork önleme:** `audit_chain_heads` yazmada `FOR UPDATE`; `UNIQUE (…, prev_hash)`; yalnızca `izgi_audit_writer`.
- **Fail-closed:** başarılı eylemin audit'i aynı transaction'da; yazılamazsa eylem geri alınır. Reddedilenler `audit_denied_logs`'a (INSERT-only, oran sınırlı); yazım hatası işlemi durdurmaz ama alarm.
- **HMAC uygulama dışında:** anahtar uygulamada yok; KMS/HSM MAC veya ayrı **audit imzalama servisi** [doğrulanacak]; tenant başına türetilir. Uygulama ele geçse sahte yeni kayıt ekleyebilir ama **geçmişi sessizce yeniden yazamaz**.
- **Çapa / Merkle kökü:** zincir başları (tenant, chain, seq aralığı, hash, zaman) saatlik ve olay anında (CEO/Admin rolü, break-glass, MFA sıfırlama, çapa/alarm ayarı, **7d onayları**, imha, kurtarma, hat bağlama/iptal) üzerinden **Merkle kökü** hesaplanır ve **HMAC'ten farklı asimetrik anahtarla** imzalanır (özel anahtar KMS/HSM; algoritma doğrulanacak); yazma-bir-kez (object lock) depoya ve doğrulayıcıya gider. RFC 3161 zaman damgası isteğe bağlı (sağlayıcı doğrulanacak).
- **Kim neyi doğrular (O-6, tutarlı daraltma):** HMAC anahtarı tenant'a verilmez, bu yüzden **tenant satır HMAC'ini yeniden hesaplayamaz**. Tenant CEO/uyum kişisi kendi tenantının (i) imzalı çapalarını **genel anahtarla**, (ii) kendi satırları için **Merkle kapsama kanıtını** ve `seq` sürekliliğini doğrulayabilir; başka tenant'ınkini göremez. Satır düzeyinde HMAC doğrulaması yalnızca bağımsız doğrulayıcıdadır (KMS MAC-verify izni, `platform.security`).
- **Bağımsız doğrulayıcı:** uygulamadan ve işleten ekipten ayrı süreç: ayrı kimlik/hosting hesabı, salt okunur `izgi_verifier`, kendi çapa kopyası, ayrı dağıtım hattı. SaaS'ta platform operatörünün ayrı sürecidir; kopma, atlanan `seq`, çapa uyuşmazlığı, imza hatasında platform güvenliğine ve ilgili tenantın CEO'larına/uyum kişisine alarm. Kalan risk: doğrulayıcı uygulamayla aynı kurumda kalırsa bağımsızlık kurumsaldır; dış doğrulayıcı seçeneği S2.
- **Anahtar rotasyonu:** yıllık ve şüphede; rotasyon kaydı eski anahtarla imzalı; eski anahtarlar yalnızca doğrulama; sızıntıda aralık "güvenilmez" (çapa yine kapsar). Audit yedeklenir; geri yüklemede çapaya karşı doğrulama tatbikatı.

**K7. Uygulama ve ağ**
- Webhook: imza, tekrar koruması, hız sınırı (ADR-003); dış çağrılar host allowlist, yönlendirme yok. İmzasız gövde kalıcı yazılmaz (yalnızca sayaç/başlık). **Zoho bildirim ucu:** tenant'a özel opak kimlik, sabit zamanlı token, oran sınırı ve boyut sınırı; amplifikasyon yok (bildirim yalnızca tek "pull" işi üretir, O-10).
- **Kayıt ve davet e-postası kötüye kullanımı (O-11):** tenant kaydında e-posta/alan doğrulaması ve oran sınırı; davet/bildirim e-postaları **sabit şablon** (serbest metin yok), davet eden ve tenant başına alıcı/gün sınırı, tekrar alıcı sınırı, sıçrama alarmı, gönderici itibarı izlenir.
- CSP, `nosniff`, güvenli `Content-Disposition`, SSRF/girdi doğrulama, ASVS testi. Gizli yönetimi: repo ve ajanlara gizli verilmez (kural 7, 8), CI sır taraması, gerçek veri deseni kontrolü (D-3).

**K8. İzleme ve olay müdahale**
- Ayrı değiştirilemez güvenlik olayı akışı; alarm: yetki değişikliği, kendine yetki verme, break-glass/destek, MFA sıfırlama, dondurma, onaylayıcı ekleme, hat bağlama/kopma/iptal, cihazdan gönderim artışı, zincir bozulması, çapa gecikmesi, anormal içerik erişimi, toplu çözme, çapraz tenant ret sıçraması, toplu/aşırı owner ataması, kota aşımı.
- KVKK ihlal bildirimi (Kurul süresi hukukla teyit; "72 saat" yaygın bilgi **doğrulanacak**); SaaS'ta bildirimi tenant (sorumlu) yapar, platform (işleyen) tenanta gecikmeden bildirir. Runbook, sızma/yedek tatbikatı pilot öncesi.

**K9. Geliştirme ve ajan güvenliği:** kritik alanda insan incelemesi, yazan ≠ denetleyen, ajanlara canlı hesap/anahtar yok.

**K10. Operatör erişimi ve break-glass (ADR-006 3, 11)**
- **İlke [KARAR K17]:** operatör içeriği göremez. Teknik: (i) tenant KEK'i yalnızca uygulama iş yükü kimliğine unwrap izni verir; (ii) RLS ile operatör DB kimliği tenant bağlamsız satır görmez; (iii) üretim DB'ye doğrudan operatör oturumu yok; (iv) imzalı sürüm, iki kişili dağıtım, değişmez imaj; (v) operatör arayüzü meta veri/sayaç, içerik alanı yok. **Dürüst sınır:** dağıtım yetkisi içeriğe giden kod yazabilir; tam engel BYOK/HYOK [AÇIK, ADR-006 S6].
- **Break-glass kapsamı izin izin (kapalı liste, O-5):** (a) CEO kurtarma: `breakglass.ceo_factor_reset`, `ceo_account_create`, `ceo_freeze`, `ceo_credentials_renew`. (b) altyapı acil durumu: `breakglass.channels_pause_all` (hat toplu durdurma), `breakglass.key_rotate` (anahtar rotasyonunu **başlatır**, politika değiştirmez), `breakglass.service_restore` (hizmet kurtarma). **Yasak (her kapsamda):** içerik/sohbet erişimi, yetki verme (CEO kurtarma dışı), gönderme, dışa aktarma, KEK unwrap, **KMS anahtar politikası değişimi, unwrap/decrypt izni verme, yeni KMS principal ekleme**, audit/çapa ayarı değişimi. Oturumda yalnızca `breakglass.*` bulunur; KMS tarafı bu yasakları politika ile zorlar (operatör rolünün KMS yönetim izni yok).
- **Onaylayanlar:** (a) için tenantın custodian'ları M-of-N (ADR-006 7f; tenant dışı doğrulanmış, yaşlanmış, ayrı WebAuthn kimliği, bağımsız kanal bildirimi), her onay `approval_requests` kanıtıyla; ek olarak iki farklı operatör (istekçi ≠ onaylayan). (b) için iki farklı `platform.*` kimliği ve tenantlara bildirim. Kimlik, zaman ve pay iki tarafın zincirine yazılır.
- **Tek kullanımlık kod:** onaylar bitince tenant, işlev kümesi ve istekçiye bağlı ≥ 128 bit kod; özeti saklanır; bant dışı iletilir; ≤ 15 dk, kullanımda tüketilir; ikinci kullanım alarm + iptal. Oturum ≤ 1 saat; yeniden açma yeni onay.
- **Anında iptal:** herhangi bir onaylayan, tenant CEO'su veya `platform.security` tek işlemle iptal eder (`token_version` + KMS izni, önbellek ≤ 5 sn); tüm kanallara alarm; süre dolunca kapanır.
- **Sonrası:** break-glass çapayı tetikler; kurtarılan hesabın faktörleri/payları yenilenir; **kurtarılan CEO hesabı 72 saat içerik/dışa aktarma/gönderim kapalıdır** (ADR-006 11b); tenant rapor alır. Destek erişimi: tenantın açtığı süreli, içeriksiz kapsam.

**K11. Kotalar (O-4)**
Tenant ve hat başına (değerler [ÖNERİ], paket/boyuta göre, K22): (i) **giriş trafiği** (olay/sn, bayt/gün; webhook ve QR ingest); (ii) **depolama** (mesaj+medya, paket sınırı, %80 uyarı); (iii) **KMS çağrısı** (unwrap/gün, DEK bellek önbelleği kısa TTL). Aşımda: komşu tenantı korumak için kuyruk ayrımı/geri basınç; **kalıcı kayıt (K18) düşürülmez**, gecikir ve alarm üretir; depolama dolunca yeni medya reddedilir, mesaj metni sürer [ÖNERİ]. Kota değişimi `system.manage` + step-up.

## Alternatifler
Satır değişmezliği tetikleyicisi imhayı (`legal_erase`) imkânsızlaştırır (ADR-002 §5). Reddedilenler: HMAC ile aynı anahtarla çapa imzası; tek paylaşımlı zincir; operatöre içerik break-glass'ı (K17); eşleşmesiz trafiğe şifreli karantina (K18); QR worker'ına geniş DB yetkisi; tenant'a HMAC anahtarı verip "kendin doğrula" demek (sahtecilik gücü verir).

## Riskler (yeni açıklar dahil)
- Hukuk (K7, K14, K18, T-29b); anahtar aracı, Türkiye hosting (K9) ve TSA seçilmeden K0/K3/K6/K10 uygulanamaz; KMS erişilemezse içerik çözülemez (fail-closed), kurtarma prosedürü şart.
- **Tek anahtar modeli** DEK deposunu ve imha defterini yüksek değerli hedef yapar; defter erişimi/yedeği ayrı incelenir.
- **Bağlam öncesi fonksiyonlar** tenant haritasını (hangi e-posta/numara hangi tenantta) sızdırabilir; tekdüze yanıt ve oran sınırı gerekir.
- **Merkle/çapa:** tenant satır HMAC'ini doğrulayamaz; tenant güveni imzalı çapaya ve platformun bağımsız doğrulayıcısına dayanır.
- **Kota** meşru tenant'ı geri basınçla geciktirir; K18 kalıcılığıyla gerilim (düşürme yok, gecikme var).
- `izgi_authz`, `izgi_lookup`, imzalama servisi, break-glass yolu yüksek değerli hedeflerdir. Eşikler öneridir.

## Açık sorular (ürün sahibi; varsayım yapılmaz)
- **S1** Hosting ve anahtar yönetimi (KMS/HSM, WORM depo, TSA); BYOK/HYOK (ADR-006 S6).
- **S2** Bağımsız doğrulayıcı kimin işletmesinde (ayrı ekip/dış denetçi); tenant "uyum kişisi" kim.
- **S3** Çapa sıklığı (öneri saatlik + olay) ve alarm alıcıları; `channel.link` ikinci kişi onayı.
- **S4** Lead sınırı değerleri (öneri 25/8/100); aşım davranışı (ADR-008); saklama/imha ve grup üyesi politikası (hukuk).
- **S5** Telefon/ad şifreleme (blind index) kapsamı.
- **S6** Worker ingest yolu: dar DB rolü mü, ingest uç noktası mı.
- **S7** Kota değerleri ve depolama dolunca davranış.
- **Doğrulanacak:** KMS/HSM MAC ve asimetrik imza, KMS silme planlaması geri alma, TSA, pgaudit, JSON kanonikleştirme, WhatsApp QR yenileme, bağlı cihaz denetimi, medya filigran, KVKK ihlal süresi, Meta imza sırrı kapsamı.

## Etkilenen dosyalar ve tablolar (yazılmadı)
Belge: ADR-002 (roller, RLS, zincir, `izgi_lookup`), ADR-006, ADR-008, ADR-009 (tek anahtar modeli, `audit.view` ifadesi), ADR-010; `docs/karar-kaydi.md` K8 notu; `docs/takip.md` T-27..T-30.
Taslak migration (**yazılmadı**, insan onayı sonrası; ortak sözlük: ADR-008 0005–0011, ADR-009 0012–0016, ADR-006 0017–0020, **ADR-007 0021–0025**, ADR-010 0026–0031):
- `0021_db_roles_grants_authz_events`: kolon düzeyi GRANT/REVOKE (`izgi_app` daraltma), `BYPASSRLS`'siz roller, `FORCE RLS`, `authz_events` (INSERT-only), SECURITY DEFINER iskeleti.
- `0022_audit_chain_columns`: `audit_logs` yeni alanlar, `audit_chain_heads`, `audit_denied_logs`, `audit_anchors` (Merkle kökü, imza), benzersizlik kısıtları (mevcut satırlar sahte test verisi, kural 1).
- `0023_qr_secrets_and_ingest`: `channel_secrets` referansı, `channel_link_sessions`, `device_ingest_events`, `izgi_ingest` yetkileri (`messages.origin` kolonu ADR-008 migration'ındadır).
- `0024_operator_breakglass_keys`: `breakglass_codes`, `breakglass_permissions`, tenant KEK referansları, `operator_events`.
- `0025_precontext_lookups_quotas`: beş `lookup_*` SECURITY DEFINER fonksiyonu + `izgi_lookup`, bağlantı/hat imza sırrı referansları, `tenant_quotas`, kota sayaçları.
