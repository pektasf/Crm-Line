# ADR-008: Sohbet ↔ Zoho kaydı bağı, kayıt açma, widget kimliği ve Zoho owner senkronu
Durum: Taslak, K19/K23/K24 ve `security` yeniden inceleme bulgularına (T-30) göre revize edildi (2026-12-06). **`security` yeniden incelemesi ve insan onayı gerekli** (yetki, Zoho, şema). Kod ve migration yazılmaz (kural 3, 5). Kaynak kararlar: K1, K2, K4, K10, K13–K24; takip T-24, T-28 (d, f), T-29 (c, d), T-30. Bağlı ADR'ler: ADR-002, ADR-006, ADR-007, ADR-009, ADR-010. Doğrulama kaynağı: `docs/dogrulama/zoho-owner-widget.md` (kural 9).

Etiketler: **[doğrulanacak]** resmî kaynakla/sandbox'ta teyitsiz, kod kararına dayanak olmaz. **[ÖNERİ]** onay bekler. **[AÇIK]** varsayım yapılmaz.

## Ortak sözlük (ADR-006/007/009/010 ile aynı)
- Migration aralıkları: ADR-008 `0005–0011`, ADR-009 `0012–0016`, ADR-006 `0017–0020`, ADR-007 `0021–0025`, ADR-010 `0026–0031`.
- `messages.origin ∈ platform | device | unknown` (tanım yalnızca burada, A-9; yön ayrı kolon `direction`). `chats.chat_kind ∈ direct | group` (tanım burada). Mesaj tekilliği `(channel_id, channel_message_id)`.
- `chat_owner_history.source ∈ user | auto | zoho_sync | ui | line_owner | user_left | escalation` (C-4).
- `zoho_owner_events` TTL/arındırma alanlarının tanımı yalnızca ADR-009 B-6 ve `0014`'tedir; bu ADR atıf yapar.

## Revizyon notu
| Kaynak | Değişiklik | Durum |
|---|---|---|
| K19 (son), K24 (1) | izgi'de CRM onay/teyit kuyruğu **yok**: `link.review`, "CRM onayı bekleyen", `chat_link_reviews`, Lead "bekleyen" akışı kaldırıldı. Mükerrer/teyit Zoho'nun işi. Kayıt açma A: izgi kayıt verisini Zoho'ya iletir, dönen `record_id`'yi bağlar. Y-5/O-9 önlemleri A-3..A-5'te | Tasarım düzeyinde; Zoho davranışı [doğrulanacak] |
| K23 | Geçmiş sohbetler alınır, **kayıt açmaz**, telefonla Zoho kayıtlarına eşlenir (A-4) | Tasarım düzeyinde; eşleşme kuralı [doğrulanacak] |
| K20, K24 (3), Y-2 | `auto` korunur. Own-only rolde atama görüşü genişletebilir: **kabul edilen risk** + audit + kullanıcı başına günlük sınır + CEO/Admin uyarısı. C-3 test 4 totolojisi düzeltildi (bağımsız referans model, ayrı own-only testleri) | Tasarım düzeyinde |
| Y-6, K24 (4) | Widget'ta içerik ve owner gösterme Zoho kullanıcı kanıtı doğrulanana kadar **kapalı**; bağ mekanizması tek yerde (B-6); meta yetki hesabından sonra | Tasarım düzeyinde; kanıt [doğrulanacak] |
| O-10 | Zoho bildirim ucu: oran sınırı, kayıt başına sınır, amplifikasyon koruması (C-6) | Tasarım düzeyinde |
| O-2 | Tenant kapsamlı UNIQUE'ler ve var-yok sızıntısı/squatting notu (D) | Tasarım düzeyinde |
| K17, K18, K21 | Tenant bağlı tablolar; kalıcı saklama; WebAuthn yalnızca panelde | Önceki kararlar korundu |

## Bağlam
K13: sohbetler Zoho'ya aktarılmaz, platformda izlenir/yazılır; her sohbet bir Zoho kaydına bağlıdır; widget aynı sohbeti gösterir. K17: tenant başına Zoho bağlantısı. K18: hat olduğu gibi yansır, kalıcı saklanır. Değişmezler: `chat_id` kalıcıdır; chat ≠ hasta; sahiplik tarihçelidir; erişim hesaplanır (kural 4); Zoho merge `chat_id`'yi değiştirmez.

Mevcut şema: `patients (organization_id, zoho_module, zoho_id)`, `chat_patient_links` (tarihçeli, sohbet başına tek güncel), `chat_owners` (tarihçeli), `users.zoho_user_id`. `chats.zoho_record_id` kolonu eklenmez.

## Karar

### A. Sohbet ↔ kayıt bağı ve kayıt açma (K19, K23, K24)
1. **Tek doğru kaynak `chat_patient_links`** (`valid_to IS NULL`). Kayıt kimliği `(organization_id, zoho_module, zoho_id)`; yalnızca `record_id` yetmez (modüller ayrı ID uzayı, tenant'lar arası çakışma). Şimdilik Leads (T-12). Tek kayıt çok sohbet olabilir; sohbetin tek güncel bağı vardır.
2. **Bağ değişimi** yeni satırdır (eski `valid_to=now()`, tek transaction, audit); düzeltme `link_reason='correction'`. Geçmiş mesajların `patient_id`'si değişmez. (Yanlış bağ düzeltmesinin şifreleme kapsamına etkisi: ADR-009 A-3.)
3. **Kayıt açma (A).** Hatta hiç sohbeti olmayan biri yazarsa:
   1. **Tetik (dar):** yalnızca `chat_kind='direct'`, **canlı** akıştan (geçmiş senkron işaretli değil, ADR-010 `gecmis`) gelen ve karşı tarafın **en az bir gelen mesajını** içeren yeni sohbet. **Dışlananlar (kayıt açmaz):** grup, geçmiş senkron, yalnızca danışmanın yazdığı giden-başlatılmış sohbet, status, yayın listesi, hattın kendi numarası. Sohbet bunlarda da izgi'ye yansır ve saklanır (K18).
   2. Sohbet + `chat_id` oluşur; **owner = hattı bağlayan danışman** (`reason='line_owner'`, audit `actor_type=system`). Atama erişim vermez (C-3).
   3. izgi, Zoho'ya **kayıt oluşturma isteği** iletir (outbox işi). **Sabit alan listesi:** telefon (E.164), ad (WhatsApp görünen adı), kaynak etiketi (sabit değer). Başka alan (mesaj metni, e-posta, kişi/grup bilgisi) gitmez; liste yalnızca kod+ADR değişikliğiyle genişler. Owner = danışmanın Zoho kullanıcısı (`users.zoho_user_id`); eşleme yoksa istek atılmaz, sohbet kayıtsız kalır, uyarı üretilir.
   4. **Değer kaçışı (formül/CSV enjeksiyonu, workflow):** telefon yalnızca doğrulanmış E.164; ad Unicode normalleştirilir, kontrol karakterleri atılır, uzunluk sınırlanır, `= + - @` ve sekme/CR ile başlayan değerin önüne etkisizleştirici karakter konur, HTML/markup işaretleri kaçışlanır. Ad kullanıcı kontrollü sayılır: Zoho workflow/otomasyon kuralları adı komut/şablon girdisi olarak kullanmamalı (tenant yöneticisine uyarı belgesi). Test: enjeksiyon örnekleri (sahte veri) Zoho isteğinde etkisizleşir.
   5. **Idempotency:** `(organization_id, contact_id)` (ADR-010 `contacts`) başına tek istek; aynı kişinin sonraki mesajları ikinci istek üretmez.
   6. **Sınırlar [ÖNERİ, pilotta ölçülür; tenant başına ayarlanır, yalnızca `system.manage`+step-up]:** hat başına **günde 25, saatte 8**, tenant başına **günde 100** kayıt isteği; %80'de CEO/Admin uyarısı. Aşıldığında sohbet yine kaydedilir ve danışman yazabilir, **istek atılmaz** (izgi'de bekleme/onay kuyruğu yok), alarm üretilir; sonradan Zoho'da elle açılan kayda bağlanma yolu Açık 3.
   7. **Zoho mükerrer denetimini kendisi işletir.** izgi mükerrer **aramaz** ve eşleşme kararı vermez; yanıtın döndürdüğü/ilişkili `record_id`'yi okuyup `patients` upsert + `chat_patient_links` (`link_reason='crm_create'`) ile bağlar. Zoho mevcut kayda bağladıysa o kaydın ID'si alınır. Onay/teyit Zoho'da yapılır.
   - **[doğrulanacak, kural 9; K2 sonrası sandbox]:** (i) Zoho mükerrer kuralı API ile oluşturmada çalışır mı; (ii) hangi alanlara bakar; (iii) yanıt biçimi (`DUPLICATE_DATA`, mevcut kayda ekleme, başarıda hangi ID); (iv) şirketin mevcut ayarı. Yanıt ID vermiyorsa A-3.7 işlemez ve çözüm ürün sahibine açık soru olur (izgi'ye arama mantığı yüklemek varsayılan değildir).
   - **[AÇIK] Zoho'da spam kararı:** spam sayılan numaranın Zoho'daki kaydı silinsin/işaretlensin mi, kim yapar (Lead silme/işaretleme politikası). izgi yalnızca kendi tarafında sohbeti `visibility_state` ile gizleyebilir (ADR-009 F), sohbeti silmez.
4. **Geçmiş sohbetler (K23):** hat bağlanınca alınan geçmiş sohbetler **yeni kayıt açmaz**. Numara E.164'e normalleştirilir (boşluk/ülke kodu/`0` öneki kuralları [doğrulanacak]) ve tenant'ın Zoho kayıtlarının telefon alanlarıyla eşlenir (arama yolu: Zoho Search API/COQL, alanlar [doğrulanacak]); eşleşme `link_reason='history_match'` ile bağlanır. **Birden çok kayıtla eşleşme kuralı [doğrulanacak]:** karar verilene kadar tek eşleşme bağlanır [ÖNERİ], çoklu eşleşmede **bağlanmaz**, sohbet kayıtsız kalır ve audit'e yazılır. Eşleşme **yalnızca telefonla** yapılır (ad ile eşleştirme yok: yanlış eşleşme). Eşleşmeyen sohbet kayıtsız kalır.
5. **Gruplar:** Zoho'ya kayıt açılmaz, `patients`/bağ oluşmaz; yalnızca izgi arayüzünde görünür. Gruba manuel bağlama **[AÇIK]**. Grup üyesi üçüncü kişiler: T-29 (b).
6. **Zoho'da silme:** `chat_id` ve sohbet değişmez; `patients` satırı kalır (`zoho_deleted_at`), bağ kapanır (`closed_reason='record_deleted'`), sohbet kayıtsız kalır ve uyarı üretilir (kuyruk değil). Günlük uzlaştırma yakalar.
7. **Merge:** master ID kalır (doğrulandı). Silinen kaydın bağlı sohbeti master'a taşınır: eski bağ kapanır (`closed_reason='merged'`), `link_reason='merge'` ile yeni bağ; `chat_id`, mesajlar, sahiplik değişmez. Arayüzden merge'de olay/master bulma yolu [doğrulanacak]; bulunamazsa sohbet kayıtsız kalır, uyarı üretilir. **Merge sonrası ilk owner farkı:** yapısal olay olarak kuyruğa alınmaz; atama yapılmaz, audit + CEO/Admin uyarısı yazılır, taban owner güncellenir (C-7).
8. **Lead → Contact:** yeni ID (doğrulandı); bağ `link_reason='convert'` ile taşınır; arayüz dönüşümünde bildirim [doğrulanacak]. Contacts'a geçiş T-12.
9. **Mesaj kaynağı ve türü (ortak sözlük tanımı):** `messages.origin`: `platform` = izgi panelinden gönderim; `device` = bağlı cihazdan (danışmanın telefonu) giden veya cihaz akışından gelen yansıma; `unknown` = ayırt edilemeyen. Gelen/giden `direction`'dan okunur. `chats.chat_kind`: `direct|group`. Danışmanın telefonundan yazdığı mesajı kimse engellemez; `sender_user_id` boş olabilir. Kolonlar `0011`'dedir (`messages` UPDATE'e kapalı).
10. **Terminoloji:** şema adı `patients`; ürün dilinde "Zoho kaydı". Lead gerçek hasta olmayabilir.

### B. Widget kimliği ve yetkisi (kural 4, K10, K17)
1. Widget'tan gelen kullanıcı/kayıt beyandır. `POST /widget/session` ile kısa ömürlü belirteç (≤15 dk, iptal edilebilir, Authorization başlığı) istenir; sunucu kullanıcıyı Zoho'da kendisi doğrular (`zoho_proof` biçimi **[doğrulanacak]**) ve `users.zoho_user_id` ile eşler; eşleşmeyen/pasif reddedilir.
2. **Tenant doğrulaması (K17):** `widget_install_id` yalnızca arama anahtarıdır, yetki değil. Sunucu: (a) kurulum → tenant; (b) tenant'ın **kendi** Zoho bağlantısıyla (`secret_ref`) kullanıcı/kaydı çeker; (c) Zoho kuruluş kimliği tenant'ın bağlı kuruluşuyla eşleşmeli (alan [doğrulanacak]). Belirteç `organization_id` taşır; sorgular RLS ile sınırlı. Başka tenant'ın `record_id`'si tek tip "boş" yanıt döner. `zoho_user_id` eşlemesi ADR-006 11e kurallarına tabidir.
3. **Kayıt kimliği yalnızca "hangi sohbetlere bakılsın" sorgusudur:** `module + record_id` → `patients` → bağlı sohbetler; **her sohbet için** ayrı yetki hesabı (ADR-006). Zoho'da kaydı görmek yetki değildir.
4. Bağlı sohbet yoksa boş; widget okuması `patients`/sohbet oluşturmaz. "Var ama yetkin yok" ile "yok" ayırt ettirilmez.
5. Widget belirteci salt okunurdur; gönderme/step-up yok (açılırsa aynı `chat.send`, hız sınırı, gönderim anı yetki hesabı; T-25).
6. **İçerik ve owner gösterimi ve bağ mekanizması (tek yer).**
   - **Varsayılan KAPALI:** Zoho kullanıcı kanıtı (`zoho_proof`) ve Zoho↔platform kullanıcı eşlemesi sunucuda **doğrulanana kadar** widget **içerik ve owner göstermez**; yalnızca sabit tanıtım metni ve panele bağlantı (kayıt kimliğiyle derin bağlantı) sunar. Bu durumda sohbetin varlığı bile gösterilmez (var-yok sızıntısı yok); yetki hesabı panelde, panelin kendi MFA'lı oturumunda yapılır.
   - **Açılış koşulu:** kanıt doğrulandıktan sonra (Açık 7) içerik şu bağ ile açılır: aynı tenant ve aynı kullanıcı için **MFA ile (CEO/Admin: WebAuthn, K21) açılmış canlı bir `panel` oturumuna** widget belirteci **tek kullanımlık, kısa ömürlü bağ koduyla** bağlanır; kod kullanıcı+tenant+widget kurulumuna bağlıdır, oturum cihaz bağlıdır (ADR-006 11e ile aynı mekanizma). Panel oturumu sona erer/MFA düşerse belirteç anında iptal olur.
   - **Sıra:** yetki hesabı → sonra meta (sohbet var, owner, durum) → sonra içerik. Meta de yetki hesabından önce gösterilmez.
7. İçerik görüntüleme ADR-007/ADR-009 kontrollerine tabidir: çözmeden önce audit, filigran, `frame-ancestors` yalnızca Zoho alanları (liste [doğrulanacak]), CSP.

### C. Zoho owner değişimi → sohbet owner'ı (K20, K24)
1. **Yön tek:** Zoho kayıt owner'ı → sohbet owner'ı. Platformdaki değişim Zoho'yu değiştirmez.
2. **Kip `auto` (VERİLDİ).** Ayar iki durum: `auto` (varsayılan), `off` (acil durdurma; `system.manage`+step-up, audit). Sohbet düzeyinde `pin` [ÖNERİ]. **Hata durumu bekleme kuyruğu** vardır (eşlenemeyen, çözülemeyen, frene/sınıra takılan olaylar uygulanmaz, sebep kodlu listelenir); bu bir öneri-onay modu değildir.
3. **Erişim ilişkisi, `auto` ve own-only (K20/K24, Y-2).**
   - **Tanım (bağımsız referans model).** `ceiling_ok(u, c)` = kullanıcının kalıcı `role_assignments`'ından gelen `chat.view` izni **ve** rolün kapsam tavanı c'nin hattını/birimini/ekibini kapsar. Hesaplanırken **owner satırı, "yalnızca sahibi olduklarım" bayrağı ve atamayla doğmuş hiçbir grant/handover dikkate alınmaz**; yalnızca atamadan önce var olan, süresi dolmamış `chat_grants` girer.
   - **Kural.** Erişim = izin ∩ kapsam (ADR-006). `chat_owners` `ceiling_ok` **dışına** erişim açamaz. **Kabul edilen risk (K24 3):** "yalnızca sahibi olduklarım" rolündeki kullanıcıya `auto` atama, `ceiling_ok` içinde kalarak görüşünü **genişletir** (Zoho owner'ı değişince kullanıcı o sohbeti görür). Bu risk şu önlemlerle kabul edilir: (i) her atama `chat_owner_history` + audit'e yazılır (kaynak, olay, `recipient_ceiling_ok`, own-only mu); (ii) **kullanıcı başına günlük otomatik atama sınırı** (değer [ÖNERİ], pilotta); aşılan atamalar uygulanmaz, bekleme kuyruğuna alınır ve alarm üretilir; (iii) bir kullanıcıya sınır eşiğinin %80'inde ve her sınır aşımında **CEO/Admin uyarısı**; (iv) ele geçirilmiş Zoho hesabıyla toplu kaydırma sınır ve toplu fren (C-12) ile sınırlanır.
   - **`ceiling_ok=false` ise** atama yapılır (K20) ama **içerik görünmez**; erişim servisi reddeder, owner'ın listesinde ve widget'ında sohbet çıkmaz; `grant.manage` sahibine ve CEO/Admin'e uyarı gider. Erişimi yalnızca CEO/Admin ADR-006 yoluyla verir.
   - **Atama anında** `ceiling_ok` yeniden hesaplanır (TOCTOU, ADR-006 8b).
   - **Testle kanıtlanacak koşullar (sahte veri, kod öncesi test):**
     1. Rolsüz kullanıcıya atama sonrası `can_view=false`, `content.view=false`; liste, arama, widget'ta yok.
     2. Kapsam tavanı dışı (başka hat/ekip/birim) kullanıcıya atama sonrası erişim yok.
     3. `chat.view` izni olmayan rolde (yalnızca `chat.send` veya `audit.view`) atama sonrası erişim yok.
     4. **Totolojik olmayan özellik testi.** `ceiling_ok` ve beklenen erişim, üretim `access` koduyla paylaşılmayan, ham `role_assignments/chat_grants/chat_owners` satırlarından hesaplayan **ayrı basit referans modelle** üretilir; rastgele rol/kapsam/owner/grant kombinasyonlarında (a) `access ⇒ ceiling_ok` (owner'dan bağımsız), (b) own-only **olmayan** rollerde owner değişimi `access`'i değiştirmez (metamorfik test: aynı veride owner değiştir, sonuç aynı), (c) `access` hiçbir durumda referans modelin beklenen kümesini aşmaz ve eksik de kalmaz.
     5. **Own-only için ayrı testler:** (a) own-only + `ceiling_ok` içinde owner olunca erişim açılır ve bu açılış tam bir `chat_owner_history` + audit satırıyla eşleşir; (b) own-only + `ceiling_ok` dışında owner olunca erişim açılmaz; (c) owner kaybolunca erişim kapanır; (d) günlük sınır aşımında atama uygulanmaz, kuyruğa düşer, uyarı oluşur; (e) sınır sayacı kullanıcı+gün+tenant kapsamlıdır.
     6. Atama öncesi/sonrası `role_assignments` ve `chat_grants` satır kümeleri aynıdır (sync grant/rol üretmez); handover otomatik açılmaz.
     7. `ceiling_ok=false` atamada history `recipient_ceiling_ok=false`, uyarı oluşur, içerik çözme çağrısı yapılmaz (çözme sayacı).
     8. Atama ile eşzamanlı rol/kapsam iptalinde erişim anında yeniden hesaplanır.
     9. Sahte/yinelenen/sırasız bildirim: owner değeri Zoho API'den okunur; sahte token reddedilir, ham kayıt oluşmaz.
     10. Cross-tenant: A'nın bildirimi/Zoho kullanıcısı B sohbetine owner atayamaz.
     11. `chat_owner_history` ve `audit_logs` UPDATE/DELETE reddedilir (DB testi).
     12. Merge/convert/silme owner atamasını tetiklemez (C-7).
     13. Toplu aktarım freni eşik üstünde atamaları bekleme kuyruğuna alır.
4. **Owner history (K20):** `chat_owner_history` sohbet başına append-only olay tablosu. Alanlar: `organization_id`, `chat_id`, `seq`, `from/to_owner_user_id/team_id`, `source` (ortak sözlük: `user|auto|zoho_sync|ui|line_owner|user_left|escalation`), `reason`, `actor_type` (`user|system|zoho`), `actor_user_id`, `zoho_event_id`, `recipient_ceiling_ok`, `recipient_own_only`, `occurred_at`. Anlamlar [ÖNERİ, ADR-006 ile hizalanır]: `zoho_sync` = Zoho owner olayından atama; `auto` = platform kuralı/ayarıyla Zoho dışı otomatik atama; `user` = yetkili kullanıcı atama/devri; `ui` = yönetim arayüzü düzeltmesi; `line_owner` = hattı bağlayan; `user_left` = ayrılan kullanıcının sohbetlerinin devri; `escalation` = erişimsiz owner eskalasyonu. Her owner değişimi (insan dahil) `chat_owners` güncellemesiyle aynı transaction'da yazılır. Saklama: ADR-009 C-9.
5. **Algılama (aynen, [doğrulanacak] korunur):** (a) Notifications API (`POST /crm/v8/actions/watch`, `Leads.edit`, `notify_on_related_action=false`): `token` ≤50 karakter, **paylaşılan sır, HMAC kanıtı doğrulanamadı**; kanal ≤1 hafta, yenileme işi + uzlaştırma şart; owner alanının bildirimde gelmesi, `notification_condition` ile daraltma, `operation` değerleri, edition uygunluğu (free/trial), sıra/teslim garantisi [doğrulanacak]. (b) Workflow + webhook yedek. (c) Periyodik uzlaştırma (`modified_since`/COQL) güvenlik ağı. Hepsi `{organization_id, module, record_id, kaynak, gözlem_zamanı}` olayına iner; **owner değeri olaydan alınmaz**.
6. **Bildirim ucu ve amplifikasyon koruması (O-10):** tenant'a özel opak bağlantı kimliği + sabit zamanlı token karşılaştırması → ham kaydet → 200 → kuyruk (ADR-003). Token/OAuth/secret DB'de düz tutulmaz (`secret_ref`). Geçersiz token'lı istek kalıcı yazılmaz, **Zoho API çağrısı üretmez** ve ucuz reddedilir. Bildirim → pull-after-notify Zoho API çağrısı üretir; bu bir amplifikasyon yoludur, bu yüzden: (a) **uç başına oran sınırı** (bağlantı kimliği ve kaynak IP başına; aşımda 429, değerler [ÖNERİ]); (b) **kayıt başına sınır:** aynı `(organization_id, record_id)` için bekleyen tek pull işi, pencere içinde yinelenen olaylar birleştirilir (coalescing), kayıt başına dakikalık üst sınır; (c) **tenant başına Zoho API bütçesi** (günlük/dakikalık), aşımda ertelenir ve alarm, 429'da artan beklemeyle; (d) bildirim akışı tenant'ın kanal yenilemesi dışında kontrolsüz büyürse kanal askıya alınıp yalnızca uzlaştırmaya dönülür [ÖNERİ]. Ham gövde TTL'i ADR-009 B-6.
7. **Kenar tetiklemeli:** `patients.zoho_owner_user_id/seen_at` son görülen owner'ı tutar; yalnızca değişimde çalışır (elle devir ping-pong ile ezilmez). **Yapısal olaylar** (merge, silme, Lead→Contact) owner atamasını tetiklemez; owner farkı görülürse **bekleme kuyruğuna alınmaz**: audit + CEO/Admin uyarısı yazılır, taban owner güncellenir, atama bir sonraki gerçek Zoho owner değişiminde olur.
8. **Eşleme ve uygulanamazlık:** Zoho owner → `(organization_id, zoho_user_id)` → kullanıcı. Eşlenemiyor, pasif, ayar `off`, `pin`, bağ yok, ekipte üyelik yok veya günlük sınır aşıldı → uygulanmaz, sebep kodlu bekleme kuyruğuna ve audit'e; sohbet mevcut owner'da kalır, sahipsiz kalmaz. `ceiling_ok=false` bu listede değildir (atanır, uyarı gider).
9. **Uygulama:** tek transaction (`chat_owners` `FOR UPDATE`, kapatma, yeni satır, `reason='zoho_sync'`) + `chat_owner_history` + audit. Eşzamanlı insan devrinde iyimser kontrol, bir yeniden deneme, sonra bekleme kuyruğu.
10. **Bir kaydın tüm sohbetleri** yeni owner'a geçer, her biri ayrı değerlendirilir. Gruplar etkilenmez.
11. **K2 etkisi:** eski owner erişimi izin∩kapsamla hesaplanır; otomatik handover açılmaz (K2 VARSAYIM, Açık 5).
12. **Toplu fren:** eşik üstü (N/dakika, saat [ÖNERİ]) yeni olaylar bekleme kuyruğuna, alarm (ADR-007 K8).
13. **Gecikme/hata:** eventually-consistent, uzlaştırma [ÖNERİ] 15 dk; arayüzde kaynak. 429/yetki hatası deneme hakkı tüketmeden ertelenir; kalıcı eşleme hatası yeniden denenmez.

### D. Tenant kapsamı ve UNIQUE kısıtları (K17, O-2)
Yeni tabloların hepsi `organization_id NOT NULL`, bileşik FK, RLS. Zoho bağlantısı (`zoho_connections`) ve widget kurulumu tenant başınadır. **Küresel UNIQUE'ler tenant kapsamına çekilir** (`0005`): `users.email` → `(organization_id, lower(email))`; `users.zoho_user_id` → `(organization_id, zoho_user_id)`; `channels.phone_e164` → `(organization_id, phone_e164)`; mesaj tekilliği `(channel_id, channel_message_id)`; `client_message_id` → `(organization_id, client_message_id)`. **Var-yok sızıntısı ve squatting notu:** küresel UNIQUE, "bu e-posta/numara başka şirkette kayıtlı" bilgisini sızdırır ve kötü niyetli bir tenant'ın başkasının e-postasını/numarasını önceden alıp engellemesine (squatting) izin verir; tenant kapsamı bunu kaldırır. Çakışma hataları tek tip ve bilgi vermeyen yanıtla döner. Aynı numaranın iki tenant'ta eşzamanlı aktif bağlanması (çifte alım) tekillikle değil, QR taramasıyla kanıtlanan cihaz sahipliği ve bağlama oturumu kuralıyla ele alınır (ADR-010); aynı kural ADR-006 davet/tenant kaydı kötüye kullanım önlemleriyle birlikte düşünülür.

## Neden
- Zoho mükerrer işlemeyi kendi içinde yapıyor; izgi'nin ikinci eşleştirme/onay mantığı iki doğru kaynak ve çelişen sonuç üretir (K19). Onay Zoho'da kalınca izgi kuyruğu, rolü ve arayüzü yok; sadeleşir.
- Dar tetik, sabit alan listesi ve kaçış, geçmiş/grup/giden-başlatılmış sohbetlerin CRM'i kirletmesini ve enjeksiyonu önler (Y-5, O-9).
- `auto` yönlendirmedir; kabul edilen own-only genişlemesi sınır, audit ve uyarıyla sınırlanır; testin referans modeli üretim koduna bağımlı olmadığı için totoloji biter.
- Widget'ta kanıt yokken içerik/owner kapalı olması, doğrulanmamış kimlik beyanına güvenmeyi (kural 4) engeller.

## Alternatifler
- izgi'de CRM onay kuyruğu (`link.review`): K19 iptal etti. Kayıt açmadan önce izgi telefon araması: ürün sahibi istemedi (Zoho'nun işi).
- Geçmiş sohbetlerde de kayıt açmak: K23/K24 reddetti. Ad ile eşleştirme: yanlış eşleşme.
- `suggest` kipi: reddedildi. `auto` yalnızca `ceiling_ok` alıcıya: K20 ile çelişir.
- Own-only'de atamanın görüşü genişletmemesi (daha katı): K24 genişletmeyi kabul etti; risk önlemlerle yönetilir.
- Widget'ta Zoho kimliğine tek başına güvenip içerik göstermek: kural 4 ihlali. `chats.zoho_record_id`: tarihçe kaybı. Bildirim gövdesindeki owner'a güvenmek: sahte bildirimle kayma.

## Riskler
- Zoho API'de mükerrer kuralı çalışmıyor/ID vermiyorsa A-3.7 işlemez; doğrulama sandbox gerektirir (kural 7).
- Sınır aşımında kayıt açılmayan gerçek hasta numarası kayıtsız kalır; sonradan bağlama yolu Açık 3. Sınır değerleri pilotta.
- Own-only genişlemesi: ele geçirilmiş Zoho hesabı kullanıcının görüşünü sınırlı da olsa genişletebilir; sınır ve uyarı azaltır, yok etmez.
- Yanlış bağ (paylaşılan numara, Zoho'nun yanlış mükerrer birleştirmesi) widget'ta başka kişinin sohbetini gösterebilir; `correction` düzeltir, onay Zoho'dadır.
- Ad alanı kullanıcı kontrollüdür; Zoho workflow'larının adı güvensiz kullanması izgi'nin denetiminde değildir (belge uyarısı).
- Zoho bildirim yolu/edition kısıtı, 1 hafta kanal yenileme boşluğu; free edition (T-02).
- Widget bağ mekanizması ve kanıt tamamlanana kadar widget içerik değeri sınırlıdır (kabul).
- Grup üyesi üçüncü kişiler ve çalışanın kişisel yazışması: hukuk (T-29 b).

## Açık noktalar (ürün sahibi; [AÇIK]'ta varsayım yapılmaz)
1. **[AÇIK]** Zoho'da spam kararı: Lead silme/işaretleme politikası ve kim yapar.
2. **[AÇIK]** Sınır değerleri (hat 25/gün, 8/saat; tenant 100/gün) ve kullanıcı başına günlük otomatik atama sınırı.
3. **[AÇIK]** Sınır aşımı veya eşlemesiz owner nedeniyle kayıtsız kalan sohbetin sonradan Zoho kaydına bağlanma yolu (telefon eşleşmesi tekrarı mı).
4. **[AÇIK]** Birden çok kayıtla telefon eşleşmesi kuralı (K23 [doğrulanacak]); grup kayda manuel bağlanabilir mi.
5. **[AÇIK]** K2: eski owner erişimi anında mı kapanır; handover; elle devir ile Zoho çakışması (`pin`).
6. **[AÇIK]** Ekip sahipli sohbette owner ekipte değilse; toplu fren eşiği; erişimsiz owner eskalasyon süresi; bekleme kuyruğu elle serbest bırakılabilir mi.
7. **[AÇIK, doğrulanacak]** Widget'ta Zoho kullanıcı kanıtının (`zoho_proof`) biçimi ve doğrulanabilirliği; doğrulanamazsa widget kalıcı olarak yalnızca bağlantı/tanıtımdır.
8. **Doğrulanacak (Zoho, kural 9):** A-3.7 (i–iv); telefon arama yolu ve biçimi; owner'ın bildirimde gelmesi; merge/convert olayları; Zoho kuruluş kimliği alanı; çerez/frame-ancestors; API kotası.

## Etkilenen dosyalar ve tablolar
Mevcut, değişmeden: `chat_patient_links`, `chat_owners`, `patients`, `audit_logs`, `chat_grants`. **Taslak migration listesi (yazılmadı; ADR-008 aralığı `0005–0011`; insan onayı):**
- `0005_tenant_scope_fixes`: D'deki UNIQUE'ler; `webhook_events.organization_id` NULL kuralı gözden geçirilir; yeni tablolarda RLS.
- `0006_chat_owner_history`: tablo (INSERT-only, `izgi_app`'e UPDATE/DELETE yok); `chat_owners.reason` CHECK genişlemesi (`zoho_sync`, `line_owner`, `auto`); `assigned_by NULL` yalnızca sistem nedenlerinde.
- `0007_patients_zoho_state`: `patients.zoho_owner_user_id`, `zoho_owner_seen_at`, `zoho_deleted_at`, `zoho_last_synced_at`; `chat_patient_links.closed_reason`; `link_reason` genişlemesi (`crm_create`, `history_match`, `merge`, `convert`).
- `0008_owner_sync_and_events`: `owner_sync_settings` (`auto|off`), sohbet `pin`, `owner_sync_limits` (kullanıcı/gün sayaç), `zoho_owner_events` (**TTL/arındırma kolonları ADR-009 `0014`'te eklenir**), `owner_sync_pending`, `owner_sync_alerts`, bildirim ucu oran/bütçe sayaçları.
- `0009_zoho_connections`: `zoho_connections` (DC, kuruluş kimliği, `secret_ref`; materyal yok), `widget_installs`.
- `0010_role_mapping`: Zoho profil/rol → platform rol etiketi (yetki vermez).
- `0011_record_open_and_chat_kind`: `chats.chat_kind`, `messages.origin` (**tek tanım burada**), `zoho_record_requests` (idempotency `(organization_id, contact_id)`), `record_open_counters` (hat saat/gün, tenant gün). `chat_link_reviews`, `lead_rate_counters`, `link.review` **yoktur**.
- Kod/sözleşme (yazılmaz): `packages/access` (`ceiling_ok`, referans model testi), `docs/api/openapi.yaml` (widget oturum, owner-sync ayar/uyarı; onay kuyruğu uçları **eklenmez**), `apps/webhook`, `apps/worker`, `apps/widget`. ADR-007/ADR-010'daki `origin` tanımları ve "CRM onayı bekleyen" ifadeleri bu ADR'ye atıfla düzeltilmelidir (bayat atıflar, sonraki tur).
