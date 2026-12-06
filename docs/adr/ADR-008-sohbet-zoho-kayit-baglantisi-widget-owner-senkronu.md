# ADR-008: Sohbet ↔ Zoho kaydı bağı, widget kimlik/yetki akışı ve Zoho owner senkronu
Durum: Taslak (2026-12-06). **`security` incelemesi ve insan onayı gerekli** (yetki, Zoho, şema: kritik alanlar). Kod ve migration yazılmaz (kural 5). Kaynak kararlar: K1, K2, K4, K10, K13, K15; takip T-24 (a, b, c), T-25. Bağlı ADR'ler: ADR-002, ADR-006, ADR-007. Rapor v2.1 §9.2, §11, §12.3, §13.1.

Zoho tarafı davranışları **doğrulanmadı**; her biri "doğrulanacak" etiketiyle işaretlidir ve `docs/dogrulama/zoho-owner-widget.md` (hazırlanıyor) ile bağlanacaktır (kural 9). Bu etiketli maddeler kod kararına dayanak yapılmaz.

## Bağlam
K13: sohbetler Zoho'ya aktarılmaz; platformda izlenir ve yazılır. Her sohbet bir Zoho kayıt ID'sine (`record_id`) bağlıdır, Zoho içindeki widget aynı sohbeti gösterir, Zoho'da kayıt owner'ı değişince sohbet owner'ı isteğe bağlı değişir. Değişmez ilkeler: `chat_id` kalıcıdır; chat ≠ hasta; sahiplik tarihçelidir; erişim hesaplanır (kural 4); Zoho merge `chat_id`'yi değiştirmez.

Mevcut şema bu bağın büyük kısmını zaten taşır: `patients (organization_id, zoho_module, zoho_id)` Zoho kaydının platformdaki karşılığıdır; `chat_patient_links` (tarihçeli, `chat_id` başına en çok bir güncel satır) chat ↔ kayıt bağıdır; `chat_owners` tarihçeli sahipliktir; `users.zoho_user_id` Zoho kullanıcısını platform kullanıcısına eşler. Bu ADR bu yapıyı **kullanır**, yeni bir `chats.zoho_record_id` kolonu eklemez (güncel hasta türetilir; çift doğru kaynak yaratılmaz).

## Karar

### A. Sohbet ↔ kayıt bağı
1. **Tek doğru kaynak `chat_patient_links`'tir.** "Sohbetin kaydı" = `valid_to IS NULL` satırı. Kayıt kimliği `patients.(zoho_module, zoho_id)` ikilisidir; `record_id` tek başına yeterli değildir (Leads ve Contacts ayrı ID uzayı, K4). Şimdilik yalnızca Leads (T-12, T-18).
2. **Tek kayıt, çok sohbet desteklenir.** `chat_patient_links_one_current` yalnızca `chat_id` başına tek güncel bağ der; aynı `patient_id` birden çok sohbette güncel olabilir (farklı hat veya farklı numara). Aynı kayda bağlı sohbetler widget'ta liste olarak görünür. Tersi (bir sohbet, birden çok kayıt) K1 gereği mesaj düzeyinde `messages.patient_id` ile ifade edilir; sohbetin tek "güncel kayıt" bağı vardır.
3. **Eşleşme akışı** (rapor §12.3, VARSAYIM): yeni sohbet `contacts.phone_e164` ile Zoho kaydı aranarak eşlenir. Tek net eşleşme varsa `link_reason='phone_match'` ile bağ açılır; sıfır veya birden çok eşleşmede **otomatik kayıt oluşturulmaz ve tahmin yapılmaz**, sohbet "eşleşmemiş" kuyruğuna düşer ve yetkili kullanıcı (`chat.assign_owner` veya ayrı eşleştirme yetkisi, ADR-006) mevcut kayda bağlar (`manual`) ya da Zoho'da kayıt açıp bağlar. Eşleşmemiş sohbet de tam sohbettir (kendi `chat_id`'si, mesajları ve sahipliği vardır); yalnızca kayıt bağı eksiktir. Zoho'da arama yöntemi (telefon alanı, arama/COQL API) **doğrulanacak**.
4. **Bağ değişimi** yeni satır olarak yapılır: eski satır `valid_to=now()`, yenisi açılır, tek transaction, `audit_logs` kaydı. Düzeltme için `link_reason='correction'`. Mesajların `patient_id`'si geçmişe dönük değişmez (append-only).
5. **Kayıt silinirse** (Zoho'da silme/çöp kutusu): sohbet silinmez ve `chat_id` değişmez. `patients` satırı silinmez (FK'ler ve `messages.patient_id` bağlıdır); satır "Zoho'da silindi" işaretlenir, güncel bağ kapatılır ve sohbet eşleşmemiş kuyruğuna döner. Çöp kutusundan geri yükleme aynı ID ile mi döner **doğrulanacak**; döner ise bağ yeniden açılabilir (`correction`). Silinme bildirimi alınamazsa günlük uzlaştırma işi yakalar (rapor §9.2).
6. **Kayıt birleşirse (merge):** rapor §9.2 geçerlidir: `patients` birleştirilmiş kayda (yeni `zoho_id`) bağlanır veya birleşen kaydın bağı kapatılıp yenisi `link_reason='merge'` ile açılır, `merge_history` güncellenir; **`chat_id`, mesajlar ve sahiplik değişmez.** Merge sonucunda tek kayda birden çok sohbet bağlanması normaldir (madde 2). Zoho'nun merge'de hangi kaydı koruduğu, silinen kayıt için olay üretip üretmediği ve ID'lerin akıbeti **doğrulanacak**. **Merge, owner senkronunu tetiklemez** (bkz. C-8).
7. **Lead → Contact dönüşümü** (Zoho'da Lead dönüştürüldüğünde yeni Contact ID doğar; **doğrulanacak**): `patients` için yeni satır ve `merge`/`correction` türünde yeniden bağ olarak ele alınır. Contacts'a geçiş T-12 ile ayrı karardır; bu ADR yalnızca modülün `zoho_module` ile taşınmasını şart koşar.
8. **Terminoloji:** şema adı `patients` kalır (migration değişmez); ürün dilinde "Zoho kaydı" denir. Bir kayıt gerçek bir hasta olmayabilir (Lead). Bu yüzden hasta kimliği iddiası chat'e taşınmaz.

### B. Widget kimlik ve yetki akışı (kural 4, K10)
1. Widget Zoho SDK'dan kullanıcıyı ve açık kaydı (`module`, `record_id`) alır; bunlar **beyandır, güvenilmez**.
2. Widget `POST /widget/session` ile kısa ömürlü belirteç ister. Sunucu kullanıcıyı Zoho'da kendisi doğrular (Zoho OAuth / sunucu tarafı Zoho API çağrısı; `zoho_proof` biçimi **doğrulanacak**) ve `users.zoho_user_id` ile platform kullanıcısına eşler; eşleşmeyen ve pasif kullanıcı reddedilir. Belirteç ≤15 dk, yenilenebilir, iptal edilebilir; kullanıcıya, widget kaynağına ve (yapılabiliyorsa) kayda bağlıdır. Çerez değil Authorization başlığı (3. taraf çerez kısıtı, **doğrulanacak**).
3. **Kayıt kimliği yalnızca "hangi sohbetlere bakılsın" sorgusudur.** İstek: `module + record_id` → `patients` → güncel bağlı sohbetler. Sonra **her sohbet için ayrı** yetki hesabı yapılır (`packages/access`, ADR-006): kullanıcı Zoho'da kaydı görebiliyor olsa da platformda yetkisi yoksa sohbet listelenmez ve içerik dönmez. Zoho'daki kayıt erişimi yetki sayılmaz.
4. Kayıt için `patients` satırı yoksa veya bağlı sohbet yoksa boş liste döner. **Widget okuması `patients` veya sohbet oluşturmaz** (kayıt ID tarama/IDOR zemini yaratmamak için; oluşturma yalnızca eşleştirme akışındadır). Yanıtlar "var ama yetkin yok" ile "yok"u ayırt ettirmeyecek biçimde tek tip olur.
5. Widget belirteci kapsamı panel oturumundan dardır (openapi: salt okunur, gönderme 403). Widget'tan yazma T-25 havuzundadır; açılırsa **aynı** `chat.send` yetkisi ve aynı hız sınırı/QR korumaları (T-23, ADR-007 K4) uygulanır; ayrı bir yol açılmaz.
6. İçerik görüntüleme ve gönderme ADR-007 kontrollerine tabidir: görüntüleme log'u, filigran (kullanıcı kimliği + zaman), `frame-ancestors` yalnızca Zoho alanları, CSP.
7. **MFA boşluğu (açık, bkz. Açık noktalar 1):** K15 MFA'yı zorunlu kılar; widget oturumu Zoho girişine dayanır ve platform MFA'sı çalışmaz. Önerilen yön: widget belirteci, önceden platformda MFA ile açılmış ve Zoho hesabına bağlanmış bir platform oturumu/cihaz bağıyla üretilir; içerik görme (`content.view`) bu bağ olmadan widget'ta verilmez. Bu ürün sahibi kararıdır.

### C. Zoho owner değişiminin sohbet owner'ına yansıması
1. **Yön tek taraflıdır:** Zoho kayıt owner'ı → platform sohbet owner'ı. Platformdaki owner değişimi Zoho kaydının owner'ını **değiştirmez** (K13 bunu istemiyor; döngü ve çift yazar riski). İleride istenirse ayrı ADR.
2. **Ayar modeli (varsayılan kapalı, "isteğe bağlı"):** `owner_sync` ayarı kapsam başına (organizasyon varsayılanı, kanal/hat, modül; sohbet düzeyinde "sabitle/pin" istisnası) şu kiplerden birini alır:
   - `off`: hiçbir şey yapılmaz (varsayılan).
   - `suggest`: değişiklik önerilir; yetkili kullanıcı (güncel owner veya ekip lideri/`chat.assign_owner`) onaylarsa uygulanır.
   - `auto`: kurallar sağlanırsa otomatik uygulanır.
   Ayarı yalnızca `system.manage` veya `grant.manage` düzeyinde yetkili (CEO/Admin, ADR-006) değiştirir; her değişiklik audit'e yazılır.
3. **Algılama (kaynak bağımsız tasarım):** Üç olası kaynak vardır: (a) Zoho Notification API / izleme (watch) aboneliği, (b) Zoho workflow kuralı + webhook (owner alanı değişince), (c) periyodik uzlaştırma (son değişiklik zamanına göre sorgulama). Hangisi owner değişimini bildirir, kapsamı, gecikmesi, abonelik ömrü/yenilemesi, plan/edition sınırı: hepsi **doğrulanacak**. Tasarım kararı: **(c) her durumda bulunur** (güvenlik ağı; kaçırılan bildirim, silme/merge ve çıkmış abonelik için), (a) veya (b) gecikmeyi azaltan hızlandırıcıdır. Üçü de aynı normalleştirilmiş olaya iner: `{module, record_id, kaynak, gözlem_zamanı}`; owner değeri olaydan alınmaz.
4. **Bildirim bir ipucudur, doğru kaynak değildir:** olay gelince worker Zoho API'den kaydın **güncel owner'ını kendisi okur** (pull-after-notify). Böylece sahte/sırasız/yinelenen bildirim yetki üretemez; sıra sorunu çözülür (her zaman en son değer okunur). Gelen bildirim uç noktası webhook kuralını izler: kimlik/gizli doğrula (Zoho'nun sunduğu doğrulama yöntemi **doğrulanacak**) → ham kaydet → 200 → kuyruk (ADR-003 deseni; Redis kaynak değil, PostgreSQL kaynak). Ham gövde kişisel veri taşıyabilir: ADR-009 TTL kuralı bu tablolara da uygulanır.
5. **Kenar tetiklemeli, seviye tetiklemeli değil:** `patients` üzerinde son görülen Zoho owner'ı (`zoho_owner_user_id`, `zoho_owner_seen_at`) tutulur. Senkron yalnızca görülen owner **değiştiyse** çalışır. Platformda sonradan elle yapılan devir (manual/transfer) bir sonraki Zoho değişikliğine kadar ezilmez; aksi hâlde uzlaştırma işi her turda eski Zoho değerini geri yazar (ping-pong).
6. **Eşleme ve uygunluk kontrolü:** Zoho owner → `users.zoho_user_id` → platform kullanıcısı. Şunlarda **değişiklik uygulanmaz**, olay "uygulanamadı" olarak sebebiyle kaydedilir ve uyarı üretir; sohbet mevcut owner'ında kalır (sahipsiz bırakılmaz): kullanıcı eşlenemiyor, pasif, o sohbetin kapsamında (hat/ekip) `chat.view` yetkisi yok (ADR-006), ayar `off`, sohbet pinli, bağ eşleşmemiş. Yani Zoho owner'ı yetki **vermez**; yalnızca platformun zaten yetkili saydığı birine atama önerir/yapar (kural 4).
7. **Uygulama:** mevcut owner devri servisiyle aynı tek transaction (rapor §13.1): güncel `chat_owners` satırı `FOR UPDATE`, `valid_to=now()`, yeni satır, `assigned_by=NULL` (sistem), yeni `reason='zoho_sync'` (**yeni migration gerekir**: mevcut CHECK `auto/manual/transfer/user_left/escalation`). `chat_owners_one_current` eşzamanlı çift owner'ı engeller; eşzamanlı insan devriyle yarışta iyimser kontrol (`expected_current_owner_record_id`) başarısız olursa olay yeniden değerlendirilir, bir kez daha denenir, sonra `suggest`'e düşer. `audit_logs`: kaynak=`zoho`, olay kimliği, eski/yeni owner, kapsam.
8. **Bir kaydın tüm sohbetleri:** `auto`'da kaydın tüm güncel bağlı sohbetleri (kapsamdaki hatlar) yeni owner'a geçer; sohbet bazlı `pin` istisnadır. **Merge, silme, Lead→Contact dönüşümü gibi yapısal olaylar owner senkronunu tetiklemez**: bu olaylarda owner değişimi görülse bile `suggest`'e düşer (Zoho merge'in korunan kaydın owner'ını getirmesi toplu ve istenmeyen devir üretebilir).
9. **Etki ve çakışma uyarısı (K2):** K2 (VARSAYIM) eski owner erişimini anında kapatır. Zoho'da kayıt owner'ını değiştirebilen biri böylece platformda erişim kaydırabilir. Bu, yetkiyi dolaylı olarak Zoho'ya bağlar (kural 4 gerilimi). Önlemler: madde 6 uygunluk kontrolü, `auto` kipinin varsayılan kapalı olması, toplu değişiklik freni (C-10), tam audit, ADR-007 alarmı. Konuşma ortasında erişimin düşmesi için K2'nin süreli handover grant seçeneği (`chat_grants kind=handover`) senkronda **isteğe bağlı** kullanılabilir (ürün sahibi kararı, Açık nokta 4).
10. **Toplu değişiklik freni:** Zoho'da toplu owner aktarımı (mass transfer) yaygın bir işlemdir (**doğrulanacak**). Kısa sürede eşik üstü olay (ör. dakikada/saatte N; [ÖNERİ], pilotta belirlenir) gelirse `auto` kendiliğinden `suggest`'e düşer ve alarm üretilir (ADR-007 K8). Güvenlik: ele geçirilmiş bir Zoho hesabı ile toplu owner kaydırma bu fren ve uygunluk kontrolüyle sınırlanır.
11. **Gecikme:** senkron eventually-consistent'tir. Bildirim gecikmesi **doğrulanacak**; uzlaştırma aralığı [ÖNERİ] 15 dk, pilotta ayarlanır. Arayüzde sahibin kaynağı ("Zoho'dan, tarih") ve son uzlaştırma zamanı gösterilir. Gecikme penceresinde erişim eski owner'a göre hesaplanır; bu bilinçli kabuldür.
12. **Hata:** Zoho API hatası/429/yetki (OAuth) → mevcut deseni izler: iş deneme hakkını tüketmeden artan beklemeyle ertelenir, alarm (T-17 politikası). Kalıcı eşleme hataları (eşlenemeyen kullanıcı) yeniden denenmez, bir "uygulanamadı" kuyruğunda yetkiliye gösterilir. Hiçbir hata sohbeti sahipsiz bırakmaz.
13. **Çoklu owner kavramları karışmasın:** Zoho owner'ı bir kullanıcıdır (ekip değildir). Sohbet owner'ı şu an ekip ise (yeni sohbet kuyruğu, K3): Zoho owner'ının o ekibin üyesi olması hâlinde kullanıcıya atanır; üyeliği yoksa ve kapsam yetkisi varsa davranış ürün sahibi kararıdır (Açık nokta 5).

## Neden
- Mevcut tarihçeli bağ/sahiplik tabloları K13'ün tamamını karşılar; yeni kolon yalnızca Zoho'dan gelen durumu (görülen owner, silinme) taşır. Güncel bağı ikinci bir yerde tutmak tutarsızlık üretir.
- Pull-after-notify ve kenar tetiklemeli senkron, bildirim güvenilmezliği (kayıp, sıra, tekrar, sahtecilik) altında doğruluğu platformda tutar.
- Zoho owner'ını yetki yerine "öneri/uygunluk kontrollü atama" saymak kural 4'ü korur; widget beyanı hiçbir noktada yetki kaynağı değildir.
- Varsayılan kapalı + suggest kipi, K2'nin sert etkisini (anında erişim kaybı) ve toplu aktarım riskini yönetilebilir kılar.

## Alternatifler
- `chats.zoho_record_id` kolonu: çift doğru kaynak, merge/dönüşümde tarihçe kaybı; reddedildi.
- Yalnızca Zoho owner'ını yetki kaynağı yapmak (erişim = Zoho owner'ı): kural 4'e aykırı; reddedildi.
- Seviye tetiklemeli senkron (her turda Zoho = platform): platformdaki elle devirleri ezer, ping-pong; reddedildi.
- Çift yönlü senkron (platform owner → Zoho): K13 istemiyor, döngü ve izinsiz Zoho yazımı; ertelendi.
- Yalnızca bildirime güvenmek (uzlaştırma yok): kaçırılan olayda kalıcı sapma; reddedildi.
- Bildirim gövdesindeki owner değerini doğrudan kullanmak: sahte/sırasız bildirimle yetki kayması; reddedildi.

## Riskler
- Zoho'nun owner değişimi bildirme yolları (watch, workflow, webhook) çalışmayabilir veya plan/edition ile sınırlı olabilir; bu durumda yalnızca uzlaştırmaya (gecikmeli) düşülür. Mevcut hesap süresi dolmuş free edition (T-02 notu); üretim planında yeniden bakılmalı.
- Zoho hesabı ele geçirilirse (veya yanlış toplu aktarım) owner senkronu üzerinden platformda erişim kayması: uygunluk kontrolü, toplu frene ve auto'nun kapalı varsayılanına bağlı.
- Widget MFA boşluğu (B-7): çözülmezse K15 "MFA zorunlu" ilkesi widget yolunda delinmiş olur.
- Telefonla eşleşmede yanlış kayıt (paylaşılan numara, K1): yanlış kayda bağ açılırsa widget'ta başka hastanın sohbeti görünür. Çok eşleşmede otomatik bağ yok; yanlış bağ `correction` ile düzeltilir ve loglanır.
- `users.zoho_user_id UNIQUE` şu an global (organizasyon kapsamsız); çok kiracılık (K6) geldiğinde `(organization_id, zoho_user_id)` olmalı. Şimdilik tek organizasyon.
- Zoho API kotası: pull-after-notify ve uzlaştırma çağrı sayısını artırır; kota ve toplu çağrı yöntemi **doğrulanacak**.
- `chat_owners.reason` ve `patients` alanları için migration gerektiği için şema incelemesi (`architect` + insan) şart.

## Açık noktalar (ürün sahibi / doğrulama; [AÇIK] olanda varsayım yapılmaz)
1. **[AÇIK] Widget'ta MFA:** widget oturumu platform MFA'sına nasıl bağlanır (öneri B-7) veya Zoho'nun kimliği yeterli sayılır mı?
2. **[AÇIK] Widget'ta hangi sohbetler görünür:** yalnızca kaydın güncel bağlı sohbetleri mi, yoksa K1 gereği mesajı o kayda (`messages.patient_id`) ait olan paylaşımlı numara sohbetleri de mi?
3. **[AÇIK] Owner senkron varsayılanı ve kapsamı:** `off` varsayılanı onaylanıyor mu; ilk pilotta hangi kip (suggest mi auto mu); tüm hatlar mı yalnızca belirli hatlar/ekipler mi?
4. **[AÇIK] K2 etkisi:** Zoho owner değişiminde eski owner erişimi anında mı kapanır, yoksa süreli handover grant mı açılır (K2 hâlâ VARSAYIM, T-15)?
5. **[AÇIK] Ekip sahipli sohbet:** sohbet ekip kuyruğundayken Zoho owner'ı o ekipte değilse ne olur (uygulama / öneri / yok say)?
6. **[AÇIK] Elle devir ile Zoho çakışması:** platformda elle devredilmiş sohbet, sonraki Zoho owner değişikliğinde ezilsin mi (varsayılan öneri: pin yoksa ezilir; pin sohbeti korur)?
7. **[AÇIK] Toplu değişiklik eşiği** ve alarm alıcıları (pilotta ölçülür).
8. **[AÇIK] Eşleşmemiş sohbet kuyruğu** hangi ekibin/rolün sorumluluğunda; kim eşleştirir (K3 ve T-15 ile birlikte).
9. **Doğrulanacak (Zoho):** owner değişimi bildirim yolları ve gecikmesi; watch aboneliğinin ömrü/yenilemesi; webhook/bildirim doğrulama yöntemi; plan/edition sınırları; toplu aktarımın olay üretimi; silme/çöp kutusu/geri yükleme ID davranışı; merge sonrası ID'ler ve olaylar; Lead→Contact dönüşüm ID'si; telefonla arama API'si; `zoho_proof` biçimi; 3. taraf çerez davranışı; API kotası. Hepsi `docs/dogrulama/zoho-owner-widget.md` ile bağlanacak.

## Etkilenen dosyalar ve tablolar
Mevcut, **değişmeden** kullanılır: `chat_patient_links`, `chat_owners`, `patients`, `users.zoho_user_id`, `audit_logs`, `chat_grants` (handover).
Taslak migration listesi (**yazılmadı**; numaralar öneridir, insan onayı sonrası):
- `0005_chat_owners_reason_zoho_sync`: `chat_owners_reason_chk`'ye `'zoho_sync'` eklenmesi (CHECK'i düşürüp yeniden kurma).
- `0006_patients_zoho_state`: `patients` için `zoho_owner_user_id text NULL`, `zoho_owner_seen_at timestamptz NULL`, `zoho_deleted_at timestamptz NULL`, `zoho_last_synced_at timestamptz NULL`; `chat_patient_links` için `closed_reason text NULL` (ör. `record_deleted`, `merged`, `converted`).
- `0007_owner_sync`: `owner_sync_settings` (organization_id, kapsam türü/kimliği, mod `off|suggest|auto`, güncelleyen, zaman); `chats` veya ayrı tabloda sohbet `pin`; `zoho_owner_events` (ham/normalize bildirim, dedupe anahtarı, durum `received|applied|suggested|skipped|failed`, sebep kodu); gerekirse öneri kuyruğu.
- `izgi_app` yetkileri yeni tablolar için ayrıca değerlendirilecek (ADR-002 en az yetki).
Kod/sözleşme tarafı (yazılmaz, ilgili fazda): `packages/access` (widget belirteci yetkisi, uygunluk kontrolü), `docs/api/openapi.yaml` (`/widget/session` `record` şeması; kayda göre sohbet listesi uç noktası; Zoho bildirim uç noktası; owner-sync ayar uç noktaları), `apps/webhook` (Zoho bildirim girişi), `apps/worker` (owner-sync ve uzlaştırma işleri), `apps/widget`.
Takip: T-24 (a, b, c) bu ADR ile tasarlandı; T-25 "Zoho kayıt owner senkronu" ve "widget'tan yazma" maddeleri burada çerçevelendi.
