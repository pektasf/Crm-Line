# ADR-008: Sohbet ↔ Zoho kaydı bağı, kaydı olmayan numara akışı, widget kimliği ve Zoho owner senkronu
Durum: Taslak, K17–K21'e göre yeniden yazıldı (2026-12-06). **`security` yeniden incelemesi ve insan onayı gerekli** (yetki, Zoho, şema). Kod ve migration yazılmaz (kural 3, 5). Kaynak kararlar: K1, K2, K4, K10, K13–K21; takip T-24, T-28 (d, f), T-29 (c, d). Bağlı ADR'ler: ADR-002, ADR-006, ADR-007, ADR-009. Doğrulama kaynağı: `docs/dogrulama/zoho-owner-widget.md` (kural 9).

Etiketler: **[doğrulanacak]** resmî kaynakla/sandbox'ta teyit edilmemiştir, kod kararına dayanak olmaz. **[ÖNERİ]** onay bekler. **[AÇIK]** varsayım yapılmaz.

## Revizyon notu
| Kaynak | Değişiklik | Durum |
|---|---|---|
| K20 | C: owner senkronu **`auto`** (suggest reddedildi, kip olarak kaldırıldı). `chat_owner_history` (append-only) eklendi. Güvenlik koşulu: atama erişim vermez; "önceden yetkili" kanıtı ve test koşulları C-3'te (Codex #6) | Kapandı (tasarım) |
| K19 (düzeltilmiş) | A-3'ün "telefonla Zoho araması" adımı **kaldırıldı**: izgi mükerrer arama/denetim yapmaz; Zoho Lead oluşturmada kendi mükerrer kuralını işletir, izgi yanıttaki/ilişkili `record_id`'yi okuyup sohbeti bağlar. "CRM onayı bekleyen" kuyruğu, grup, spam sınırı, merge/convert eklendi | Tasarım; Zoho davranışı [doğrulanacak] |
| K18 | Eşleşmemiş sohbet de kalıcı saklanır (ADR-007 K4 karantina önerisi reddedildi). Grup sohbeti ve giden mesaj kaynağı (`telefon`/`platform`) modele eklendi | Kapandı; KVKK hukuk bekler |
| K17 | Tüm tablolar tenant (`organization_id`) bağlı; Zoho bağlantısı ve widget tenant başına; widget kimliği tenant doğrular (B-2) | Kapandı (tasarım) |
| Codex (T-28 d, f) | Widget `content.view` için MFA'lı platform oturumu **şart** (B-6); `zoho_owner_events` TTL'li; migration taslak listesi tamamlandı; secret materyali DB'ye konmaz | Kapandı (tasarım) |
| K21 | CEO/Admin WebAuthn: widget oturumunda geçerli değil (B-6) | Bilgi |
| K-1, K-2 (ADR-006) | Korundu: Zoho owner'ı yetki vermez, handover yalnızca önceki yetkili owner'a | Kapandı |

## Bağlam
K13: sohbetler Zoho'ya aktarılmaz, platformda izlenir/yazılır; her sohbet bir Zoho kaydına (`record_id`) bağlıdır; widget aynı sohbeti gösterir. K17: çok kiracılı SaaS; Zoho bağlantısı tenant başınadır. K18: hat olduğu gibi yansır (gruplar dahil), kalıcı saklanır. Değişmez ilkeler: `chat_id` kalıcıdır; chat ≠ hasta; sahiplik tarihçelidir; erişim hesaplanır (kural 4); Zoho merge `chat_id`'yi değiştirmez.

Mevcut şema: `patients (organization_id, zoho_module, zoho_id)`, `chat_patient_links` (tarihçeli, sohbet başına tek güncel), `chat_owners` (tarihçeli), `users.zoho_user_id`. Tablolar zaten `organization_id` taşır ve bileşik FK kullanır; tenant = `organization_id`. Yeni `chats.zoho_record_id` kolonu eklenmez.

## Karar

### A. Sohbet ↔ kayıt bağı ve kaydı olmayan numara (K19)
1. **Tek doğru kaynak `chat_patient_links`** (`valid_to IS NULL`). Kayıt kimliği `(organization_id, zoho_module, zoho_id)`; yalnızca `record_id` yetmez (Leads/Contacts ayrı ID uzayı; farklı tenant'ların Zoho'larında ID çakışabilir). Şimdilik yalnızca Leads (T-12). Tek kayıt, çok sohbet desteklenir; bir sohbetin tek güncel bağı vardır, K1 paylaşımı mesaj düzeyinde `messages.patient_id` ile ifade edilir.
2. **Bağ değişimi** yeni satırdır (eski `valid_to=now()`, tek transaction, audit); düzeltme `link_reason='correction'`. Geçmiş mesajların `patient_id`'si değişmez.
3. **Kaydı olmayan numara akışı (K19; düzeltilmiş: izgi arama/denetim yapmaz).** Sıra:
   1. Yeni numara yazınca sohbet oluşur (`chats`, kalıcı `chat_id`); **chat owner = hattı bağlayan danışman** (`chat_owners`, `reason='line_owner'`, `assigned_by NULL`, audit `actor_type=system`). Bu atama de erişim vermez (C-3 aynı kural).
   2. izgi Zoho'ya **Lead oluşturma isteği** gönderir (owner = danışmanın Zoho kullanıcısı, `users.zoho_user_id`; eşleme yoksa istek atılmaz, sohbet "Lead bekleyen" kalır ve uyarı üretilir). İstek outbox işidir (idempotency anahtarı `(organization_id, chat_id)`: aynı sohbet için tek istek).
   3. **Zoho kendi mükerrer denetimini işletir.** Ürün sahibi beyanı: mükerrer başvuruda Zoho yeni kaydı mevcut kaydın altına bağlıyor. izgi mükerrer **aramaz** ve telefon eşleşmesi kararı **vermez**; yalnızca Zoho'nun yanıtını/kaydını okur.
   4. izgi, yanıtın döndürdüğü ve/veya ilişkili `record_id`'yi okuyup sohbeti ona bağlar: `patients` upsert + `chat_patient_links` (`link_reason='crm_create'`). Yeni Lead ise yeni ID, Zoho mevcut kayda bağladıysa mevcut kaydın ID'si.
   5. Sohbet **"CRM onayı bekleyen"** olur. CRM üç karardan birini verir: **yeni** (onay), **mevcutla birleştir**, **spam**. Kararlar `chat_link_reviews` (INSERT-only karar günlüğü) ve audit'e yazılır.
   - **[doğrulanacak, kural 9; K2 sonrası sandbox/gerçek Zoho denemesi]:** (i) Zoho mükerrer kuralının **API ile oluşturmada** da çalışıp çalışmadığı; (ii) hangi alanlara (telefon/e-posta) baktığı; (iii) API yanıtının biçimi: `DUPLICATE_DATA` hatası mı, mevcut kaydın altına ekleme mi, başarı yanıtında hangi ID'nin döndüğü (yeni mi mevcut mu); (iv) şirketin mevcut mükerrer ayarı ve yolu (web formu/arayüz/API; bilinmiyor). Bunlar doğrulanana kadar A-3.3–A-3.4'ün ayrıntısı kodlanmaz. Yanıt `DUPLICATE_DATA` ile mevcut ID'yi veriyorsa o ID okunur; vermiyorsa **YEDEK seçenek** devreye girer.
   - **YEDEK seçenek (varsayılan DEĞİL) [ÖNERİ, onay bekler]:** doğrulama, Zoho'nun API'de bağlantıyı/ID'yi vermediğini gösterirse, Lead isteğinden önce izgi telefonla arama yapar (Search API; arama alanı ve biçim [doğrulanacak]). Ancak bu izgi'ye mükerrer mantığı yükler ve ürün sahibi bunu istemedi; yalnızca doğrulama sonrası ürün sahibi onayıyla açılır.
   - **[AÇIK] "Onay bekliyor" Zoho alanı:** K2 metadata'sına (T-02) bağlı. Alan yoksa kuyruk yalnızca izgi'de yaşar (platform doğru kaynak); Zoho'ya yazma isteğe bağlıdır.
   - **[AÇIK] Kuyruğu görecek rol:** öneri yeni izin `link.review` (ADR-006'ya eklenir, `grant.manage` ile verilir); karar ürün sahibinde.
   - **[AÇIK]** "Mevcutla birleştir"de Zoho merge'ünü CRM mi Zoho'da yapar, platform mı API ile çağırır (Merge 50 kredi, ayrı yetki gerekir)? Spam kararında Zoho'da açılmış Lead silinsin mi? Varsayılan yok; platform yalnızca kendi tarafını işaretler.
4. **Gruplar (K19):** grup sohbetinde Zoho'ya Lead **açılmaz**, `patients`/`chat_patient_links` oluşmaz; yalnızca izgi arayüzünde görünür (`chats.chat_kind='group'`, K18 veri modeli yeri). Grup kayda manuel bağlanabilir mi (widget'ta görünmesi için)? **[AÇIK]**. Grup üyesi üçüncü kişilerin KVKK durumu T-29 (b).
5. **Spam seli koruması: hat başına günlük Lead sınırı [ÖNERİ, onay bekler; pilotta ölçülür].** Varsayılan **20 yeni Lead isteği / hat / 24 saat** (tenant ve hat başına ayarlanır; yalnızca `system.manage`+step-up), %80'de uyarı. Aşıldığında sohbet **yine kaydedilir** (K18 kalıcı) ve danışman yazabilir; yalnızca Zoho'ya Lead isteği "Lead bekleyen" kuyruğuna alınır, CRM toplu onayla açar. Gerekçe: koruma Zoho kota değil CRM kirliliğidir (kayıt yazma 10 kayıt başına 1 kredi, doğrulama belgesi d). Sayaç `lead_rate_counters` (hat, gün). Aynı numaranın tekrar yazması ikinci istek üretmez (A-3.2 idempotency).
6. **Zoho'da silme:** kayıt silinirse sohbet ve `chat_id` değişmez; `patients` satırı silinmez, "Zoho'da silindi" işaretlenir (`zoho_deleted_at`), bağ kapanır (`closed_reason='record_deleted'`), sohbet onay kuyruğuna döner. Geri yükleme ID'si [doğrulanacak]. Silme bildirimi alınamazsa günlük uzlaştırma yakalar.
7. **Lead birleştirme (merge):** Zoho'da master ID hayatta kalır, silinen kayıt silinir (doğrulandı: merge-records). **Silinen kaydın bağlı sohbeti master'a taşınır:** eski bağ kapanır (`closed_reason='merged'`), master'a `link_reason='merge'` ile yeni bağ açılır; `chat_id`, mesajlar ve sahiplik değişmez. Zoho arayüzünden yapılan merge'de olayın üretilip üretilmediği ve silinen kaydın master'ını bulma yolu [doğrulanacak]; bulunamazsa sohbet "bağ çözülemiyor" olarak onay kuyruğuna düşer, CRM bağlar. Merge owner senkronunu tetiklemez (C-7).
8. **Lead → Contact dönüşümü:** yeni ID (Convert Lead API yanıtı yeni Contact ID verir: doğrulandı; arayüzden dönüşümde bildirim ve Lead ID'sinin okunabilirliği **[doğrulanacak]**). Bağ `link_reason='convert'` ile yeni kayda taşınır. Contacts'a geçiş T-12 ayrı karardır.
9. **Terminoloji:** şema adı `patients` kalır; ürün dilinde "Zoho kaydı". Lead gerçek hasta olmayabilir; hasta iddiası chat'e taşınmaz.
10. **Giden mesaj kaynağı (K18):** `messages` giden mesaj `origin IN ('platform','phone')`: danışman telefonundan yazdığı mesaj yansıma olarak kaydedilir ve `origin='phone'` etiketlenir (kimse engellemez; yazan kullanıcı çoğu zaman bilinmez, `sender_user_id` boş olabilir). Şema `messages` UPDATE'e kapalı olduğundan kolon yeni migration'dadır (G-tablo).

### B. Widget kimliği ve yetkisi (kural 4, K10, K17)
1. Widget'tan gelen kullanıcı/kayıt (`module`, `record_id`) **beyandır**. `POST /widget/session` ile kısa ömürlü belirteç istenir; sunucu kullanıcıyı Zoho'da kendisi doğrular (`zoho_proof` biçimi [doğrulanacak]) ve `users.zoho_user_id` ile eşler; eşleşmeyen/pasif reddedilir. Belirteç ≤15 dk, iptal edilebilir, Authorization başlığı (3. taraf çerez [doğrulanacak]).
2. **Tenant doğrulaması (K17):** widget kurulumu tenant başınadır; her kurulumun tenant'a özel, gizli olmayan `widget_install_id`'si vardır (yalnızca arama anahtarı, yetki değil). Sunucu belirteç üretmeden önce: (a) `widget_install_id` → tenant; (b) o tenant'ın **kendi** Zoho bağlantısıyla (OAuth, secret manager'da; DB'de yalnızca `secret_ref`) kullanıcı ve kaydı çeker; (c) beyan edilen Zoho kuruluş kimliği tenant'ın bağlı Zoho kuruluşuyla eşleşmelidir (alan adı [doğrulanacak]). Belirteç `organization_id` taşır; her sorgu bu tenant ile sınırlıdır (RLS). Başka tenant'ın `record_id`'si ile sorgu tek tip "boş" yanıt döner. `users.zoho_user_id` UNIQUE `(organization_id, zoho_user_id)` olur.
3. **Kayıt kimliği yalnızca "hangi sohbetlere bakılsın" sorgusudur:** `module + record_id` → `patients` → güncel bağlı sohbetler; sonra **her sohbet için** ayrı yetki hesabı (ADR-006). Zoho'da kaydı görebilmek yetki değildir.
4. Bağlı sohbet yoksa boş liste; **widget okuması `patients`/sohbet oluşturmaz**. "Var ama yetkin yok" ile "yok" ayırt ettirilmez.
5. Widget belirteci `widget` sınıfıdır (ADR-006 9a): salt okunur; gönderme/step-up işlemleri yok. Widget'tan yazma açılırsa aynı `chat.send`, hız sınırı ve gönderim anında yetki yeniden hesabı uygulanır (T-25).
6. **`content.view` için MFA'lı platform oturumu şartı (VERİLDİ, Codex):** Zoho kimliği tek başına yeterli değildir. Widget'ta içerik yalnızca belirteç, aynı kullanıcıya ait ve MFA ile açılmış, süresi dolmamış bir `panel` oturumuna bağlıysa görünür. Bağ mekanizması [ÖNERİ]: panelde oturum açık kullanıcı, widget'ta tek kullanımlık kısa ömürlü bağ kodu ile eşleştirir; kod kullanıcı+tenant+widget kurulumuna bağlıdır. Panel oturumu sonlanırsa/MFA düşerse widget belirteci anında iptal olur. Bağ yoksa widget yalnızca meta gösterir (sohbet var, owner, durum; içerik yok). CEO/Admin için WebAuthn (K21) panel oturumunda zorunludur, widget'ta bunun yerine bu bağ aranır.
7. İçerik görüntüleme ADR-007/ADR-009 kontrollerine tabidir: çözmeden önce görüntüleme audit'i, filigran, `frame-ancestors` yalnızca Zoho alanları (liste [doğrulanacak]), CSP.

### C. Zoho owner değişimi → sohbet owner'ı (K20)
1. **Yön tek:** Zoho kayıt owner'ı → sohbet owner'ı. Platformdaki değişim Zoho owner'ını değiştirmez.
2. **Kip: `auto` (VERİLDİ).** Zoho owner değişince sohbet owner'ı otomatik atanır; `suggest` reddedildi ve kip olarak yoktur. Ayar yalnızca iki durumdur: `auto` (varsayılan) ve `off` (acil durdurma/tenant tercihi; yalnızca `system.manage`+step-up, audit). Sohbet düzeyinde `pin` istisnası [ÖNERİ]. Ayrıca **fail-safe bekleme kuyruğu** vardır: C-3 uygunluk testini geçemeyen, çözülemeyen veya frene takılan olaylar **uygulanmaz**, "bekleyen" olarak listelenir (bu öneri-onay modu değil, hata durumudur; bkz. Açık 4).
3. **Güvenlik koşulu: otomatik atama erişim vermez; "önceden yetkili" kanıtı (Codex #6).**
   - **Tanım.** `pre_authorized(u, c)` = kullanıcının rolünden gelen `chat.view` izni **ve** rolün kapsam tavanı c'nin hattını/birimini/ekibini kapsar (ADR-006 1b i–ii), hesaplanırken **owner satırı ve atamayla doğmuş hiçbir grant/handover dikkate alınmaz** (yalnızca kalıcı `role_assignments` ve atamadan önce var olan, süresi dolmamış `chat_grants`). "Yalnızca sahibi olduklarım" bayrağı (ADR-006 1b iii) `pre_authorized`'ın **parçası değildir**; yalnızca görüş alanını daraltır. Yorumun kesinliği Açık 2.
   - **Kural.** Erişim = izin ∩ kapsam (ADR-006); `chat_owners` bunu **genişletemez**. Atama `pre_authorized` kullanıcıya olsa da olmasa da yapılır (K20), ama **`pre_authorized=false` ise sohbet atanır, içerik görünmez** (erişim servisi zaten reddeder; owner'ın listesinde ve widget'ında sohbet çıkmaz, "yok" ile "yetkin yok" ayırt edilmez), ve **CRM'e ve `grant.manage` sahibine uyarı** gider ("X'e sohbet atandı, erişimi yok; erişim talebi"). Erişimi yalnızca CEO/Admin ADR-006 yoluyla (rol/kapsam veya `special` grant, step-up, audit) karşılar. Uyarı çözülmeden eskalasyon süresi [ÖNERİ] pilotta belirlenir.
   - **Atama anında** `pre_authorized` yeniden hesaplanır (TOCTOU, ADR-006 8b), sonucu `chat_owner_history.recipient_preauthorized` alanına yazılır.
   - **Testle kanıtlanacak koşullar (hepsi sahte veriyle, yazılmadan önce test):**
     1. Rolsüz kullanıcıya auto atama sonrası `can_view=false`, `content.view=false`; liste, arama ve widget'ta yok.
     2. Kapsam tavanı dışındaki (başka hat/ekip/birim) kullanıcıya atama sonrası erişim yok.
     3. `chat.view` izni olmayan rolde (ör. yalnızca `chat.send` veya `audit.view`) atama sonrası erişim yok.
     4. Özellik testi (rastgele rol/kapsam/owner/grant kombinasyonları): her `(u, c)` için `¬pre_authorized(u,c) ⇒ ¬access(u,c)` (owner'dan bağımsız); ve `access` kümesi owner değişimiyle `pre_authorized` kümesinin dışına çıkmaz.
     5. Atama öncesi ve sonrası `role_assignments` ve `chat_grants` satır kümeleri **aynıdır** (sync grant/rol üretmez); handover otomatik açılmaz (Açık 5).
     6. `pre_authorized=false` atamada: owner değişir, `chat_owner_history` satırı `recipient_preauthorized=false` ile yazılır, uyarı satırı oluşur, **içerik çözme çağrısı yapılmaz** (çözme sayacı testi).
     7. Atama ile eşzamanlı rol/kapsam iptali: erişim anında yeniden hesaplanır (TOCTOU).
     8. **Sahte/yinelenen/sırasız bildirim:** owner değeri bildirimden değil Zoho API'den okunur; sahte token reddedilir, ham kayıt oluşmaz.
     9. **Cross-tenant:** tenant A'nın bildirimi/Zoho kullanıcısı tenant B sohbetine owner atayamaz; farklı tenant'taki kullanıcıya eşleme reddedilir.
     10. `chat_owner_history` ve `audit_logs`'a UPDATE/DELETE reddedilir (kural 2; DB testi).
     11. Merge/convert/silme olayı owner atamasını tetiklemez (C-7).
     12. Toplu aktarım freni eşik üstünde atamaları bekleme kuyruğuna alır.
4. **Owner history (K20):** `chat_owner_history` sohbet başına **append-only** olay tablosudur (UPDATE/DELETE yok). Alanlar: `organization_id`, `chat_id`, `seq` (sohbet başına artan), `from_owner_user_id/team_id`, `to_owner_user_id/team_id`, `source` (`zoho_sync`,`ui`,`line_owner`,`user_left`,`escalation`,`crm_review`), `reason`, `actor_type` (`user|system|zoho`), `actor_user_id`, `zoho_event_id`, `recipient_preauthorized`, `occurred_at`. Tüm owner değişimleri (insan dahil) `chat_owners` güncellemesiyle **aynı transaction'da** buraya yazılır. `chat_owners` operasyonel güncel durumdur (kapatma UPDATE'i vardır); değiştirilemez tarihçe `chat_owner_history`'dir. Kimin, ne zaman, hangi kaynakla sorusunun cevabı buradadır; audit zinciri (ADR-007 K6) ayrıca tutulur.
5. **Algılama ve bildirim yolu (aynen, [doğrulanacak] işaretleri korunur):** (a) Notifications API (`POST /crm/v8/actions/watch`, `Leads.edit`, `notify_on_related_action=false`): abonelik, `token` (en çok 50 karakter, **paylaşılan sır; HMAC imzası kanıtı doğrulanamadı**) ve callback gövdesi doğrulandı. **Kanal süresi en çok 1 hafta** (belirtilmezse 1 saat); süre dolmadan yenileme (Enable veya PATCH `channel_expiry`) gerekir, zamanlanmış yenileme işi + kapanma boşluğu için uzlaştırma şart. **Owner alanının bildirimde (`affected_fields`) gelip gelmediği, değerin biçimi, `notification_condition` ile owner'a daraltılıp daraltılamayacağı, `operation` değerinin tam metni, edition uygunluğu (trial/Free), yeniden deneme/sıra/teslim garantisi: [doğrulanacak]**. (b) Workflow + webhook yedek; owner değişiminde ve yalnızca owner'da tetikleme [doğrulanacak]. (c) Periyodik uzlaştırma (`modified_since`/COQL) her durumda bulunur (güvenlik ağı). Hepsi aynı normalleştirilmiş olaya iner: `{organization_id, module, record_id, kaynak, gözlem_zamanı}`; **owner değeri olaydan alınmaz**.
6. **Pull-after-notify:** olay gelince worker, tenant'ın Zoho bağlantısıyla kaydın güncel owner'ını kendisi okur. Bildirim ucu: tenant'a özel opak bağlantı kimliği + sabit zamanlı token karşılaştırması → ham kaydet → 200 → kuyruk (ADR-003). Token, OAuth refresh token ve webhook secret'ı **DB'de düz saklanmaz**; yalnızca gizli yöneticiye `secret_ref`. İmzasız/geçersiz gövde kalıcı yazılmaz. **`zoho_owner_events` ham gövdesi ADR-009 TTL kapsamındadır** (ADR-009 B-6); `processed` olay arındırılır.
7. **Kenar tetiklemeli:** `patients.zoho_owner_user_id/seen_at` son görülen owner'ı tutar; yalnızca görülen owner **değiştiyse** çalışır (elle devir ping-pong ile ezilmez). **Yapısal olaylar** (merge, silme, Lead→Contact) owner atamasını **tetiklemez**; bu olaylarda owner farkı görülürse atama bekleme kuyruğuna düşer.
8. **Eşleme ve uygulanamazlık:** Zoho owner → `(organization_id, zoho_user_id)` → kullanıcı. Eşlenemiyor, pasif, ayar `off`, sohbet pinli, bağ eşleşmemiş veya ekip sohbetinde üyelik yok → uygulanmaz, sebep kodlu "uygulanamadı" olarak bekleme kuyruğuna ve audit'e yazılır; sohbet mevcut owner'ında kalır, **sahipsiz kalmaz**. `pre_authorized=false` bu listede **değildir**: atama yapılır, uyarı gider (C-3).
9. **Uygulama:** tek transaction (`chat_owners` `FOR UPDATE`, `valid_to=now()`, yeni satır, `assigned_by=NULL`, `reason='zoho_sync'`) + `chat_owner_history` + audit (`source=zoho_sync`, `actor_type=zoho`, olay kimliği, eski/yeni owner, `recipient_preauthorized`). Eşzamanlı insan devriyle yarışta iyimser kontrol, bir yeniden deneme, sonra bekleme kuyruğu.
10. **Bir kaydın tüm sohbetleri** yeni owner'a geçer, her sohbet ayrı değerlendirilir. Gruplar kayda bağlı değildir, etkilenmez.
11. **K2 etkisi:** eski owner erişimi izin∩kapsam ile hesaplanır; otomatik handover açılmaz (K2 hâlâ VARSAYIM, Açık 5). Üçüncü kişiye handover olmaz.
12. **Toplu değişiklik freni:** mass transfer yaygındır [doğrulanacak]. Eşik üstü (ör. dakikada/saatte N, [ÖNERİ], pilotta) olayda `auto` yeni olayları bekleme kuyruğuna alır, alarm üretir (ADR-007 K8). Ele geçirilmiş Zoho hesabıyla toplu kaydırma erişim açamaz (C-3).
13. **Gecikme ve hata:** eventually-consistent; uzlaştırma aralığı [ÖNERİ] 15 dk. Arayüzde kaynak ("Zoho'dan, tarih"). Zoho API 429/yetki hatası: deneme hakkı tüketmeden artan beklemeyle ertelenir, alarm. Kalıcı eşleme hatası yeniden denenmez.

### D. Tenant (K17) özeti
Yeni tabloların hepsi `organization_id NOT NULL`, bileşik FK, RLS. Zoho bağlantısı (`zoho_connections`: bölge/DC, Zoho kuruluş kimliği, durum, `secret_ref`) ve widget kurulumu tenant başınadır. Tenant izolasyonu ayrıntısı ADR-010/SaaS ADR'sinde (T-29 a).

## Neden
- Zoho zaten mükerrer işlemeyi kendi içinde yapıyor; izgi'nin ikinci bir eşleştirme mantığı iki doğru kaynak ve çelişen sonuç üretir. Zoho yanıtını okumak daha az mantık ve daha az hata demektir.
- Owner atamasının erişim vermemesi kural 4'ü korur: `auto`, yetki kaynağı değil yönlendirmedir; `pre_authorized=false` durumunda atanıp görünmemek, K20'yi uygular ve K-1'i bozmaz.
- Append-only `chat_owner_history`, güncellenebilir `chat_owners`'tan bağımsız değiştirilemez tarihçe sağlar.
- Widget'ta MFA'lı panel oturumu şartı K15 "MFA zorunlu"yu widget yolunda da korur.

## Alternatifler
- izgi'nin Lead'den önce telefonla Search API araması (önceki taslak): ürün sahibi düzeltmesiyle varsayılan değil, yedek.
- `suggest` kipi: ürün sahibince reddedildi.
- `auto` yalnızca `pre_authorized` alıcıya (önceki taslak): K20 "otomatik atanır" ile çelişir; yerine "atanır ama erişim yok + uyarı".
- `chats.zoho_record_id` kolonu: tarihçe kaybı; reddedildi. Zoho owner'ını yetki yapmak: kural 4; reddedildi. Çift yönlü senkron: K13 istemiyor. Bildirim gövdesindeki owner'a güvenmek: sahte bildirimle kayma; reddedildi.

## Riskler
- Zoho API'de mükerrer kuralı çalışmıyorsa veya yanıt ID vermiyorsa A-3 işlemez; yedek seçenek ürün sahibi onayı ister. Doğrulama gerçek Zoho denemesi gerektirir (kural 7: yalnızca sandbox/test hesabı; K2 sonrası).
- Erişimsiz owner: sohbet "kilitlenebilir" (atanmış ama kimse görmüyor); uyarı ve eskalasyon süresine bağlıdır. Kuyruk yığılması operasyonel risktir.
- Spam sınırı aşıldığında Lead gecikir; sınır değeri kötü seçilirse gerçek hasta Lead'i bekler. Pilotta ölçülür.
- Yanlış bağ (paylaşılan numara, Zoho'nun yanlış mükerrer birleştirmesi): widget'ta başka kişinin sohbeti görünebilir; CRM teyit kuyruğu ve `correction` düzeltir.
- Zoho bildirim yolu/edition kısıtı; kanal 1 hafta süreli yenileme boşluğu; toplu aktarım. Mevcut hesap free edition (T-02): üretim planında yeniden bakılır.
- Widget MFA bağı mekanizması (B-6) [ÖNERİ]; uygulanana kadar widget'ta içerik kapalıdır.
- Çok kiracılık: global UNIQUE kısıtları (`users.zoho_user_id`, `wa_message_id`, `client_message_id`, `email`) tenant kapsamına çekilmelidir; aksi hâlde tenant'lar arası çakışma/sızıntı.
- Grup üyesi üçüncü kişiler ve çalışanın kişisel yazışması (K14/K18 çelişkisi): hukuk teyidi (T-29 b).

## Açık noktalar (ürün sahibi; [AÇIK]'ta varsayım yapılmaz)
1. **[AÇIK]** "Onay bekliyor" Zoho alanı (K2), kuyruğu görecek rol (`link.review`), spam limiti değeri (öneri 20/hat/gün).
2. **[AÇIK]** `pre_authorized` yorumu: "yalnızca sahibi olduklarım" bayraklı rol, owner olmadan **yetkisiz sayılsın mı** (daha katı: owner olunca da içerik görünmez) yoksa tavan içi yeterli mi (bu taslak, ADR-006 1b ile uyumlu)? Tavan içi yorum yeni erişim kümesi genişletmez ama Zoho'dan türeyen görünürlük kayması olarak yorumlanabilir.
3. **[AÇIK]** "Mevcutla birleştir" Zoho merge'ünü kim çağırır; spam Lead Zoho'da silinsin mi; grup kayda manuel bağlanabilir mi.
4. **[AÇIK]** Bekleme kuyruğunda uygulanamayan olaylar (frenlenen, eşlenemeyen) insan onayıyla serbest bırakılabilsin mi (suggest'e benzer, ama yalnızca hata durumu)?
5. **[AÇIK]** K2: eski owner erişimi anında mı kapanır; handover sistem eylemi mi (ADR-006 Açık 6)? Elle devir ile Zoho çakışması: ezilsin mi, `pin`?
6. **[AÇIK]** Ekip sahipli sohbette Zoho owner'ı ekipte değilse; toplu fren eşiği; erişimsiz owner eskalasyon süresi.
7. **Doğrulanacak (Zoho, kural 9):** A-3 maddeleri (i–iv); owner alanının bildirimde gelmesi; merge/convert olayları ve silinenin master'ı; Lead ID'sinin dönüşüm sonrası okunması; Zoho kuruluş kimliği alanı; `zoho_proof` biçimi; çerez/frame-ancestors; kota. Kaynak: `docs/dogrulama/zoho-owner-widget.md` ve K2 sonrası deneme.

## Etkilenen dosyalar ve tablolar
Mevcut, değişmeden: `chat_patient_links`, `chat_owners`, `patients`, `audit_logs`, `chat_grants`. Taslak migration listesi (**yazılmadı**; numaralar öneridir, ADR-009 listesiyle ortak sıralanır, insan onayı):
- `0005_tenant_scope_fixes`: `users` UNIQUE `(organization_id, zoho_user_id)`; global UNIQUE'lerin (`wa_message_id`, `client_message_id`, `email`) tenant kapsamına taşınması; `webhook_events.organization_id` tenant çözülene kadar NULL kuralı gözden geçirilir; tüm yeni tablolarda RLS.
- `0006_chat_owner_history`: `chat_owner_history` (INSERT-only, `izgi_app`'e UPDATE/DELETE yok); `chat_owners.reason` CHECK'ine `zoho_sync`, `line_owner`, `crm_review`; `assigned_by NULL` yalnızca sistem nedenlerinde (ADR-006 1d).
- `0007_patients_zoho_state`: `patients.zoho_owner_user_id`, `zoho_owner_seen_at`, `zoho_deleted_at`, `zoho_last_synced_at`; `chat_patient_links.closed_reason`, `link_reason` genişletmesi (`crm_create`, `merge`, `convert`).
- `0008_owner_sync_and_events`: `owner_sync_settings` (`auto|off`), sohbet `pin`; `zoho_owner_events` (ham gövde şifreli/TTL alanları: `payload_enc`, `payload_scrubbed_at`, durum, sebep kodu); `owner_sync_pending` (bekleme kuyruğu); `owner_sync_alerts` (erişimsiz atama uyarısı).
- `0009_zoho_connections`: `zoho_connections` (DC, Zoho kuruluş kimliği, `secret_ref`; **token/secret materyali yok**); `widget_installs` (`widget_install_id`, tenant).
- `0010_role_mapping`: Zoho profil/rol → platform rol eşlemesi (yalnızca öneri/etiket; yetki vermez, ADR-006 ile).
- `0011_crm_review_queue`: `chat_link_reviews` (INSERT-only karar günlüğü), sohbet durumu (`awaiting_crm|confirmed|merged|spam|lead_pending`), `lead_rate_counters`; `chats.chat_kind`; `messages.origin` (`platform|phone`).
- `izgi_app` yetkileri yeni tablolar için dar tutulur (ADR-002, ADR-007 K0). Kod/sözleşme (yazılmaz): `packages/access` (`pre_authorized`), `docs/api/openapi.yaml` (widget oturum `record`/tenant, onay kuyruğu, owner-sync ayar/uyarı uçları), `apps/webhook`, `apps/worker`, `apps/widget`.
