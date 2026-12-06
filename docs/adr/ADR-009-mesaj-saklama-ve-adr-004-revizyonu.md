# ADR-009: Mesaj saklama (kalıcı), alan şifreleme, sadeleştirilmiş imha, ham payload TTL ve ADR-004 revizyonu
Durum: Taslak, **dördüncü revizyon (2026-12-06): K25 sade imha modeli; security 2. tur N-2, N-3, N-10, N-12.** `security` yeniden incelemesi, hukuk teyidi ve insan onayı gerekli. Kod ve migration yazılmaz (kural 3, 5). Kaynak: K5, K7, K13, K14, K15, K17, K18, K22, K23, K24, **K25**; T-14, T-16, T-22, T-28 (f, g), T-29 (b), T-30. Bağlı: ADR-002, 004, 006, 007, 008, 010. Rapor v2.1 §13.2, §13.4, §13.5.

Sayısal süreler [ÖNERİ]; saklama süreleri politikadır (K22). **[doğrulanacak]** teyitsiz; **[AÇIK]**'ta varsayım yok. **İddia "anında her kopya yok" değil, "en geç X gün içinde"dir (A-2f, C-5).**

## Ortak sözlük
Migration aralıkları: ADR-008 `0005–0011`, ADR-009 `0012–0016`, ADR-006 `0017–0020`, ADR-007 `0021–0025`, ADR-010 `0026–0031`. `messages.origin`, `chats.chat_kind` yalnızca ADR-008'de (`0011`). `zoho_owner_events` TTL alanları yalnızca burada (B-6, `0014`). Mesaj tekilliği `(channel_id, channel_message_id)`. **İzin adları ADR-006 1a/14a sözlüğüdür;** bu ADR yeni ad tanımlamaz (C-4).

## Revizyon notu
| Kaynak | Değişiklik |
|---|---|
| K25, N-3 | Model: tenant KEK → **sohbet başına tek DEK (`K_scope`)**; mesaj başına HKDF yok. ADR-007 K3 buraya atıf yapar |
| K25, N-3 | **Sarılı DEK tek yerde: DB'de sarılı blob**, KEK dışarıda. Yedekte sarılı DEK, KEK yaşadığı sürece açılır (dürüst sınır); yedek penceresi ve KEK sürüm politikası yazıldı (A-2) |
| N-2 | Ham payload anahtarı (zaman-epoch'lu) sohbet anahtarına bağlı değildir; epoch bitince imha (B-2, B-7); C-2 yedek satırı istisnayı belirtir |
| K25 | Yedekler 35 gün sonra düşer; iddia "en geç X gün" |
| N-10 | ADR-010 PII tabloları şifreleme/blind index ve imha kapsamında (A-8, C-2) |
| N-12 | `erasure.*` kalktı; ADR-006 adlarına atıf (C-4) |
| Önceki turlar | İmha defteri DB dışı, kapsam `chat`, tenant kapanış beklemesi, kota, ayarlanabilir saklama korundu |

## Bağlam
ADR-004 `messages.content` yazmama dedi; K13/K18/K25 gövdeyi kalıcı saklamayı zorunlu kılar (WhatsApp Web'de kopya kullanıcı cihazındadır, izgi'de bağlı cihaz sunucudur). Bugün gövde `webhook_events.payload` içinde düz jsonb durur (T-22). Saklanan şey sağlık verisi, grup üyesi üçüncü kişi verisi ve olası kişisel yazışmadır (K14: yasak politikadır). Mevcut şema: `messages.content text NULL`, `message_revisions.action IN ('redact','correct','legal_erase')`, `webhook_events` güncellenebilir; `messages`/`message_revisions`/`audit_logs` UPDATE/DELETE'e kapalı (kural 2).

## Karar

### A. Gövde yalnızca şifreli; iki katmanlı anahtar modeli (K25)
1. `messages.content` doldurulur; **düz metin hiçbir kalıcı tabloya yazılmaz.** Değer uygulamada üretilmiş AEAD zarfıdır (ör. AES-256-GCM, **doğrulanacak**).
2. **Anahtar modeli:**
   a. **Tenant KEK** (şirket başına) KMS/HSM'de; uygulamada/DB'de materyal yok; başka tenant'ı açmaz. **Şirket kapanışında KEK imha planı** (bekleme penceresi C-7); imhadan sonra tenant'ın tüm sarılı DEK'leri açılamaz.
   b. **Sohbet başına tek DEK `K_scope`:** sohbet açılınca rastgele üretilir, KEK ile sarılır. **Mesaj başına türetme yok;** sohbetin mesajları, revizyonları ve medyası aynı `K_scope` ile, rastgele nonce'la şifrelenir (nonce sınırı **doğrulanacak**; gerekirse GCM-SIV/XChaCha).
   c. **Sarılı DEK konumu tek yer:** DB'de `data_keys` içinde **sarılı blob** (+ `scope_ref`, `kek_version`, durum). KEK dışarıda. Açık DEK yalnızca KMS çağrısıyla, bellekte, kısa ömürlü (diske/loga/kuyruğa yazılmaz).
   d. **Dürüst sınır:** sarılı blob DB yedeğinde ve WAL'da da vardır; **yedekte sarılı DEK, KEK'in o sürümü yaşadığı sürece açılır.** İmha sonrası yedek kopyası kendiliğinden anlamsız değildir; güvence (i) servis çözme yolunun defterle kapanması, (ii) yedek ve eski KEK sürümünün zamanla yok edilmesidir. Yedek+KEK erişimi olan taraf için pencere kalır (A-2f).
   e. **Geri yükleme:** servis **açılmadan** DB dışı imha defteri (C-6) yeniden uygulanır (`destroyed` `scope_ref`'in blob'u silinir, çözme yolu defter uygulanana dek kapalı). Geri yükleme imhayı geri alamaz.
   f. **Yedek penceresi ve KEK sürüm politikası [ÖNERİ]:** yedekler ve WAL/PITR **35 gün** sonra düşer. KEK **R = 30 günde bir** yeni sürüme döner, blob'lar yeniden sarılır (veri yeniden şifrelenmez). **Eski KEK sürümü, yeni sürüme geçişten en geç 35 gün sonra yok edilir.** `K_scope` imhasında: (i) canlı DB'de blob anında silinir, servis çözemez; (ii) kendi yedeklerimiz en geç **35 gün** içinde düşer; (iii) çıkarılmış/saklanmış yedek kopyası eski KEK sürümü imhasıyla en geç **R+35 = 65 gün** içinde açılamaz olur. **X = 65 gün;** hukuk teyidi gerekir (Açık 5). KMS silme/bekleme yeteneği **doğrulanacak** (Açık 4).
3. **DEK kapsamı = `chat` (sabit):** kalıcı `chat_id`; kayıt bağı, merge, convert, bağ düzeltmesi, `patient_id` değişiminden etkilenmez. Gruplar da `chat`.
   - **Kişi silme talebi:** kişiye ait sohbetler (bağ tarihçesi ve `messages.patient_id`'den hesaplanır) bulunur; **o sohbetlerin `K_scope`'ları imha edilir** (C-3). Sohbet yalnızca o kişiye aitse bu yeterlidir.
   - **Paylaşılan/grup sohbet:** başkalarının mesajı da varsa sohbeti imha etmek onların verisini yok eder; kişinin içeriği **`redact`/`correct` revizyonuyla** işlenir (görünür gövde en son revizyon; orijinal şifreli kalır, `audit.view` ile okunmaz, C-4). **Bu silme değil erişim kısıtıdır;** orijinal aynı `K_scope` altında durur. Gerçek silme için kalan mesajları yeni `K_scope'` altına yeniden yazıp eskisini imha etmek mümkündür (maliyetli, hata riskli). Hangisi yasal silme sayılır: **Açık 2**.
4. **`content_hash` çıplak özet olmaz:** tenant başına anahtarlı HMAC (KMS) veya hiç (Açık 6); `previous_content_hash` aynı.
5. **Giden mesajlar** gönderimden önce şifrelenerek yazılır (`client_message_id` idempotency); cihaz yansıması aynı yoldan; taslak sunucuda saklanmaz (Açık 7).
6. **Okuma:** yalnızca `packages/access` onayından sonra sunucuda çözülür; çözülmüş gövde log/hata/kuyruk/Zoho'ya gitmez; çözmeden önce `content.view` ve görüntüleme audit'i.
7. **Medya:** `encrypted=true` zorunlu, aynı `K_scope`, `retention_until` dolu. Nesne deposunda sürümleme/yedek kapalı veya imhada sürümler de silinir; depo yedeği de 35 gün penceresindedir.
8. **Kişisel tanımlayıcılar (Y-4, N-10).** Bu tablolar değiştirilebilirdir; imha anahtar imhasıyla değil **satır silme/anonimleştirme + blind index silme** ile yapılır, yedek penceresi geçerlidir. Alanlar tenant **PII DEK'i (`K_pii`**, KEK ile sarılı, `data_keys`'te) ile şifrelenir; arama tenant HMAC anahtarlı **blind index** ile (anahtar KMS'te; telefon E.164):
   | Tablo.kolon | Koruma | İmha |
   |---|---|---|
   | `contacts` telefon/ad, `patients` ad, `chats.peer_*` | `K_pii` şifreli + `*_bidx` | Satır anonimleştirme, bidx silme |
   | `contact_identities` (`wa_id`/`lid`/`jid`/`phone`) | `K_pii` şifreli + bidx; düz değer yok | Satır + bidx silme |
   | `chat_group_participants` (üye telefon/ad) | `K_pii` şifreli + bidx; üyeden contact türetilmez (ADR-010 4.3) | Üye talebinde satır silme; grup imhasında toptan |
   | `zoho_record_requests` | Kalıcı: yalnızca idempotency anahtarı, durum, `record_id`, zaman; **ad/telefon tutulmaz**; ham gövde B-6 (sealed, TTL) | Gövde TTL ile |
   | `lead_creation_log` | Yalnızca opak kimlik + zaman + sayaç; PII yok (test) | Politika |
   | `channels.phone_e164` | `K_pii` şifreli + bidx; tenant kapsamlı UNIQUE bidx üzerinde (ADR-010 küresel UNIQUE notu) | Kanal silme / tenant kapanışı |
   Kapsam dışı bırakılan alan gerekçeyle `security`'ye yazılır (ADR-007 S5). Kişi bazlı crypto-shredding yoktur (K25).
9. **Arama:** şifreli gövde tam metin aramayı kapatır (T-25); arama meta ve blind index üzerinde; içerik arama Açık 8.
10. **Secret DB'ye konmaz:** KEK, HMAC anahtarı, OAuth/Zoho token, QR oturum ve MFA sırları yalnızca `secret_ref`/`key_ref`. **İstisna:** `data_keys`'teki **sarılı** blob (KEK'siz açılmaz). Şema incelemesinde "açık materyal kolonu yok" kontrolü.
11. **Kota (O-4):** tenant başına gelen trafik, depolama, KMS çağrı bütçesi (`K_scope` önbelleği kısa TTL, diske yazılmaz). Aşımda ham olay yine kaydedilir, işleme ertelenir, alarm; komşu tenant korunur. Değerler [ÖNERİ].

### B. Ham payload TTL, epoch anahtarı, arındırma
1. Ham payload geçici tampondur; kalıcı içerik yalnızca şifreli `messages`'tadır.
2. **Yazarken koruma (N-2):** ham gövde **zaman-epoch'lu** kamu anahtarıyla sealed zarfa konur: her epoch (**E = 7 gün** [ÖNERİ]) ayrı anahtar çifti, özel anahtar worker/KMS'te. **Dürüst not:** bu anahtar **sohbet anahtarına bağlı değildir;** `K_scope` imhası ham payload'ı okunamaz kılmaz. Ham kopyanın imhası TTL + epoch anahtarı imhasıdır (B-7). Dağıtım **doğrulanacak**.
3. **Arındırma:** olay `processed` ve şifreli `messages` commit edildikten sonra kişisel/içerik alanları (metin, ad, telefon/`wa_id`, konum, medya açıklaması) çıkarılır; iskelet kalır.
4. **TTL [ÖNERİ]:** `processed` 7 gün; `failed/orphan` üst sınır 30 gün (Açık 3).
5. Arındırma `apps/worker`'da, idempotent, parti; içeriksiz log; toplu audit.
6. **`zoho_owner_events` (tek tanım):** ham gövde B-2..B-5'e aynen tabidir (`payload_enc`, 7/30 gün, `payload_scrubbed_at`); tablo ADR-008 `0008`, TTL kolonları `0014`. Geçersiz token'lı gövde yazılmaz. QR ham olayları ve Zoho kayıt isteği/yanıt gövdeleri de aynı.
7. **Epoch anahtarı imhası:** epoch bitip en uzun TTL (30 gün) dolunca epoch özel anahtarı imha edilir; ham kopya (yedek/WAL'daki eski UPDATE sürümleri dahil) en geç **E+30 = 37 gün** içinde okunamaz olur. Kısa ömürlü partition DROP [ÖNERİ, `security`]. Kişi talebinde bu pencere hızlandırılamaz (iddiaya dahil, C-5). `failed` olay 30 günü aşarsa yeniden işlenemez (Açık 3).
8. Test yalnızca sahte veriyle; arındırılmış payload'da telefon/ad/metin deseni kalmaz.

### C. Append-only, imha, yedek, izinler
1. **Append-only:** `messages`, `message_revisions`, `audit_logs`, `chat_owner_history` UPDATE/DELETE'e kapalı. Revizyon aynı `K_scope` altında şifreli yeni içerik taşır; görünür gövde = en son `correct`/`redact`, yoksa `messages.content`.
2. **İmha kapsamı:**
   | Veri | İmha yöntemi | Not |
   |---|---|---|
   | Mesaj + revizyonlar | `K_scope` imhası; paylaşılan/grup A-3 | Satır kalır, okunamaz |
   | Medya (`media_objects` + depo) | Aynı `K_scope`; nesne ve sürümler ayrıca silinir | Depo yedeği 35 gün |
   | PII kolonları, ADR-010 tabloları | Satır silme/anonimleştirme + bidx silme (A-8) | Yedek 35 gün |
   | Blind index | Satırla silinir; HMAC anahtarı KMS'te | Artık risk: yedek + HMAC anahtarı ele geçerse eşitlik doğrulanır |
   | Audit referansları (`chat_id/patient_id` UUID) | **Silinmez**; içerik/telefon taşımaz (test) | Takma kimlik; Açık 5 |
   | `chat_owner_history` | Silinmez; kullanıcı anonimleşir (C-9) | |
   | Zoho kopyası | **izgi silmez** (tenant kendisi); `zoho_record_requests`/K5 özetinden "Zoho'ya ne gitti" raporu | Kapsam dışı bildirilir |
   | **Ham payload** (`webhook_events`, `zoho_owner_events`) | TTL + **epoch anahtarı imhası (B-7); `K_scope` imhasıyla okunamaz olmaz** | **İstisna:** en geç 37 gün |
   | **Yedekler/WAL** | 35 gün sonra düşer; sarılı blob KEK sürümü yaşadığı sürece açılabilir (A-2d); geri yüklemede defter uygulanır; eski KEK sürümü ≤ 65 gün (A-2f); **ham payload istisnası: epoch anahtarı, ≤ 37 gün** | "En geç X gün" |
3. **`legal_erase` / kişi silme = `K_scope` imhası:** blob silinir (`data_keys`), `message_revisions` (`legal_erase`) + audit + defter kaydı; talep KVKK sorumlusu, onay CEO 7d (ADR-006 14c, `approved_by`). Paylaşılan/grup: A-3.
4. **İzinler (ADR-006 1a/14a sözlüğü esastır):** `data.export`, **`data.erase`** (imha talebi/onayı), `retention.manage`, `legal_hold.manage`. Önceki `erasure.request/approve` adları kaldırıldı: talep = KVKK sorumlusu rolünün `data.erase` eylemi; onay = ADR-006 7d CEO onayı (başlatandan farklı, yaşlanmış, WebAuthn). Ayrı onay izni gerekirse **[ÖNERİ, ADR-006'da yok] `data.erase_approve`** (Açık 11). Hiçbiri CEO/Admin tavanında örtük değil (ADR-006 1c); hepsi step-up + audit. **Redakte orijinal** `audit.view` ile okunmaz; okuma için **[ÖNERİ, ADR-006'da yok] `content.view_redacted`** (step-up, audit, ikinci CEO bildirimi); ADR-006'daki `content.view_restricted` (kısıtlı işaretli sohbet) ile karıştırılmaz (Açık 11).
5. **Yedek ve WAL:** (a) açık `K_scope`/KEK yedeğe girmez, **sarılı blob girer** (A-2d); (b) KEK sürümü imhası anahtar yedeklerinden de uygulanır; (c) veri yedeği **35 gün**; (d) geri yüklemede servis açılmadan defter yeniden uygulanır; (e) WAL arşivi şifreli, 35 günü aşmaz, PITR penceresi hukuka bildirilir; (f) **iddia: kendi yedeklerimiz en geç 35 gün, saklanmış yedek kopyası anahtarla en geç 65 gün, ham payload en geç 37 gün;** hukuk teyidi (K25). Kurtarma sınavı Faz 4.
6. **İmha defteri DB dışında:** otorite, **object lock (WORM) açık depoda imzalı** defterdir (`scope_ref`, tür, talep/onay kimlikleri, KMS olay kimliği, zaman; yalnızca opak referans). `data_keys.state` önbellektir, geri yüklemede defterden kurulur. **Kanıt:** (a) blob silme + KEK sürümü yok etme olayı (sağlayıcı günlüğü [doğrulanacak]); (b) defter kaydı; (c) imha sonrası örnek mesajın çözülemediği test kaydı (içeriksiz); (d) yedek penceresi dolana dek **kısmi imha** izlenir (`backups_expired_at`). Silme geri alınamaz.
7. **Bekleme ve iki kişi:** `K_scope` imhası KVKK sorumlusu talebi + CEO onayı + **7 gün** bekleme [ÖNERİ]; operatör geri alma penceresi ADR-006 14c. **Tenant kapanış (KEK) imhası:** 7 gün bekleme + tenant dışı doğrulama (operatör ayrı kimlik + tenant CEO'larına bağımsız bildirim), bekleme süresinde iptal edilebilir; KMS bekleme penceresi ayrıca işler. [yorum: Açık 11]
8. **Legal hold:** `legal_holds` (tenant, kapsam, neden, açan, bitiş). Hold varken `K_scope` imhası, süre dolum imhası ve B-4/B-7 payload imhası o kapsamda durur (ham payload epoch anahtarı da korunur [ÖNERİ]). Açma/kaldırma `legal_hold.manage` + step-up + ikinci CEO bildirimi + audit. Çatışma: Açık 5.
9. **`audit_logs`, `chat_owner_history`** içerik taşımaz, imhadan sağ çıkar; kullanıcı silinirse anonimleştirilir.
10. **Saklama (K18/K22/K25):** varsayılan **süresiz**; süre tenant politikasıdır (`retention_policies`: mesaj, medya, audit; kapsam hat/tür/etiket; `retention.manage` + step-up + audit). Süre dolunca sessiz imha yok: onaylı kuyruk (C-3, C-7). Değerler **[AÇIK, T-29 b]**.

### D. ADR-004'ün neyi değiştirdiği
ADR-004 silinmez; insan onayıyla üstüne not: "**Revize edildi (2026-12-06): 'messages.content yazılmaz' ve 'Risk / açık işler' ilk maddesi ADR-009 ile değişmiştir.** Diğer maddeler geçerlidir." `content` şifreli yazılır (A); payload sealed, TTL'li, epoch anahtarıyla imha (B); Zoho'ya yalnızca K5 özet alanları (ADR-008 A-3). Değişmeyenler: iş sözleşmesi (yalnızca `webhook_events.id`), logda içerik yok, `ON CONFLICT DO NOTHING`, tek transaction; anahtar erişilemezse geri alınır, düz yazılmaz.

### E. Mevcut veri
Faz 1 `messages.content` NULL (sahte veri); geçmişe dönük doldurulmaz; payload TTL dolmuşsa kaynak yok (Açık 9).

### F. Filtre/gizleme veri modeli yeri (uygulanmaz)
Şahsi konuşma yasağı politikadır; yansıyan her şey saklanır; aydınlatma/onay ve filtre hukuk teyidine bağlıdır (K14, T-29 b). Sonraki faz: `chats.peer_cc`, `peer_prefix`, `visibility_state` (`normal|hidden|restricted`), `chat_filter_rules`; filtre silmez, görünürlüğü daraltır. Grup üyesi üçüncü kişi: talepte A-3; hukuki dayanak Açık 5.

## Neden
- K25 iki gerçek ihtiyacı karşılar: şirket kapanışı (KEK) ve kişi talebi (sohbet DEK'i); mesaj başına türetme ve kişi bazlı anahtar ek karmaşıklıktır.
- Sarılı DEK'i DB'de tutmak işletmeyi basitleştirir; bedeli yedekte KEK yaşadığı sürece açılabilmesidir; yedek penceresi, KEK sürümü, defter ve "en geç X gün" iddiasıyla sınırlanır.
- Ham payload'ı `K_scope`'a bağlamak sıcak yolu KMS'e bağlar; epoch anahtarı bunu önler, bedeli ayrı kısa pencere (37 gün).

## Alternatifler
Gövdeyi saklamamak (K13/K18 ile uyumsuz); yalnızca TDE; UPDATE ile silme (kural 2); 14 gün karantina (K18/K25 reddetti); mesaj başına HKDF'li üç katman ve kişi bazlı DEK (K25 reddetti); sarılı DEK'i DB dışında tutmak (işletme maliyeti); imha defterini DB'de tutmak (geri yükleme imhayı siler); tek global KEK; ham payload'ı sohbet DEK'iyle şifrelemek.

## Riskler
- Anahtar/defter kaybı = veri kaybı; KMS/hosting belirsiz (ADR-007).
- **Yedek + KEK sürümü erişimi olan taraf imha sonrası 35 güne (sızmış kopya için 65 güne) kadar sarılı DEK'i açabilir;** hukuk "en geç X gün" iddiasını reddederse model değişir (Açık 5).
- Ham payload penceresi (37 gün) sohbet imhasından bağımsız.
- Paylaşılan/grup sohbette `redact` silme değildir; yeniden şifreleme hata riskli (ikinci kişi onayı, test).
- PII silme satır düzeyinde, yedek penceresi geçerli; blind index artık riski.
- Kalıcı saklama + grup + kişisel yazışma: KVKK maruziyeti (kural 1). Zoho kopyası izgi tarafından silinmez; geçiş penceresinde düz payload (T-22).

## Açık noktalar
1. **[AÇIK]** Saklama süreleri ve dolum imhası (K22); ham payload 7/30 gün ve E=7.
2. **[AÇIK]** Paylaşılan/grup sohbette kişi talebi: `redact`/`correct` (orijinal şifreli kalır) yeterli mi, yoksa kalanın yeni `K_scope'` altına yeniden şifrelenmesi mi gerekir; hangisi KVKK silme sayılır.
3. **[AÇIK]** `failed/orphan` payload üst yaşı ve yeniden işleme.
4. **[AÇIK]** KMS/HSM, hosting (Türkiye K9), anahtar sürümü silme bekleme/geri alma yeteneği **[doğrulanacak]**; defter için object lock'lı depo.
5. **[AÇIK]** Hukuk: **"en geç X gün" iddiası (yedek 35, saklanmış kopya 65, ham payload 37) KVKK'ya uygun mu (K25)**; geniş içerik erişimi (K15), grup/üçüncü kişi, çalışan aydınlatma/onay, filtre, yurt dışı aktarım, legal hold yanıtı, audit referanslarının takma kimlik sayılması.
6. **[AÇIK]** `content_hash`: HMAC mı, hiç mi.
7. **[AÇIK]** Gönderilmemiş taslak sunucuda tutulsun mu.
8. **[AÇIK]** İçerik arama gerekli mi.
9. **[AÇIK]** Faz 1 test mesajları ve geçmiş göçü.
10. **[AÇIK, T-29 b]** K14 ile K18 çelişkisi.
11. **[AÇIK]** Kapanış imhasında "tenant dışı doğrulama" ve 7 gün yorumu; ADR-006'da olmayan iki ad (`content.view_redacted`, gerekirse `data.erase_approve`) eklensin mi; ADR-006 14c'deki "ADR-009 C-4" atfı legal hold için C-8 olmalı.
12. **[AÇIK]** R=30 gün, yedek 35 gün değerleri; `K_pii` ve `channels.phone_e164` şifreleme kapsamı onayı.
13. **Doğrulanacak:** AEAD/nonce sınırı, asimetrik zarf, KMS gecikmesi/silme olayları, partition DROP ve yedek davranışı, nesne deposu sürüm/yedek, Meta/Zoho saklama süreleri.

## Etkilenen dosyalar ve tablolar
- Belge: ADR-004 (onay sonrası not), `docs/karar-kaydi.md` (K25), `docs/takip.md`, ADR-002 (crypto-shredding notu), ADR-006 (14c atfı, iki öneri ad), ADR-007 (K3 bu ADR'ye atıf yapar), ADR-010 (PII şifreleme, `channels.phone_e164`), `docs/api/openapi.yaml` (çözülmüş içerik yalnızca yetkili yanıtta).
- **Taslak migration (yazılmadı; `0012–0016`; insan onayı):**
  - `0012_message_encryption_columns`: `messages.scope_ref`, `content_alg`, `kek_version`.
  - `0013_message_revisions_content`: şifreli `new_content`, `new_scope_ref`, `new_content_alg`; CHECK: `legal_erase` içerik taşımaz.
  - `0014_payload_protection_ttl`: `webhook_events.payload_enc`, `payload_epoch`, `payload_scrubbed_at`; `payload` NOT NULL gevşer; `zoho_owner_events` aynı kolonlar; `payload_epochs` (epoch, `key_ref`, imha zamanı; materyal yok); `(status, received_at)` dizini.
  - `0015_encryption_keys_retention_quotas`: `tenant_keks` (`kms_key_ref`, `kek_version`, durum), **`data_keys`** (tür `chat|pii`, opak `scope_ref`, **sarılı blob**, `kek_version`, durum önbelleği; otorite DB dışı defter), `legal_holds`, `retention_policies`, `erasure_requests`, `tenant_ingest_quotas`.
  - `0016_pii_encryption_and_chat_filter`: A-8 kolonlarının şifreli + `*_bidx` hâli (ADR-010 `0027/0028/0031` ile eşgüdüm); `chats.peer_cc`, `peer_prefix`, `visibility_state`; `chat_filter_rules`.
  - `izgi_app` yetkileri dar; append-only tablolarda UPDATE/DELETE yasağı korunur; `data_keys`/retention dar kimlikle yazılır (ADR-007 K0); defter ayrı kimlikle DB dışına yazılır.
- Kod (yazılmaz, Faz 2): `packages/crypto` (yeni paket onayı), `apps/worker`, `apps/webhook`, `packages/access`, `packages/database`.
