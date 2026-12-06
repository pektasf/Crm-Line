# ADR-009: Mesaj saklama (kalıcı), alan düzeyinde şifreleme, crypto-shredding, ham payload TTL, imha ve ADR-004 revizyonu
Durum: Taslak, K17–K24 ve `security` yeniden inceleme bulgularına (T-30) göre revize edildi (2026-12-06). **`security` yeniden incelemesi, hukuk teyidi ve insan onayı gerekli.** Kod ve migration yazılmaz (kural 3, 5). Kaynak kararlar: K5, K7, K13, K14, K15, K17, K18, K22, K23, K24; takip T-14, T-16, T-22, T-28 (f, g), T-29 (b), T-30. Bağlı ADR'ler: ADR-002, ADR-004, ADR-006, ADR-007, ADR-008, ADR-010. Rapor v2.1 §13.2, §13.4, §13.5.

Sayısal süreler [ÖNERİ]'dir. **Saklama süreleri politika konusudur** (K22: değer sonra); bu ADR mekanizmayı kurar ve süreyi ayarlanabilir kılar. **[doğrulanacak]** teyitsizdir; **[AÇIK]**'ta varsayım yapılmaz.

## Ortak sözlük (ADR-008 ile aynı)
Migration aralıkları: ADR-008 `0005–0011`, ADR-009 `0012–0016`, ADR-006 `0017–0020`, ADR-007 `0021–0025`, ADR-010 `0026–0031`. `messages.origin ∈ platform|device|unknown` ve `chats.chat_kind ∈ direct|group` **yalnızca ADR-008'de tanımlıdır** (`0011`); bu ADR atıf yapar. `zoho_owner_events` TTL/arındırma alanları **yalnızca burada** (B-6, `0014`) tanımlıdır; ADR-008 atıf yapar. Mesaj tekilliği `(channel_id, channel_message_id)`.

## Revizyon notu
| Kaynak | Değişiklik | Durum |
|---|---|---|
| Y-4, O-6 | Crypto-shredding **tek modele** bağlandı (A-2..A-4): anahtar DB dışında, yedek/WAL'da yalnızca şifreli bayt + opak referans; imha defteri DB dışında object lock; DEK kapsamı `chat` (kalıcı `chat_id`), bağ değişiminden etkilenmez; kişi/yanlış bağ için yeniden şifreleme prosedürü | Tasarım düzeyinde |
| Y-4 | İmha kapsamı tablosu (C-2): mesaj+medya, telefon/ad, blind index, audit referansları, Zoho kopyası | Tasarım düzeyinde |
| O-7 | Redakte orijinal `audit.view` ile okunmaz: ayrı izin (C-2, C-4) | Tasarım düzeyinde |
| O-8 | Erasure/retention/hold izinleri; tenant kapanış imhasında 7 gün bekleme (C-4, C-6) | Tasarım düzeyinde |
| K22 | Saklama süreleri ayarlanabilir politika, değer ertelendi (C-8) | Tasarım düzeyinde |
| O-4 | Gelen trafik/depolama/KMS çağrı kotası (A-10) | Tasarım düzeyinde |
| Codex | `zoho_owner_events` TTL (B-6), O-2 tenant kapsamlı UNIQUE'ler ADR-008 D'de | Tasarım düzeyinde |
| K19, K24 | izgi'de CRM onay kuyruğu yok; `chat_link_reviews` kalktı (C-9, F-3) | Tasarım düzeyinde |
| K18, K17, K20 | Kalıcı saklama, tenant KEK, history retention korundu | Önceki kararlar |

## Bağlam
ADR-004 `messages.content` yazmama kararı verdi; K13/K18 gövdenin saklanmasını zorunlu kılar (T-16). Bugün gövde fiilen `webhook_events.payload` içinde düz jsonb durur (T-22). Saklanan şey sağlık verisi, grup üyesi üçüncü kişi verisi ve çalışanın olası kişisel yazışmasıdır (K14: yasak politikadır, teknik denetim değil). Şifreleme/imha mekanizmaları güçlü, süre ve hukuki dayanak politika/hukuktur.

Mevcut şema: `messages.content text NULL`, `content_hash`, `media_objects.encrypted/retention_until`, `message_revisions.action IN ('redact','correct','legal_erase')`, `webhook_events` (güncellenebilir); `messages`/`message_revisions`/`audit_logs` UPDATE/DELETE'e kapalı (kural 2).

## Karar

### A. Gövde saklanır, yalnızca şifreli; tek anahtar modeli
1. `messages.content` doldurulur; **düz metin hiçbir kalıcı tabloya yazılmaz.** Değer uygulamada üretilmiş AEAD zarfıdır (ör. AES-256-GCM; algoritma `security`'de **doğrulanacak**). Veritabanı düz metin ve anahtar görmez.
2. **Anahtar modeli (tek model).** Platform KMS/HSM kökü → **tenant KEK** → **kapsam anahtarı `K_scope`** → **mesaj DEK'i**.
   - `K_scope` KMS/HSM'de (veya DB dışı anahtar kasasında) **rastgele üretilir** ve tenant KEK ile sarılı olarak **DB dışında** durur; düz hâli yalnızca KMS/HSM içinde veya worker belleğinde kısa ömürlüdür.
   - **Mesaj DEK'i** `HKDF(K_scope, message_id ‖ nonce)` ile türetilir; mesaj başına anahtar saklanmaz (milyonlarca anahtar yönetimi yok).
   - **DB'de yalnızca**: şifreli bayt, `alg`, `nonce`, opak `scope_ref` ve anahtar sürüm işaretçisi bulunur. DB, yedekleri ve **WAL**; sarılı DEK, `K_scope`, türetilebilir değer veya KEK **taşımaz**. Yedek/WAL'da bulunabilecek tek şey, anahtarsız hiçbir anlamı olmayan şifreli bayt ve opak referanstır.
   - **KEK:** tenant başına; başka tenant'ı çözemez; tenant kapanışında KEK imhası tüm tenant verisini kullanılamaz kılar. KEK döndürme `K_scope`'ları yeniden sarar (veri yeniden şifrelenmez). KMS/hosting: Açık 4.
3. **DEK kapsamı = `chat` (sabit).** Kapsam `chat_id`'dir: kalıcıdır, yazım anında bellidir, **kayıt bağı, merge, convert, bağ düzeltmesi ve `patient_id` değişiminden etkilenmez** (bağ sonrası kapsam değişme sorunu yoktur). Kapsam satır yazılırken belirlenir, sonradan değişmez. Gruplar da `chat` kapsamıdır.
   - **Kişi/kayıt imhası** = o kişiye ait sohbetlerin kümesi (bağ tarihçesinden ve `messages.patient_id`'den hesaplanır; **yanlış bağ düzeltmesi bu hesabı değiştirir, anahtarı değiştirmez**). Sohbetin tamamı o kişiye aitse `K_scope` imhası. Sohbette başkalarının da mesajı varsa (K1 paylaşılan numara, grup) **yeniden şifreleme prosedürü**: (i) saklanacak mesajlar yeni `K_scope'` altında `correct` revizyonuyla (`message_revisions`, şifreli yeni içerik) yeniden yazılır; (ii) görünür gövde en son revizyon olduğundan okuma kesilmez; (iii) doğrulama sonrası eski `K_scope` imha edilir; (iv) süreç audit'e ve defterine yazılır. Maliyetli ve nadirdir; alternatif seçenekler Açık 2.
4. **`content_hash` çıplak özet olmaz:** tenant başına ayrı anahtarlı HMAC (DEK'ten ayrı, KMS'te) veya hiç tutulmaz (Açık 6). `previous_content_hash` aynı kurala tabidir.
5. **Giden mesajlar:** panelden yazılan gövde gönderimden önce şifrelenerek yazılır (`client_message_id` idempotency). Cihazdan yazılan yansıma (K18) aynı yoldan yazılır; `origin` ADR-008 A-9'daki sözlüktür. Taslak sunucuda saklanmaz (Açık 7).
6. **Okuma:** yalnızca `packages/access` onayından sonra sunucuda çözülür; çözülmüş gövde loglara, hatalara, kuyruğa (işler yalnızca kimlik taşır) ve Zoho'ya gitmez. Çözme her çağrıda `content.view` ve görüntüleme audit'ine bağlıdır (audit çözmeden önce).
7. **Medya:** `media_objects.encrypted=true` zorunlu, aynı `chat` kapsamı, `retention_until` doldurulur. Nesne deposunda sürümleme/yedek kapalı veya imhada sürümler de silinir (ADR-005/ADR-010 ile hizalı).
8. **Kişisel tanımlayıcılar (Y-4):** telefon ve ad (`contacts`, `patients`, `chats.peer_*`) düz saklanmaz; şifreli kolon + arama için **blind index** (tenant HMAC anahtarı KMS'te, DB dışında; telefon E.164 normalleştirilmiş). Kapsam: kişi bazlı `K_scope` (contact/patient scope) değil, sohbet kapsamıyla uyumlu `contact` kapsamı; imhası C-2'dedir.
9. **Arama:** şifreli gövde tam metin aramayı imkânsız kılar (T-25); arama kayıt/tarih/meta üzerinde; içerik arama Açık 8.
10. **Secret materyali DB'ye konmaz:** KEK/`K_scope`/HMAC anahtarı, OAuth refresh token, Zoho webhook token'ı, QR oturum sırları, MFA sırları DB'de düz veya geri çözülebilir saklanmaz; yalnızca `secret_ref`/`key_ref`. Şema incelemesinde "materyal içeren kolon yok" kontrolü yapılır.
11. **Kota (O-4):** tenant başına (i) **gelen trafik** (mesaj/saniye, medya bayt/gün), (ii) **depolama** (paket/boyut, K22), (iii) **KMS çağrı bütçesi** (şifreleme, çözme, türetme; bellek içi `K_scope` önbelleği kısa TTL'li, düz diske yazılmaz) uygulanır. Aşımda ham olay **yine kaydedilir** (webhook kaybetmez), işleme yavaşlatılır/ertelenir (backpressure), tenant CEO/Admin ve operatöre alarm gider; sınır gaspı (bir tenant'ın KMS'i tüketip diğerlerini etkilemesi) önlenir. Değerler paket/pilot [ÖNERİ].

### B. Ham payload TTL ve içerikten arındırma
1. Ham payload geçici tampondur, arşiv değildir. Kalıcı içerik yalnızca şifreli `messages`'tadır.
2. **Yazarken koruma:** sıcak yol KMS'e bağımlı olmasın diye ham gövde tenant'a özel **kamu anahtarıyla (sealed zarf)** şifrelenir; özel anahtar yalnızca worker'dadır (DB dışı). Düz jsonb kalkar; geçişe kadar istisna riskidir (T-22). Dağıtım **doğrulanacak**.
3. **Arındırma tetikleyicisi:** olay `processed` ve türetilen şifreli `messages` commit edildikten sonra. Kişisel/içerik alanları (metin, ad, telefon/`wa_id`, konum, medya açıklaması) çıkarılır; iskelet kalır (tür, `channel_message_id`, zaman, durum).
4. **TTL [ÖNERİ]:** `processed` 7 gün; `failed/orphan` çözülene kadar, üst sınır 30 gün. Değerler politikadır (Açık 3). K18 kalıcı saklama mesaj içindir, ham payload için değil.
5. **Arındırma işi:** `apps/worker`, idempotent, parti halinde; içeriksiz loglar; toplu olay olarak audit.
6. **`zoho_owner_events` (tek tanım burada):** Zoho bildirim ham gövdesi (kayıt kimlikleri, `affected_fields`, olası ad/e-posta) B-2..B-5 kurallarına **aynen** tabidir: sealed zarf `payload_enc`, `processed` sonrası 7 gün, `failed` en çok 30 gün, `payload_scrubbed_at`. Tablonun kendisi ADR-008 `0008`'dedir; TTL kolonları bu ADR `0014`'tedir. Geçersiz token'lı gövde kalıcı yazılmaz. Aynı kural QR ham olayları ve Zoho kayıt isteği/yanıt gövdeleri için de geçerlidir.
7. **UPDATE ile arındırmanın izi:** `UPDATE` eski satır sürümünü dead tuple/WAL/yedekte bırakır; ham gövde sealed zarfla şifreli olduğundan eski sürüm de şifrelidir ve yedek penceresine (C-5) tabidir; kısa ömürlü partition'ı DROP etmek (UPDATE yerine) [ÖNERİ, `security`]; `VACUUM` ve yedek süresi TTL ile uyumlu seçilir.
8. Test yalnızca sahte veriyle (kural 1); arındırılmış payload'da telefon/ad/metin deseni kalmadığı doğrulanır.

### C. Append-only, imha, yedek ve izinler
1. **Append-only:** `messages`, `message_revisions`, `audit_logs`, `chat_owner_history` UPDATE/DELETE'e kapalı (kural 2). Düzeltme/redaksiyon yeni satırdır; revizyon şifreli yeni içerik + `scope_ref` taşır. Görünür gövde = en son `correct`/`redact` revizyonu, yoksa `messages.content`.
2. **İmha kapsamı tablosu** (bir talep neleri etkiler):
   | Veri | Konum | İmha yöntemi | Not |
   |---|---|---|---|
   | Mesaj gövdesi + revizyonlar | `messages`, `message_revisions` | `K_scope` (chat) imhası; kişi talebinde A-3 prosedürü | Satır ve şifreli bayt kalır, okunamaz |
   | Medya | `media_objects` + nesne deposu | Aynı `K_scope`; nesne ve **sürümleri** ayrıca silinir | Depo yedeği C-5 |
   | Telefon, ad | şifreli kolonlar (A-8) | `contact` kapsam anahtarı imhası | Düz kopya yok |
   | Blind index | `*_bidx` | **Satır/değer silinir** (aranabilir tablo; append-only değil); HMAC anahtarı KMS'te kalır, yedekteki kopya yedek penceresiyle ölür | Artık risk: yedek + HMAC anahtarı birlikte ele geçirilirse eşitlik doğrulanabilir; HMAC anahtarı DB dışı |
   | Audit referansları | `audit_logs.chat_id/patient_id` (FK'siz UUID) | **Silinmez**; içerik/telefon taşımaz (kontrol testi) | Takma kimlik niteliği; hukuk teyidi Açık 5 |
   | `chat_owner_history`, geçmiş kimlikleri | çalışan kimliği | Silinmez; kullanıcı anonimleştirilir (C-9) | |
   | Zoho kopyası | tenant'ın Zoho'su | **izgi silmez** (tenant veri sorumlusu Zoho'da kendisi siler); izgi `zoho_record_requests` ve K5 özet kayıtlarından "Zoho'ya ne gitti" listesini imha raporuna verir | Kapsam dışı olduğu açıkça bildirilir |
   | Ham payload | `webhook_events`, `zoho_owner_events` | TTL (B) | |
   | Yedekler/WAL | DB ve depo yedekleri | Yalnızca şifreli bayt; `K_scope` imhasıyla okunamaz; pencere C-5 | |
3. **`legal_erase` = crypto-shredding (ADR-002):** ilgili `K_scope` ve gerekiyorsa HMAC/blind index değeri imha edilir; `message_revisions` (`legal_erase`) + audit oluşur; KVKK sorumlusu onayı (`approved_by`) zorunludur.
4. **İzinler (ADR-006'ya eklenir, [ÖNERİ] adlar):** `erasure.request`, `erasure.approve`, `retention.manage`, `legal_hold.manage`, `content.view_redacted`. Hiçbiri varsayılan Admin tavanında değildir; CEO açıkça ekler; hepsi step-up + audit. **Redakte içerik:** `redact` yalnızca görünür maskedir; maskelenmiş orijinal **`audit.view` ile okunmaz** (audit.view yalnızca kayıtları gösterir). Orijinal yalnızca `content.view_redacted` ile, step-up + audit + ikinci CEO bildirimiyle okunur. `erasure.approve` talep edenden farklı kişidir (iki kişi).
5. **Yedek ve WAL:** (a) `K_scope`/DEK/KEK DB yedeğine ve WAL'a asla girmez (A-2); (b) anahtar kasası yedeği ayrı döngüdedir ve **imha anahtar yedeklerinden de uygulanır**, anahtar yedeği saklaması veri yedeğinden kısa/aynıdır; (c) veri yedeği saklama penceresi açıkça yazılır (ör. 35 gün [ÖNERİ]); (d) **geri yükleme sonrası** servis açılmadan önce imha defteri anahtar kasasına ve DB'ye yeniden uygulanır (çözme yolu defter uygulanana dek kapalı); eski bir yedekten anahtar canlanamaz çünkü defter yeniden uygulanır; (e) WAL arşivi şifreli ve süre sınırlıdır; PITR penceresi hukuka bildirilir. Yedekleme/kurtarma sınavı rapor Faz 4.
6. **İmha defteri DB dışındadır:** otorite DB'deki `data_key_refs` değil, **DB dışı, object lock (WORM) açık depoda imzalı** defterdir (`scope_ref`, tür, talep/onay kimlikleri, KMS yok-etme olay kimliği, zaman). DB'deki `data_key_refs.state` yalnızca önbellektir ve geri yüklemede defterden yeniden kurulur. Defter yalnızca opak referans taşır, kişisel veri taşımaz. **Silme kanıtı:** (a) KMS'te anahtar sürümü yok etme planı + bekleme sonrası kesin silme olayı (sağlayıcı günlüğü [doğrulanacak]); (b) defter kaydı; (c) doğrulama testi: imha sonrası örnek mesajın çözülemediği kaydı (hash'li, içeriksiz); (d) yedek penceresi dolana dek **kısmi imha** durumu izlenir (`backups_expired_at`). Anahtar silme geri alınamaz.
7. **Bekleme ve iki kişi:** kapsam imhası (`K_scope`) için iki kişi onayı (KVKK sorumlusu + CEO/yetkili) ve **7 gün** bekleme [ÖNERİ]. **Tenant kapanış/ayrılış imhası (KEK)** için 7 gün bekleme **ve tenant dışı doğrulama** (platform operatörü ayrı kimlikle + tenant CEO'larına bağımsız kanaldan bildirim); bekleme süresinde iptal edilebilir. [yorum: "tenant dışı 7 gün bekleme" bu şekilde yorumlandı; Açık 11.]
8. **Legal hold:** `legal_holds` (tenant, kapsam, neden, açan, bitiş). Hold varken `legal_erase`, süre dolum imhası ve B-4 payload imhası o kapsamda durur. Açma/kaldırma `legal_hold.manage` + step-up, ikinci CEO bildirimi, audit. Hold–talep çatışmasında ilgili kişiye hukuk yoluyla yanıt (Açık 5).
9. **`audit_logs`, `chat_owner_history`:** içerik taşımaz, imhadan sağ çıkar; saklama audit politikasına bağlı. Kullanıcı hesabı silinirse kayıt anonimleştirilir (`users` pasif, ad maskelenir), history satırları referansla kalır. (`chat_link_reviews` yoktur: K19.)
10. **Saklama süresi (K18/K22):** varsayılan **süresiz**; süre **tenant politikasıdır** (`retention_policies`: mesaj, medya, audit; kapsam: hat, sohbet türü, etiket; **değer sonradan, kolay değiştirilebilir**, `retention.manage` + step-up + audit). Süre dolunca sessiz imha yok: onaylı imha kuyruğu (C-3, C-7 yolu). Değerler **[AÇIK, T-29 b]**.

### D. ADR-004'ün neyi değiştirdiği
ADR-004 silinmez; üstüne insan onayıyla şu not eklenir:
> **Revize edildi (2026-12-06): "messages.content yazılmaz" ve "Risk / açık işler" ilk maddesi ADR-009 ile değişmiştir.** K13/K18 gövde saklamayı zorunlu kılar. Diğer maddeler geçerlidir.

| ADR-004 | ADR-009 sonrası |
|---|---|
| `content` yazılmaz | `content` şifreli yazılır (A); düz metin yok |
| Risk 1: şifreleme AÇIK, içerik `payload`'da düz | Şifreleme karara bağlandı; payload şifreli, TTL'li, arındırılır (B) |
| "Gövde saklanmaz" (K5 gerekçesi) | Kalktı; Zoho'ya yalnızca K5 özet alanları ve ADR-008 A-3 sabit alanları |
Değişmeyenler: iş sözleşmesi (yalnızca `webhook_events.id`), logda içerik yok, `ON CONFLICT DO NOTHING`, tek transaction. Worker: insert şifrelemeyi aynı transaction'da yapar; anahtar erişilemezse geri alınır, düz yazılmaz.

### E. Mevcut verinin durumu
Faz 1'de yazılan `messages.content` NULL'dur (sahte veri, kural 1); geçmişe dönük doldurulmaz. Gerekirse `correct` ile eklenir, payload TTL dolmuşsa kaynak yoktur (Açık 9).

### F. İçeride filtre/gizleme için veri modeli yeri (uygulanmaz)
1. Şahsi konuşma yasağı politikadır; yansıyan her şey saklanır. Çalışan aydınlatması/onayı ve filtre/gizleme hukuk teyidine bağlıdır (K14, T-29 b).
2. **Model (sonraki faz):** `chats.peer_cc`, `peer_prefix`, `visibility_state` (`normal|hidden|restricted`), `chat_filter_rules` (tenant, hat, koşul, eylem `hide|restrict_view`). Filtre silmez, görünürlüğü daraltır. `chat_kind` ADR-008'de tanımlıdır.
3. Spam sayılan (Zoho'da karar, K19/K24) veya gizlenmiş sohbet silinmez; `visibility_state` ile listeden çıkar; saklama kuralları geçerlidir.
4. Grup üyesi üçüncü kişi: sohbet `chat` kapsamındadır; talepte A-3 yeniden şifreleme veya `redact`; hukuki dayanak Açık 5.

## Neden
- K13/K18 gövdeyi zorunlu kılar; geri alınamaz hatayı önleyen yol şifreleme + crypto-shredding'dir.
- Kapsamı kalıcı `chat_id`'ye bağlamak, bağ düzeltmesi/merge gibi kaçınılmaz olaylarla anahtar kapsamının bozulmasını önler; kişi bazlı talep yeniden şifrelemeyle çözülür.
- Anahtarı ve imha defterini DB dışına almak, yedek/WAL geri yüklemesinin imhayı geri almasını önler; "imha yapıldı" iddiasını doğrulanabilir kılar.
- Tenant KEK, çok kiracılı izolasyonun kriptografik sınırıdır (K17). Süreyi politika yapmak hukuk kararından önce kod kararı dayatmaz (K22).
- Düz payload şifreli `messages`'ı anlamsızlaştırır; güvenlik zayıf halkaya göre ölçülür (T-22).

## Alternatifler
- Gövdeyi saklamamak: K13/K18 ile uyumsuz. Yalnızca TDE: yedek/yetkili DB erişimine yetmez; ek olarak kullanılır.
- UPDATE ile maskeleme/silme: kural 2/ADR-002 ihlali. 14 gün karantina: K18 reddetti.
- Sarılı DEK'i DB'de tutmak: yedek/WAL'dan KEK ile birlikte geri kazanılabilir; reddedildi (Y-4).
- Kişi/kayıt bazlı DEK (önceki taslak): bağ değiştikçe kapsam kayması; reddedildi. Mesaj bazlı saklanan DEK: milyonlarca anahtar; HKDF ile türetme seçildi.
- İmha defterini DB'de tutmak: geri yükleme imhayı siler; reddedildi. Tek global KEK: izolasyon yok.
- Payload'ı hiç saklamamak (yeniden işleme kaybolur) veya sonsuza dek saklamak (ikinci kontrolsüz depo).

## Riskler
- Anahtar/defter kaybı = veri kaybı; kasa yedeği ve kurtarma şart. KMS/hosting belirsiz (ADR-007); onaysız kod başlamaz.
- Yeniden şifreleme prosedürü karmaşık ve hata riskli; yanlışsa saklanacak mesaj kaybolur. Test ve ikinci kişi onayı şart.
- Kalıcı saklama + grup + olası kişisel yazışma: KVKK maruziyeti; politika yasağı teknik güvence değildir. Gerçek veriyle çalışmadan hukuk teyidi (kural 1).
- Yedek/WAL penceresi içinde imha tam değildir (kısmi imha izlenir). Blind index artık riski (C-2).
- Zoho kopyası izgi tarafından silinmez; tenant yükümlülüğü açıkça bildirilmelidir.
- Kota (A-11) yanlış ayarlanırsa meşru trafik gecikir; ham kayıt kaybolmaz.
- Çözme maliyeti; çözülmüş içerik önbelleğe konmaz. Arama sınırlı.
- Geçiş penceresinde düz payload riski (T-22): Faz 2 koduna kadar gerçek veri yok.

## Açık noktalar (ürün sahibi / hukuk)
1. **[AÇIK]** Saklama süreleri (mesaj, medya, audit, history; hat/grup/tekil) ve dolum imhası (K22: ertelendi). Ham payload 7/30 gün onay bekler.
2. **[AÇIK]** Kişi ve grup üyesi üçüncü kişi talebi: yeniden şifreleme prosedürü mü, `redact` mi, mesaj bazlı saklanan DEK mi.
3. **[AÇIK]** `failed/orphan` payload üst yaşı ve yeniden işleme.
4. **[AÇIK]** KMS/HSM veya gizli yönetici, hosting (Türkiye K9), silme bekleme süresi/yeteneği **[doğrulanacak]**; imha defteri için object lock'lı depo.
5. **[AÇIK]** Hukuk: geniş içerik erişimi (K15), grup/üçüncü kişi, çalışan aydınlatma/onay, filtre, yurt dışı aktarım, legal hold ve yanıt süreci, yedek penceresi, audit referanslarının takma kimlik sayılması.
6. **[AÇIK]** `content_hash`: HMAC mı, hiç mi.
7. **[AÇIK]** Gönderilmemiş taslak sunucuda şifreli tutulsun mu.
8. **[AÇIK]** İçerik arama gerekli mi, yöntem.
9. **[AÇIK]** Faz 1 test mesajları ve geçmiş mesaj göçü.
10. **[AÇIK, T-29 b]** K14 ile K18 çelişkisi: hukuki dayanak ve azaltma.
11. **[AÇIK]** Tenant kapanış imhasında "tenant dışı doğrulama" ve 7 gün bekleme yorumunun teyidi; erasure/retention/hold izin adları ve ADR-006'ya işlenmesi.
12. **Doğrulanacak:** AEAD/asimetrik zarf, HKDF girdileri, KMS gecikmesi/silme olayları, partition DROP ve yedek davranışı, nesne deposu sürüm/yedek, Meta/Zoho saklama süreleri.

## Etkilenen dosyalar ve tablolar
- Belge: `docs/adr/ADR-004-...md` ("revize edildi" notu, onay sonrası ayrı commit), `docs/karar-kaydi.md` (K5, K7, K18, K22), `docs/takip.md`, `docs/adr/ADR-002` (crypto-shredding notu), `docs/adr/ADR-006` (yeni izinler), `docs/adr/ADR-010` (telefon/ad şifreleme + blind index; `origin` atfı), `docs/api/openapi.yaml` (çözülmüş içerik yalnızca yetkili yanıtta).
- Mevcut, değişmeden: `messages`, `message_revisions`, `audit_logs`, `media_objects`, `webhook_events`.
- **Taslak migration listesi (yazılmadı; ADR-009 aralığı `0012–0016`; insan onayı):**
  - `0012_message_encryption_columns`: `messages.scope_ref`, `content_alg`, anahtar sürümü; `content_hash` yorumu. (`origin` burada **yok**, ADR-008 `0011`.)
  - `0013_message_revisions_content`: şifreli `new_content`, `new_scope_ref`, `new_content_alg`; CHECK: `legal_erase` içerik taşımaz.
  - `0014_payload_protection_ttl`: `webhook_events.payload_enc`, `payload_scrubbed_at`; `payload` NOT NULL gevşetilir; **`zoho_owner_events` aynı TTL kolonları (tek tanım)**; `(status, received_at)` dizini; partition kararı ayrı.
  - `0015_encryption_keys_retention_quotas`: `tenant_keks` (`kms_key_ref`, durum; materyal yok), `data_key_refs` (kapsam türü/kimliği, opak `scope_ref`, durum önbelleği; **otorite DB dışı defter**), `legal_holds`, `retention_policies`, `erasure_requests` (birim, durum, iki onay, bekleme), `tenant_ingest_quotas`.
  - `0016_pii_encryption_and_chat_filter`: telefon/ad şifreli kolonlar + blind index (ADR-010 `contacts` ile eşgüdümlü); `chats.peer_cc`, `peer_prefix`, `visibility_state`; `chat_filter_rules`.
  - Owner history, tenant kolonları, `zoho_connections`, `chat_kind`, `origin`: ADR-008 `0005–0011`.
  - `izgi_app` yetkileri dar; `messages`/`message_revisions`/`audit_logs`/`chat_owner_history` için UPDATE/DELETE yasağı korunur; anahtar/retention tabloları dar kimlikle yazılır (ADR-007 K-3). İmha defteri `izgi_app`'in yazamayacağı ayrı kimlikle, DB dışı depoya yazılır.
- Kod (yazılmaz, Faz 2): `packages/crypto` (zarf, HKDF, KMS arayüzü; yeni paket onayı), `apps/worker`, `apps/webhook`, `packages/access`, `packages/database`.
