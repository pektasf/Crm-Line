# WhatsApp–Zoho Hasta İletişim Platformu 

**Uçtan Uca Ürün, Mimari, Güvenlik, Operasyon ve İş Planı Raporu — v2.1** 

2 Aralık 2026 · Şirket içi kullanım · Gizli (sağlık verisi işleyen sistem tasarımını içerir) 

**v2.1 nedir?** v2.0 incelemesinde bulunan çelişkileri, şema hatalarını ve eksik bölümleri kapatan sürümdür. Bu belgede her karar **[VERİLDİ]** , **[VARSAYIM]** veya **[AÇIK]** etiketiyle işaretlidir. **[VARSAYIM]** etiketli maddeler, sahibi onaylayana kadar geçerli çalışma varsayımıdır; onaylanmazsa ilgili bölüm revize edilir. Resmî dokümanla doğrulanmamış dış bilgiler **[DOĞRULANACAK]** ile işaretlidir ve kodlamadan önce Bölüm 20'deki listeyle kapatılmalıdır. 

## 1. Yönetici özeti 

Platform, sağlık kurumunun ana WhatsApp numaralarına gelen hasta iletişimini merkezi olarak toplar, doğru hastaya ve doğru personele bağlar, Zoho CRM içinde widget olarak sunar ve tüm işlem geçmişini denetlenebilir biçimde saklar. 

**Ana vaat:** Hastanın mesajı doğru kanaldan gelir, doğru hastaya bağlanır, doğru personele atanır, Zoho'da doğru kayıtta görünür ve hiçbir erişim ya da değişiklik iz bırakmadan geçmez. 

**Konumlandırma:** "Zoho-merkezli, hiyerarşik erişimli, denetlenebilir sağlık kurumu WhatsApp iletişim katmanı." Genel WhatsApp ürünlerinin bu alanlarda _daha az derin_ olduğu iddia edilir; hiçbirinde bulunmadığı iddia edilmez (Bölüm 5). 

Page 1 of 31 

|Başlık|Karar|
|---|---|
|Kullanım modeli|**[VARSAYIM]**İlk sürüm şirket içi araç. Şema çok<br>kiracıya hazır (<br>`organization_id`), ancak çok<br>kiracılı ticari ürün özellikleri (faturalama, kiracı<br>yönetimi) MVP dışı|
|Ana kanal|Meta WhatsApp Cloud API|
|QR|Yalnızca izlenen, düşük hacimli, ikincil kanal; Faz 4|
|Kayıt sistemi|Zoho (hasta kaydı); platform ise mesaj ve sahiplik<br>kaydının sahibi|
|MVP süresi|Faz 0–3 ≈ 11 hafta; pilot dahil ≈ 18 hafta|
|En büyük riskler|KVKK uyumu, Zoho veri konumu, QR kararsızlığı,<br>widget kimlik doğrulama|



## 2. Problem tanımı 

Sağlık kurumlarında WhatsApp; randevu, ön bilgilendirme, tedavi süreci ve belge paylaşımı için kritik kanaldır. Mevcut araçlarla (TimelinesAI dahil) yaşanan sorunlar: 

- Birden fazla numara farklı personelde dağılır; merkezi görünüm yoktur. 

- Sohbetler yanlış hastaya bağlanabilir; aynı numara aile, tercüman veya acente tarafından kullanılabilir. 

- Personel değişince sohbet geçmişi ve erişim devri belirsizdir. 

- Herkes tüm sohbetleri görebildiği için gizlilik ve KVKK riski doğar. 

- QR bağlantısı kopabilir; kopma sırasında mesajlar kaydedilmeyebilir. 

- Kullanıcılar konuşma geçmişini silebilir; kayıt bütünlüğü bozulur. 

_Not: Kullanıcı yorumlarından derlenen zayıf yönler bireysel yorumlardır ve tüm kullanıcıları temsil etmeyebilir. Pilot sırasında kendi verimizle doğrulanacaktır._ 

## 3. Kullanıcılar ve ihtiyaçlar 

|Kullanıcı|İhtiyaç|Platformdaki karşılığı|
|---|---|---|
|Hasta|Hızlı, doğru kanaldan iletişim|WhatsApp, medya, şablon|
|Temsilci|Doğru sohbeti görme, yanıtlama,<br>not alma|Zoho widget, gelen kutusu|



Page 2 of 31 

|Kullanıcı|İhtiyaç|Platformdaki karşılığı|
|---|---|---|
|Ekip lideri|Yük dağılımı, atama, devir,<br>escalasyon|Kuyruk, atama kuralları|
|Birim yöneticisi|Birim geneli görünüm|Hiyerarşik erişim, temel raporlar|
|Denetçi|Kayıt bütünlüğü ve erişim izi|Salt-okunur erişim, audit log|
|Pazarlama|Kaynak ve kampanya takibi|`source_ref`, kaynak raporu|
|IT / güvenlik|Süreklilik ve güvenlik|İzleme, yedekleme, runbook|
|KVKK|Hukuki uyum|Saklama, silme, aydınlatma, erişim|
|sorumlusu||kayıtları|



## 4. Kapsam 

### 4.1 MVP kapsamı (v2.0'daki çelişki giderildi) 

v2.0'da "çift yönlü yanıt yapılmayacak" (4.2) ile "widget'ta mesaj yazma MVP'de" (11.1, 20) çelişiyordu. **[VERİLDİ]** Çözüm, kapsamı ikiye bölmektir: 

|Özellik|MVP|Sonraya|
|---|---|---|
|Cloud API'den gelen mesajı alma, Zoho'ya<br>yazma|✔||
|Platform panelinden mesaj gönderme (24 saat<br>penceresi + şablon kontrolü)|✔||
|Zoho widget'ta**salt-okunur**sohbet<br>görüntüleme, hasta eşleştirme, devir|✔||
|Zoho widget'tan mesaj gönderme||Faz 5|
|Zoho iş akışından (workflow) otomatik<br>WhatsApp mesajı||Faz 5|
|Tarihli sahiplik, hiyerarşik erişim, audit log|✔||
|QR ile izleme (yalnızca okuma ve kayıt)|Faz 4||
|Şablon yönetimi|Temel (liste, durum<br>izleme)|Gelişmiş<br>editör|
|SLA, otomasyon, Zoho Desk, raporlama panoları||Faz 5|



Page 3 of 31 

### 4.2 Kapsam dışı 

AI otomatik yanıt ve klinik öneri; broadcast/kampanya motoru; diğer kanallar (Instagram, e- posta, web chat); Flow Builder; QR üzerinden toplu veya giden kampanya mesajı; çok dilli çeviri; çok kiracılı faturalama. 

## 5. Pazar ve rekabet analizi 

Aşağıdaki tablo genel bilgiye dayanır. **[DOĞRULANACAK]** Faz 0'da her ürün için güncel özellik, rol/denetim yetenekleri ve fiyat resmî sitelerden doğrulanacaktır. 

|Seçenek|Güçlü yan|Bizim için risk / ders|
|---|---|---|
|TimelinesAI (mevcut)|QR ile kişisel hesap, ortak<br>gelen kutusu, Zoho<br>entegrasyonu|Kayıt silinebilirliği, QR<br>kopması, gizlilik geri<br>bildirimleri|
|WATI, Interakt|Şablon, kampanya, düşük<br>maliyet|Kampanya odaklı; hasta<br>modeli zayıf olabilir|
|Respond.io, Trengo,<br>SleekFlow|Kural tabanlı yönlendirme,<br>SLA, rol yönetimi|Kurumsal planlarda rol ve<br>denetim kaydı olabilir;<br>farkımızı sınırlar|
|Chatwoot|Açık kaynak, kendi<br>sunucumuzda, API|Tarihli sahiplik, hasta modeli<br>ve Zoho eşleşmesi için<br>özelleştirme gerekir|
|WAHA / Evolution API|QR oturum yönetimi|Yalnızca API katmanı; iş<br>mantığı yok|
|Zoho yerleşik WhatsApp<br>(CRM/Desk/SalesIQ)|Doğal Zoho uyumu|Kapsamı doğrulanmadı;<br>çoklu numara, hiyerarşi ve<br>tarihli sahiplik<br>karşılamayabilir|



### 5.1 Build-vs-buy kararı 

#### v2.0 bu kararı atlamıştı. **[AÇIK, Faz 0, 2 gün]** Karar kapısı: 

1. Zoho yerleşik WhatsApp: çoklu numara, hiyerarşik görünürlük, silinemez kayıt ve sahiplik geçmişi karşılanıyor mu? 

2. Chatwoot + webhook: tarihli sahiplik ve hasta–chat ayrımı eklenebiliyor mu, KVKK konumu uygun mu? 

Page 4 of 31 

3. İkisi de yetersizse sıfırdan geliştirme gerekçelidir. Chatwoot'un parçaları veya WAHA yine yeniden kullanılabilir. 

**[VARSAYIM]** Bu rapor, kapının sıfırdan geliştirme yönünde sonuçlanacağı varsayımıyla yazılmıştır. 

## 6. Karar kaydı 

v2.0 bazı kararları sessizce seçmişti. Hepsi artık açıkça yazılıdır. 

|#|Konu|Durum|Karar|
|---|---|---|---|
|K1|Bir numara, birden fazla<br>hasta|**[VERİLDİ]**|Desteklenir (<br>`patient_contacts`çoktan<br>çoğa). Personel konuşma sırasında hasta<br>seçer; mesaj bazında<br>`patient_id`tutulur|
|K2|Eski owner erişimi|**[VARSAYIM]**|Varsayılan anında kapanır. Yönetici,<br>gerekçeli ve süreli (7–30 gün) salt-okunur<br>`handover`grant'i verebilir|
|K3|Yeni cloud sohbeti|**[VARSAYIM]**|Kanalın ekip kuyruğunda başlar; kural bazlı<br>atama Faz 5|
|K4|Zoho hasta modülü|**[AÇIK]**|Contacts / Leads / özel modül. Şema üçünü<br>de destekler (<br>`zoho_module`). Widget ve<br>alan eşlemesi karara bağlı|
|K5|Mesajın Zoho'daki<br>karşılığı|**[VERİLDİ]**|MVP: zaman pencereli (30 dk) konuşma<br>özeti Notu. Her mesaj ayrı Not olmaz. Desk<br>ticket Faz 5|
|K6|Çok kiracılık|**[VARSAYIM]**|Şirket içi araç. Tüm tablolarda<br>`organization_id`bulunur, ancak MVP'de<br>tek kuruluş çalışır|
|K7|Silinemez kayıt ve KVKK<br>silme|**[VERİLDİ]**|Mesaj içeriği uygulama kullanıcısı<br>tarafından silinemez. Saklama süresi<br>sonunda ve hukuki talep halinde yetkili<br>_veri sorumlusu rolü_denetimli<br>anonimleştirme/imha yapar (Bölüm 13.4).<br>Hukuk danışmanıyla teyit edilecek|
|K8|QR kullanımı|**[VERİLDİ]**|Yalnızca izleme; giden mesaj yok; yalnızca<br>izin listesindeki kişiler kaydedilir|



Page 5 of 31 

|#|Konu|Durum|Karar|
|---|---|---|---|
|K9|Hosting|**[AÇIK]**|Türkiye veya AB. Zoho veri merkezi<br>konumu ayrıca kararlaştırılacak (Bölüm<br>13.3)|
|K10|Widget kimlik<br>doğrulama|**[VERİLDİ]**|Zoho'dan gelen kimlik beyanı tek başına<br>yeterli değil; sunucu tarafında doğrulanır<br>(Bölüm 11.2)|
|K11|Ekip|**[VARSAYIM]**|Yalın çekirdek + kademeli katılım (Bölüm<br>17)|



## 7. Çekirdek ilkeler 

1. `chat_id` bizim UUID'mizdir; WhatsApp kimliğine veya numaraya bağlı değildir. 

2. Chat ≠ hasta. Aralarındaki bağ tarihçelidir. 

3. Sahiplik bir alan değil, tarihçeli kayıttır. 

4. Erişim saklanmaz, hesaplanır. 

5. Mesajlar ve denetim kayıtları salt-ekleme (append-only) tutulur; bu veritabanı düzeyinde zorlanır (Bölüm 8.3). 

6. Zoho merge chat kimliğini değiştirmez. 

7. Yetki platformda kalır; Zoho widget yalnızca arayüzdür. 

8. Webhook'ta önce ham kayıt, sonra yanıt, sonra işleme. 

## 8. Mimari 

### 8.1 Bileşenler 

|Bileşen|Görev|Öneri|
|---|---|---|
|Kanal katmanı|Meta webhook alımı, imza<br>doğrulama, gönderim; QR için<br>WAHA/Evolution|Node.js (TypeScript)|
|Kuyruk ve işleyici|Eşleştirme, Zoho yazımı, medya<br>indirme, yeniden deneme|Redis + BullMQ|
|Veritabanı|Sohbet, sahiplik, mesaj, yetki,<br>denetim|PostgreSQL|



Page 6 of 31 

|Bileşen|Görev|Öneri|
|---|---|---|
|Zoho bağlayıcı|Kişi arama, Not, özel alan, ek;<br>OAuth ve limit yönetimi|Ayrı modül, hız sınırlayıcılı|
|Yetki servisi|Erişim hesaplama, grant, hiyerarşi|Çekirdek servis; widget ve panel<br>ortak kullanır|
|Web paneli|Gelen kutusu, hiyerarşi, izleme|React / Next.js + WebSocket|
|Zoho widget|Zoho kaydı içinde sohbet<br>görünümü|Zoho Widget SDK, iframe|
|Medya deposu|Şifreli nesne depolama|S3 uyumlu, saklama kuralı|
|Gözlemlenebilirlik|Metrik, log, alarm|Prometheus/Grafana veya<br>eşdeğeri|



### 8.2 Mesaj alma akışı ve sıra garantisi 

1. Webhook gelir → `X-Hub-Signature-256` doğrulanır → ham olay `webhook_events` tablosuna yazılır → HTTP 200. 

2. İşleyici olayı kuyruktan alır. Olay tipi ayrılır: mesaj, durum, şablon, hesap olayı. 

3. **Sıra sorunu:** Durum olayı ( `delivered` ) mesaj kaydından önce gelebilir. Bu durumda durum olayı `pending_orphan` olarak saklanır ve mesaj oluşunca yeniden eşleştirilir (en fazla 24 saat, sonra alarm). 

4. Tekilleştirme: `wa_message_id` (gelen) ve `client_message_id` (giden) ile. 

5. Eşleştirme: telefon E.164 → `contacts` → Zoho araması → `patients` / eşleşmemiş kuyruk. 

6. Zoho yazımı ayrı bir iş olarak ( `zoho_sync_jobs` ) yürür; başarısızlık mesaj kaydını etkilemez. 

### 8.3 Bütünlük mekanizmaları 

- `messages` ve `audit_logs` tablolarında uygulama rolünün `UPDATE` / `DELETE` yetkisi 

- **yoktur** . Redaksiyon ve düzeltme ayrı `message_revisions` tablosuna _yeni satır_ olarak yazılır. 

- `audit_logs` için zincirleme hash ( `prev_hash` , `row_hash` ); günlük bir özet harici, 

- değiştirilemez depoya (WORM) yazılır. 

- Ham webhook olayları değiştirilemez nesne depolamada da tutulur. 

- Yedekleme şifreli ve ayrı konumda; geri yükleme üç ayda bir test edilir. 

Page 7 of 31 

## 9. Veri modeli (v2.1) 

v2.0'a göre eklenen: organizasyon/kullanıcı/ekip/rol tabloları, `webhook_events` , `message_templates` , `media_objects` , `zoho_sync_jobs` , `assignment_rules` , `message_revisions` , `qr_allowlist` . Düzeltilenler: `patient_contacts` anahtarı, tek güncel sahip kısıtı, `current_patient_id` kaynağı, nullable `client_message_id` , polimorfik `owner_id` . 

```
-- ORGANİZASYON VE KULLANICI
organizations (id uuid PK, name, created_at);
org_units (
  id uuid PK, organization_id FK, parent_unit_id FK NULL, name
);
teams (
  id uuid PK, organization_id FK, unit_id FK, name, lead_user_id FK NULL
);
users (
  id uuid PK, organization_id FK, email UNIQUE, full_name,
  zoho_user_id text NULL UNIQUE,
  status text,                -- active | suspended | left
  mfa_enabled boolean, created_at, left_at NULL
);
team_members (
  team_id FK, user_id FK, valid_from, valid_to NULL,
  PRIMARY KEY (team_id, user_id, valid_from)
);
roles (id PK, code UNIQUE);     -- super_admin | unit_manager | team_lead |
agent | auditor
role_assignments (
  id uuid PK, user_id FK, role_id FK,
  scope_type text,            -- org | unit | team
  scope_id uuid, valid_from, valid_to NULL, assigned_by
);
-- KANAL VE KİŞİLER
channels (
  id uuid PK, organization_id FK,
  type text CHECK (type IN ('cloud_api','qr_session')),
  phone_e164 UNIQUE, display_name,
  owner_user_id FK NULL, default_team_id FK NULL,
```

Page 8 of 31 

```
  status text, meta_waba_id, meta_phone_number_id,
  created_at, updated_at
);
```

```
contacts (
  id uuid PK, organization_id FK,
  wa_id text NULL, phone_e164 text NULL, wa_name,
  country_code, is_business boolean, opt_in_status text,
  created_at,
  UNIQUE (organization_id, phone_e164)
);
```

```
-- wa_id ve phone_e164 ayrı tutulur; Meta kimlik modeli değişirse
-- (ör. kullanıcı adı) telefonsuz kontak desteklenebilsin diye ikisi de NULL
olabilir,
-- ancak en az biri dolu olmalıdır (CHECK).
```

```
patients (
  id uuid PK, organization_id FK,
  zoho_module text, zoho_id text, zoho_account_id,
  full_name, merge_history jsonb, created_at, updated_at,
  UNIQUE (zoho_module, zoho_id)
);
```

```
patient_contacts (
  id uuid PK,                 -- yapay anahtar: bağla/kaldır/yeniden bağla
tarihçesi
  patient_id FK, contact_id FK,
  relation text,              -- self | relative | guardian | interpreter |
agency | unknown
  verified boolean, valid_from, valid_to NULL
);
CREATE UNIQUE INDEX ON patient_contacts (patient_id, contact_id) WHERE
valid_to IS NULL;
```

```
-- SOHBET
chats (
  id uuid PK, organization_id FK,
  channel_id FK, contact_id FK,
  status text,                -- open | waiting | closed | archived
  priority text, first_response_at, last_inbound_at, last_outbound_at,
  unread_count int, sla_due_at NULL, created_at,
  UNIQUE (channel_id, contact_id)
);
```

- `-- current_patient_id KOLONU YOK: güncel hasta, chat_patient_links'ten -- (valid_to IS NULL) türetilir; performans için materialized view veya` 

- `-- tetikleyiciyle güncellenen önbellek kolonu kullanılabilir (kaynak her` 

Page 9 of 31 

```
zaman links).
chat_patient_links (
  id uuid PK, chat_id FK, patient_id FK,
  linked_by FK, link_reason text, -- phone_match | manual | merge |
correction
  valid_from, valid_to NULL
);
CREATE UNIQUE INDEX ON chat_patient_links (chat_id) WHERE valid_to IS NULL;
chat_owners (
  id uuid PK, chat_id FK,
  owner_user_id FK NULL, owner_team_id FK NULL,   -- polimorfik owner_id
yerine iki FK
  CHECK ((owner_user_id IS NULL) <> (owner_team_id IS NULL)),
  valid_from, valid_to NULL, assigned_by FK,
  reason text                 -- auto | manual | transfer | user_left |
escalation
);
CREATE UNIQUE INDEX ON chat_owners (chat_id) WHERE valid_to IS NULL;
```

```
chat_grants (
  id uuid PK, chat_id FK, user_id FK,
  scope text,                 -- read | reply | manage
  kind text,                  -- special | handover | audit
  purpose text NOT NULL, expires_at NOT NULL,
  granted_by FK, revoked_at NULL, created_at
);
```

```
-- MESAJ
messages (
  id uuid PK, chat_id FK,
  wa_message_id text NULL UNIQUE,
  client_message_id text NULL UNIQUE,   -- yalnızca giden mesajlarda dolu
  direction text CHECK (direction IN ('in','out')),
  sender_user_id FK NULL, patient_id FK NULL,
  message_type text, content text,      -- alan düzeyinde şifreli (Bölüm
13.2)
  media_object_id FK NULL, source_ref jsonb,
  template_id FK NULL,
  delivery_status text, error_code, error_message, retry_count int,
  content_hash text, sent_at, created_at
);
-- messages: UPDATE/DELETE yetkisi yok; zoho_* alanları messages'ta DEĞİL,
-- zoho_sync_jobs'ta tutulur (mesaj satırı değişmez kalsın).
```

Page 10 of 31 

```
message_revisions (
  id uuid PK, message_id FK,
  action text,                -- redact | correct | legal_erase
  reason text NOT NULL, performed_by FK, approved_by FK NULL,
  previous_content_hash, created_at
);
message_delivery_events (
  id uuid PK, message_id FK NULL, wa_message_id text,
  status text, occurred_at, raw_event_id FK, matched boolean, created_at
);
media_objects (
  id uuid PK, storage_key, mime_type, size_bytes, sha256,
  encrypted boolean, retention_until, created_at
);
message_templates (
  id uuid PK, channel_id FK, name, language, category,
  status text,                -- draft | pending | approved | rejected |
paused
  meta_template_id, body jsonb, updated_at
);
-- OLAY VE SENKRON
webhook_events (
  id uuid PK, channel_id FK NULL, source text,  -- meta | waha
  payload jsonb, signature_valid boolean,
  received_at, processed_at NULL, status text   -- received | processed |
failed | orphan
);
```

```
zoho_sync_jobs (
  id uuid PK, chat_id FK, message_id FK NULL,
  job_type text,              -- upsert_note | write_fields | attach_media |
merge_relink
  status text, attempts int, next_attempt_at, last_error, zoho_ref text,
  created_at, updated_at
);
assignment_rules (
  id uuid PK, organization_id FK, priority int, condition jsonb,
  action jsonb, enabled boolean
);
qr_allowlist (
```

Page 11 of 31 

```
  id uuid PK, channel_id FK, contact_phone_e164, added_by FK, created_at
);
-- DENETİM (append-only, zincirleme hash)
audit_logs (
  id bigserial PK, user_id FK NULL, chat_id NULL, patient_id NULL,
  action text, target_type, target_id, metadata jsonb,
  ip_address, user_agent, occurred_at,
  prev_hash text, row_hash text
);
```

### 9.1 Dizinler (asgari) 

- `messages (chat_id, sent_at DESC)` — sohbet akışı 

- `chats (channel_id, status, last_inbound_at DESC)` — gelen kutusu 

- `chat_owners (owner_user_id) WHERE valid_to IS NULL` ve `(owner_team_id)` 

- `WHERE valid_to IS NULL` 

- `zoho_sync_jobs (status, next_attempt_at)` — yeniden deneme tarayıcısı `webhook_events (status, received_at)` 

- `audit_logs (chat_id, occurred_at)` , `(user_id, occurred_at)` 

### 9.2 Hasta bağı ve merge 

Zoho'da iki hasta birleştirildiğinde: Zoho webhook'u veya periyodik uzlaştırma işi tetiklenir; `patients` kaydı yeni `zoho_id` 'ye bağlanır, `merge_history` güncellenir, `chat_patient_links` 'te eski bağ kapanır ve yeni bağ açılır. `chat_id` , mesajlar ve sahiplik değişmez. Uzlaştırma işi (günlük) Zoho'da silinmiş veya birleşmiş kayıtları da yakalar. 

## 10. Ana numaralar ve otomatik veri akışı 

### 10.1 Cloud API 

- Kurum, ana numaralarını Meta Business hesabına bağlar; platform her numara için webhook aboneliği kurar. 

- Gelen mesaj, medya ve durum olayları webhook ile gelir (Bölüm 8.2 akışı). 

- Medya indirme işi kuyruktan, Meta'nın süreli indirme bağlantıları dolmadan yapılır. **[DOĞRULANACAK]** bağlantı ömrü ve yeniden alma yöntemi. 

- 24 saatlik konuşma penceresi dışında yalnızca onaylı şablon gönderilir. Pencere durumu `chats.last_inbound_at` üzerinden hesaplanır. 

Page 12 of 31 

### 10.2 QR oturumu (Faz 4, yalnızca izleme) 

- WAHA veya Evolution API katmanı kullanılır; giden mesaj ve toplu gönderim kapalıdır. 

- Bağlı hesaptaki tüm sohbetleri sisteme almak yerine `qr_allowlist` ile yalnızca tanımlı kişiler (ör. hasta numaraları) kaydedilir. Allowlist dışındaki mesajlar kalıcı olarak saklanmaz. 

- Çalışan, kişisel hesabını bağlamadan önce yazılı onay verir; onay kaydedilir. 

- Kopma tespiti: oturum durum olayı ve periyodik sağlık kontrolü. Kopma süresi işaretlenir, olası boşluk kullanıcıya bildirilir. 

- **[VERİLDİ]** QR, kritik hasta iletişimi için ana kanal olmaz. 

### 10.3 Meta tarafında ön koşullar 

|Konu|Durum|
|---|---|
|Ana numaralar şu an WhatsApp Business<br>uygulamasında mı kullanılıyor? Cloud API'ye<br>geçişte uygulama ve API birlikte çalışıyor<br>mu?|**[AÇIK / DOĞRULANACAK]**Geçiş şekli, QR<br>ihtiyacını değiştirebilir|
|Kullanıcı kimliğinin telefon numarasından<br>bağımsızlaşması (kullanıcı adı vb.)|**[DOĞRULANACAK]**Şema bu yüzden<br>`wa_id`<br>ve<br>`phone_e164`alanlarını ayrı ve nullable<br>tutar|
|Direkt Cloud API mı, BSP (çözüm ortağı)<br>üzerinden mi?|**[AÇIK]**Şirket içi kullanımda direkt Cloud API<br>yeterli olabilir; ticari yolda Tech Provider<br>gereksinimi ayrıca incelenir|
|Ücretlendirme (konuşma/şablon bazlı),<br>şablon onay süreleri, işletme doğrulaması|**[DOĞRULANACAK]**|



## 11. Zoho widget mimarisi 

### 11.1 Kapsam 

MVP'de widget **salt-okunur sohbet görünümü, hasta eşleştirme/düzeltme ve sahiplik devri** sunar (Bölüm 4.1). Widget'ta bulunacaklar: hastaya bağlı sohbet listesi, okunmamış sayısı, mesaj akışı ve medya önizleme, iç not, güncel owner, panele derin link, yetkiye göre salt-okunur veya devir yetkili mod. Mesaj gönderme Faz 5'te eklenir. 

Page 13 of 31 

### 11.2 Kimlik doğrulama ve yetki (v2.0'daki zayıf nokta) 

"Zoho yalnızca kullanıcı kimliğini taşır" ifadesi yeterli değildir: iframe'den gelen kimlik beyanı sunucuda doğrulanmazsa taklit edilebilir. **[VERİLDİ]** Tasarım: 

1. Widget, Zoho SDK ile mevcut kullanıcı ve kayıt bilgisini alır. 

2. Widget, platforma kısa ömürlü bir oturum belirteci ister; platform kullanıcıyı **Zoho OAuth / sunucu tarafı Zoho API çağrısıyla** doğrular ve `users.zoho_user_id` ile eşler. Eşleşmeyen kullanıcı reddedilir. 

3. Her API çağrısında yetki servisi, kullanıcının o chat'e erişimini hesaplar. Zoho'dan gelen kayıt kimliği yalnızca "hangi hasta" bilgisidir, yetki kaynağı değildir. 

4. Belirteç ömrü kısa (ör. 15 dk), yenilenebilir ve iptal edilebilir. 

5. **[DOĞRULANACAK]** Üçüncü taraf çerez kısıtları iframe içinde oturum çerezini engelleyebilir; belirteç tabanlı (Authorization header) yaklaşım bu yüzden tercih edilir. Zoho Widget SDK ve resmî dokümantasyon Faz 0'da incelenecektir (v2.0'daki widget iddiaları yalnızca topluluk kaynağına dayanıyordu). 

## 12. Zoho entegrasyonu 

### 12.1 MVP: Zoho CRM + Not 

- Hasta kaydına yazılacak özel alanlar: `chat_id` , kanal telefonu, kaynak/referral, son mesaj zamanı, panel derin linki. 

- Mesajlar zaman pencereli (30 dk) tek “WhatsApp konuşma özeti” Notu olarak yazılır; Not güncellenir, yeni Not'a bölünme sınırı belirlenir (ör. 8 KB). 

- Medya Zoho'ya dosya olarak yüklenmez; süreli ve imzalı platform linki Not'ta yer alır. Bu, medyanın Zoho'ya geçmesini sınırlar (Bölüm 13.3). 

- Zoho yazımları `zoho_sync_jobs` üzerinden: artan bekleme, 429/5xx için hız sınırlayıcı, çok denemeden sonra “başarısız” kuyruğuna ve alarma düşer. 

- OAuth: yenileme belirteci güvenli depoda; yetki kapsamı asgari (CRM kayıt okuma/yazma, Not, alan). Kapsam listesi Faz 0'da kesinleşir. 

### 12.2 Zoho Desk (Faz 5) 

Sohbet hacmi arttığında her chat bir Desk ticket'a bağlanabilir; atama, SLA ve çözüm durumu Desk'te yönetilir. MVP'de yapılmaz. 

Page 14 of 31 

### 12.3 Eşleşmeyen numara 

**[VARSAYIM]** Otomatik hasta oluşturulmaz. Numara “eşleşmemiş” kuyruğuna düşer; yetkili personel mevcut hastaya bağlar veya Zoho'da yeni kayıt açar. Neden: yanlış/yinelenen hasta kayıtlarını önlemek. 

## 13. Erişim, sahiplik ve güvenlik 

13.1 Erişim kuralı (hesaplanır) 

Kullanıcı bir chat'i görebilir, eğer: 

1. Güncel `chat_owners` kaydında owner ise ( `owner_user_id` ). 

2. Owner bir ekipse ve kullanıcı o ekibin güncel üyesi ise ( `team_members` , `valid_to IS NULL` ). 

3. Owner'ın hiyerarşik üstüyse: ekip lideri / birim yöneticisi rol ataması, ilgili kapsamda ( `role_assignments` ). 

4. Süresi dolmamış, iptal edilmemiş `chat_grants` kaydı varsa. 

5. Denetçi rolünde ve kapsamı chat'i içeriyorsa (yalnızca okuma, görüntülemesi de loglanır). 

Eski owner'ın erişimi kayıt kapandığı an düşer. Sahiplik devri tek transaction'dadır: eski kayıt `valid_to=now()` , yenisi açılır; kısmi benzersiz dizin eş zamanlı iki güncel owner'ı engeller. Eş zamanlı devirlerde satır kilidi ( `SELECT ... FOR UPDATE` ) kullanılır. 

### 13.2 Rol matrisi 

|Rol|Görebildiği kapsam|Yetkiler|
|---|---|---|
|Süper admin|Tüm organizasyon|Sistem ayarları, kullanıcı/rol yönetimi<br>(mesaj içeriğini görme ayrı yetki)|
|Birim<br>yöneticisi|Birimin tüm sohbetleri|Ekip yönetimi, sahiplik devri, handover<br>grant|
|Ekip lideri|Ekibin sohbetleri|Atama, devir|
|Temsilci|Kendisine/ekibine atanmış<br>sohbetler|Mesajlaşma, not, etiket|
|Denetçi|Kapsamındaki sohbetler|Salt okuma, denetim günlüğü|
|KVKK<br>sorumlusu|Talep kapsamı|Saklama/imha ve anonimleştirme onayı<br>(Bölüm 13.4)|



Page 15 of 31 

Süper admin’in sistemi yönetmesi ile mesaj içeriğini görmesi ayrı yetkilerdir; içeriğe erişim yine hesaplanır ve loglanır. 

### 13.3 Zoho ve KVKK: veri nerede duruyor? 

v2.0 yalnızca kendi sunucumuzun konumunu ele alıyordu. Oysa konuşma özetleri Zoho'ya Not olarak yazıldığı için sağlık verisi Zoho'nun veri merkezinde de bulunur. **[AÇIK]** : 

- Kullanılan Zoho veri merkezi ve bölgesi. 

- Zoho'nun veri işleyen sıfatı ve sözleşme (DPA). 

- Yurt dışına aktarım değerlendirmesi. 

- **Tasarım önlemi:** Zoho'ya yalnızca gerekli asgari veri yazılır: özet metin yerine mesaj başına kısaltma ve platform linki yazımı seçeneği ( **"asgari Not" modu** ) yapılandırılabilir. Hangi modun kullanılacağı KVKK danışmanıyla karar verilir. 

### 13.4 “Silinemez kayıt” ve KVKK imha yükümlülüğü 

#### **[VERİLDİ]** İç düzenleme: 

- Uygulama kullanıcıları mesaj silemez veya değiştiremez. 

- Saklama süresi dolunca veya ilgili kişinin geçerli talebi/hukuki gereklilik olduğunda, KVKK sorumlusunun onayıyla _denetimli imha veya anonimleştirme_ yapılır; 

- `message_revisions` kaydı ( `legal_erase` ) ve audit log oluşur. 

- Yasal saklama (legal hold) işareti varsa imha ertelenir. 

- Saklama süreleri (mesaj, medya, audit log) hukuk danışmanıyla belirlenir. **[AÇIK]** 

### 13.5 Teknik güvenlik 

|Alan|Önlem|
|---|---|
|Kimlik|MFA zorunlu, oturum süresi, gerekirse IP kısıtı; SSO<br>Faz 5|
|Şifreleme|TLS; disk şifreleme;<br>`messages.content`ve medya<br>için alan düzeyinde şifreleme, anahtarlar KMS/HSM<br>veya sunucu dışı gizli yönetiminde, dönemsel<br>anahtar döndürme|
|Webhook|İmza doğrulama, tekrar saldırısına karşı<br>zaman/idempotency kontrolü, IP/hız sınırı|
|Uygulama|OWASP ASVS düzeyi kontrol; SQL injection/XSS<br>testleri; CSP ve widget için<br>`frame-ancestors`<br>kontrolü|



Page 16 of 31 

|Alan|Önlem|
|---|---|
|Gizli bilgiler|Gizli yöneticisi, repo taraması, minimum yetki|
|Loglar|Kişisel veri maskeleme; erişim logları ayrı,<br>değiştirilemez|
|Süreklilik|Şifreli yedek, RPO/RTO hedefi, geri yükleme testi,<br>olay müdahale planı|



**Threat model (özet, Faz 0'da genişletilecek):** kimliği taklit edilen widget çağrısı; yetki atlatma (IDOR) ile başka chat okuma; sahte webhook; iç tehdit (yönetici izinsiz okur); Zoho token sızıntısı; medya linkinin paylaşılması; QR oturum belleğinin çalınması. Her tehdit için karşı önlem ve test senaryosu yazılacaktır. 

### 13.6 Hasta bilgilendirme ve çalışan onayı 

Aydınlatma metni ve mesaj içeriğinin kaydedildiği bilgisi hastaya iletilir (ilk otomatik karşılama mesajında veya web bağlantısında). Çalışan kişisel hesapları için Bölüm 10.2 onayı. Hukuki metinler danışmanca yazılır. 

## 14. Atama kuralları 

|Kural|Davranış|MVP|
|---|---|---|
|Yeni chat|Kanalın<br>`default_team_id`kuyruğuna düşer|✔|
|Manuel atama/devir|Ekip lideri veya yetkili kişi|✔|
|QR hesabı|Hesap sahibine atanır; ayrılınca toplu devir<br>(<br>`reason=user_left`)|Faz 4|
|Mevcut hasta|Son aktif owner'a / ilgili ekibe|Faz 5|
|Çalışma saati dışı|Bekleyen kuyruk + bilgi mesajı (şablon uyumlu)|Faz 5|
|Kampanya kaynağı|İlgili ekibe yönlendirme|Faz 5|
|Yanıtsız chat|Süre sonunda ekip liderine escalasyon|Faz 5|



Page 17 of 31 

## 15. API sözleşmesi (özet; OpenAPI Faz 0 çıktısı) 

|Uç no|kta|Açıklama|
|---|---|---|
|`POST`|`/webhooks/whatsapp`|İmza doğrulama, ham kayıt, 200|
|`GET`|`/webhooks/whatsapp`|Meta doğrulama (verify token)|
|`GET`|`/chats`|Rol/ekip/durum/atanmamış/arama filtreli liste<br>(imleç tabanlı sayfalama)|
|`GET`|`/chats/{id}`|Sohbet, güncel owner, güncel hasta bağı|
|`GET`|`/chats/{id}/messages`|Sayfalı mesaj akışı (redakte içerik maskeli)|
|`POST`|`/chats/{id}/messages`|Gönderim;<br>`client_message_id`zorunlu<br>(idempotency), pencere/şablon kontrolü|
|`POST`|`/chats/{id}/assign`|Owner değişimi (tek transaction)|
|`POST`|`/chats/{id}/patient-link`|Eşleştirme/düzeltme|
|`POST`<br>`/gran`|`/chats/{id}/grants`,<br>`DELETE`<br>`ts/{id}`|Süreli erişim ve iptal|
|`GET`|`/templates`,<br>`POST /templates`|Şablon listesi ve durum|
|`POST`|`/widget/session`|Widget oturum belirteci (Bölüm 11.2)|
|`GET`|`/audit-logs`|Filtreli denetim|
|`POST`|`/zoho/sync/retry`|Başarısız işlerin yeniden denenmesi|
|`POST`|`/retention/requests`|KVKK imha/anonimleştirme talebi (onay akışı)|



**Ortak kurallar:** JSON hata gövdesi ( `code` , `message` , `request_id` ); 401/403/404 ayrımı (yetkisiz chat için 404); kullanıcı başı hız sınırı; her okuma/yazma audit log'a düşer. 

## 16. Operasyon ve gözlemlenebilirlik 

16.1 Hedefler (başarı ölçütleri; v2.0'da kaybolan sayılar geri geldi) 

|Ölçüt|Hedef|
|---|---|
|Cloud API mesajının sisteme ve Zoho'ya|≥ %99,5, mesaj kaybı sıfır (ham kayıt +|
|düşme oranı|yeniden deneme)|
|Webhook'a yanıt süresi|≤ 2 sn (hedef p95)|



Page 18 of 31 

|Ölçüt|Hedef|
|---|---|
|Mesajın Zoho'da görünürlüğü|Çoğunlukla < 1 dk (Zoho limitleri hariç)|
|Yetkisiz erişim|Sıfır; her erişim loglanır|
|İzinsiz silme/değiştirme|Sıfır|
|QR kopma tespiti|Dakikalar içinde uyarı|
|Pilot memnuniyeti|TimelinesAI ile eşdeğer veya daha iyi|



_Bu sayılar başlangıç hedefidir; pilot ölçümleriyle kesinleştirilecektir._ 

### 16.2 İzleme ve alarm 

Alarm eşikleri: kuyruk uzunluğu ve en eski iş yaşı, Zoho 429/5xx oranı, webhook imza hatası, yetim durum olayı sayısı, medya indirme hatası, QR disconnect, token yenileme hatası, disk/DB kullanımı. 

**Runbook'lar:** QR yeniden bağlama; Zoho token yenileme; kuyruk tıkanıklığı; medya indirme hatası; yanlış hasta eşleşmesi düzeltme; mesaj boşluğu geri doldurma (backfill); olay müdahale ve KVKK ihlal bildirimi akışı. 

## 17. Ekip yapısı ve çalışma düzeni 

|Birim|Kadro|Devreye giriş|
|---|---|---|
|Ürün ve yönetim|Ürün sahibi / proje yöneticisi|Faz 0|
|Mühendislik|Teknik lider, 2 backend, 1 frontend|Faz 0–4|
|Analiz|1 iş analisti (Zoho bilen, Zoho uzmanıyla ortak<br>olabilir)|Faz 0|
|Test (QA)|1 QA, ilk dönemde yarı zamanlı|Faz 1 sonu|
|Tasarım|1 UI/UX (kısmi)|Faz 3 sonu|
|Raporlama/veri|1 BI (yarı zamanlı)|Faz 4|
|Güvenlik/DevOps|0,5 + dış KVKK danışmanı|Faz 0, sürekli|
|Değişim ve eğitim|Ürün birimindeki bir sorumlu (ayrı pazarlama ekibi<br>gerekmez)|Pilot öncesi|



Page 19 of 31 

Yalın seçenek (4 kişi) için süre yaklaşık %30 uzar. Çalışma düzeni: 2 haftalık sprint, sprint sonu canlı demo, her fazda güvenlik/KVKK kontrol listesi, mimari kararları için yazılı karar kayıtları (ADR), kapsam değişikliğini yalnızca ürün sahibi onaylar. 

## 18. Yol haritası (tutarlı sürüm) 

|Faz|Hafta|Çıktı|
|---|---|---|
|Faz 0|0–1 (+1 hafta uzayabilir)|Karar kaydı kapanışı, build-vs-buy sonucu, ERD ve<br>migration, OpenAPI, Zoho/Meta doğrulamaları,<br>KVKK çerçevesi, repo ve ortamlar|
|Faz 1|1–4|Cloud API webhook, ham kayıt, kuyruk,<br>contact/chat/patient eşleştirme, Zoho Not ve alan<br>yazımı|
|Faz 2|5–8|Panel gelen kutusu, mesaj gönderme (pencere/<br>şablon), medya, Zoho widget (salt-okunur)|
|Faz 3|9–11|Hiyerarşi, tarihçeli sahiplik, erişim motoru, denetim<br>günlüğü, devir|
|Faz 4|12–14|QR oturum izleme, allowlist, uyarılar, pilot hazırlığı,<br>güvenlik sertleştirme|
|Pilot|15–20|3–5 kullanıcı, TimelinesAI ile paralel çalışma (4–6<br>hafta)|
|Faz 5|21+|Widget'tan gönderim, SLA, otomasyon, Zoho Desk,<br>raporlar, AI (hukuki onayla)|



v2.0'daki 2 haftalık pilot ile 4–6 haftalık pilot çelişkisi giderildi: **pilot 4–6 haftadır.** Güvenlik/KVKK ve izleme işleri tüm fazlarda paralel yürür. Süreler küçük ekip varsayımıyla tahmindir; Faz 0 sonunda revize edilir. 

**Kilometre taşları:** Hf 4 — gerçek numaradan mesaj kaynağıyla Zoho'da; Hf 8 — panelde gönderim ve widget görünümü; Hf 11 — sahiplik devri ve hiyerarşik görünürlük; Hf 14 — pilot başlangıcı; Hf 20 — geçiş kararı. 

Page 20 of 31 

## 19. Test planı, TCO, pilot ve riskler 

### 19.1 Test planı 

|Tür|Kapsam|
|---|---|
|Birim|Telefon normalizasyonu, eşleştirme, erişim hesabı,<br>sahiplik devri, idempotency, retry|
|Entegrasyon|Meta webhook (imza, sıra dışı durum olayı), Zoho<br>API (429, token yenileme, merge), medya, şablon,<br>24 saat penceresi|
|E2E|Gerçek numaradan mesaj → doğru hasta ve Zoho<br>kaydı → widget'ta görünüm → devir sonrası erişim|
|Güvenlik|IDOR, widget kimlik taklidi, sahte webhook, SQLi,<br>XSS, yetki atlatma, append-only ihlali denemesi|
|Dayanıklılık|Zoho kesintisi, Redis/DB yeniden başlatılması, QR<br>kopması, mesaj kıvılcımı (burst)|
|Yük|Yüksek mesaj hacmi, kuyruk birikmesi, Zoho limiti|
|Kabul|Bölüm 16.1 hedeflerinin ölçülmesi|



### 19.2 Maliyet (12 aylık TCO şablonu) 

Şu an rakam girilemez; ekip ve hacim kararları gerekir. **Faz 0'da doldurulacak kalemler:** 

|Kalem|Girdi|
|---|---|
|Personel|Rol bazlı aylık maliyet × süre|
|Sunucu / DB / Redis / depolama|Hosting konumuna ve medya hacmine göre|
|Meta mesaj ücretleri|Aylık konuşma/şablon sayısı × üretlendirme<br>modeli**[DOĞRULANACAK]**|
|BSP / Zoho / ek lisanslar|Seçime göre|
|KVKK ve güvenlik danışmanlığı,<br>penetrasyon testi|Teklif|
|Bakım|Canlı sonrası ekip: 1 backend, 0,5 frontend, 0,5<br>DevOps|



Page 21 of 31 

**Başa baş analizi:** Mevcut TimelinesAI maliyeti (kullanıcı sayısı × paket ücreti) ile karşılaştırılır. Örnek: 10 kullanıcı × 25–60 $/ay = aylık 250–600 $ (Capterra'daki liste fiyatlarına göre, **[DOĞRULANACAK]** ). Bu tutar tek başına geliştirme yatırımını gerekçelendirmez; aslında gerekçe kayıt bütünlüğü, erişim denetimi ve veri sahipliği gibi risk azaltma kalemleridir. 

### 19.3 İş modeli (ticari yol seçilirse) 

**[VARSAYIM]** Şu an uygulanmıyor. Ticari yol seçilirse: kanal veya aktif hasta bazlı paketleme, çok kiracılı yönetim, faturalama, Tech Provider statüsü, pazarlama/satış ekibi ve pilot sonrası ilk müşteri görüşmeleri eklenir. Bu genişleme MVP'den sonra, ayrı bir kararla ele alınır. 

### 19.4 Pilot planı 

- Profil: 3–5 kullanıcı, 1–2 ana Cloud API numarası, Zoho CRM kullanan merkez. 

- Süre: 4–6 hafta, TimelinesAI ile paralel; Zoho kayıtları günlük karşılaştırılır. 

- Veri göçü: mevcut Zoho hasta kayıtları ve telefon eşleştirmesi; geçmiş mesaj taşıma **[AÇIK]** (kapsam ve KVKK). 

- Başarı kriterleri: Bölüm 16.1 hedefleri + kullanıcı anketi. 

- Geri dönüş: pilot başarısızsa TimelinesAI'a dönüş; tam geçişte TimelinesAI 2–4 hafta daha açık tutulur. 

### 19.5 Risk analizi 

|Risk|Etki|Önlem|
|---|---|---|
|QR kopma / WhatsApp<br>kısıtlaması|Mesaj kaybı, hesap<br>engeli|Kritik akış Cloud API'de; QR<br>yalnızca izleme, düşük hacim,<br>uyarı|
|KVKK uyumsuzluğu (Zoho veri<br>konumu dahil)|Hukuki ve itibar riski|Danışman, asgari Not modu, DPA,<br>aydınlatma|
|Widget kimlik taklidi|Yetkisiz erişim|Sunucu tarafı doğrulama, kısa<br>ömürlü belirteç, pentest|
|Yanlış hasta eşleşmesi|Hatalı kayıt, gizlilik<br>ihlali|Tarihçeli bağ, manuel doğrulama,<br>eşleşmemiş kuyruk|
|Zoho API limitleri|Gecikme|Kuyruk, birleştirilmiş Not, hız<br>sınırlayıcı|



Page 22 of 31 

|Risk|Etki|Önlem|
|---|---|---|
|Meta politika/kimlik modeli|Şema ve süreç|Kimlik alanları nullable, düzenli|
|değişikliği|uyumsuzluğu|kontrol|
|Medya maliyeti|Bütçe artışı|Saklama süresi, sıkıştırma, yaşam<br>döngüsü|
|Kapsam kayması|Gecikme|Faz kapıları, ürün sahibi onayı|
|Bilgi kaybı (anahtar/yedek)|Geri döndürülemez<br>kayıp|Anahtar yedekleme prosedürü,<br>geri yükleme testi|



## 20. Faz 0 doğrulama ve karar listesi 

### 20.1 Kodlamadan önce kapanacak açık kararlar 

|#|Karar|Sahibi|
|---|---|---|
|1|Zoho hasta modülü (Contacts / Leads / özel) ve alan<br>eşlemesi|Ürün sahibi + Zoho uzmanı|
|2|Build-vs-buy ön araştırma sonucu (Zoho yerleşik,<br>Chatwoot)|Teknik lider|
|3|Şirket içi araç mi, ticari ürün mü (K6 varsayımının<br>onayı)|Yönetim|
|4|Hosting konumu ve Zoho veri merkezi|KVKK danışmanı + BT|
|5|Saklama süreleri ve imha/anonimleştirme süreci|KVKK danışmanı|
|6|Eski owner erişimi (K2) ve atama (K3)<br>varsayımlarının onayı|Ürün sahibi|
|7|Geçmiş mesaj göçü yapılacak mı|Ürün sahibi + KVKK|
|8|Direkt Cloud API / BSP seçimi; mevcut numaraların<br>WhatsApp Business uygulamasından geçiş planı|Teknik lider|
|9|Ekip: tam / yalın|Yönetim|



### 20.2 Resmî kaynaklarla doğrulanacak teknik konular 

Zoho CRM Widget SDK: kimlik/oturum bilgisi, iframe ve çerez davranışı, OAuth kapsamları, API limitleri, Not boyut sınırları, merge olayları. 

Page 23 of 31 

Meta WhatsApp Cloud API: webhook sırası ve yeniden deneme davranışı, medya bağlantı ömrü, şablon onay süreleri, ücretlendirme, kullanıcı kimliği değişiklikleri, uygulama–API eş zamanlı kullanım (coexistence), işletme doğrulaması. 

Rakipler: güncel özellik, rol/denetim yetenekleri ve fiyatlar (Bölüm 5). 

## 21. Teknoloji kararları (ADR-001) 

Bu bölüm, önerilen stack'in v2.1 ile uyumlu hale getirilmiş halidir. Etiketler Bölüm 6 ile aynıdır. **[DOĞRULANACAK]** sürüm, lisans ve SDK davranışları kod yazılmadan önce resmî dokümandan teyit edilir. 

### 21.1 Seçilen stack 

|Katman|Karar|Not|
|---|---|---|
|Dil|**[VERİLDİ]**TypeScript (tüm<br>katmanlar)|Küçük ekipte ortak tip ve sözleşme|
|Panel|**[VERİLDİ]**Next.js + React +<br>Tailwind|Rol bazlı ekranlar|
|Zoho widget|**[VERİLDİ]**Statik React<br>uygulaması (Vite), ayrı paket|İframe içinde SSR gereksiz; kendi<br>backend'i yok, yalnızca ana API'yi çağırır.<br>Kimlik doğrulama Bölüm 11.2'ye göre|
|API|**[VERİLDİ]**NestJS<br>(TypeScript)|Modüler: auth, access, chats, zoho,<br>whatsapp|
|Webhook alıcı|**[VERİLDİ]**API'den ayrı,<br>küçük servis|Yalnızca imza doğrulama + ham kayıt +<br>200; ayakta kalması kritik, panel<br>yükünden etkilenmez|
|Worker|**[VERİLDİ]**BullMQ worker'ları|Eşleştirme, Zoho yazımı, medya|
|Veritabanı|**[VERİLDİ]**Yönetilen<br>PostgreSQL, Türkiye/AB<br>bölgesi|Supabase (Auth/Realtime/Storage<br>bağımlılığı)**kullanılmaz**; geçiş maliyeti ve<br>konum/yetki kontrolü nedeniyle. Nihai<br>bölge K9 ile kapanır|
|Şema/migration|**[VERİLDİ]**Kaynak: elle<br>yazılmış SQL migration<br>dosyaları; sorgu katmanı<br>Drizzle veya Kysely|Kısmi benzersiz dizinler, CHECK kısıtları,<br>rol bazlı UPDATE/DELETE yasağı ORM'e<br>bırakılmaz. Prisma tercih edilmez|
|Kuyruk|**[VERİLDİ]**Redis + BullMQ,<br>outbox desenli (21.2)|Redis sürümü**[DOĞRULANACAK]**|



Page 24 of 31 

|Katman|Karar|Not|
|---|---|---|
|Medya|**[VERİLDİ]**S3 uyumlu<br>depolama (konuma göre<br>MinIO veya TR/AB bulut)|Şifreli, saklama kuralı<br>`media_objects.retention_until`|
|Kimlik|**[VERİLDİ]**Keycloak (kendi<br>kontrolümüzde) veya<br>eşdeğeri; yetki kendi<br>RBAC/erişim servisimizde|Clerk gibi kimlikleri üçüncü taraf SaaS'ta<br>tutan çözümler kullanılmaz (KVKK)|
|Gerçek zamanlı|**[VERİLDİ]**WebSocket<br>(Socket.IO veya eşdeğeri)|Her bağlantıda ve abonelikte erişim<br>hesabı yeniden çalışır|
|QR|**[VERİLDİ]**WAHA veya<br>Evolution, ayrı izole servis;<br>Faz 4|Lisans ve ticari kullanım koşulları<br>**[DOĞRULANACAK]**|
|Dağıtım|**[VERİLDİ]**Docker + CI/CD;<br>Docker Compose veya<br>yönetilen container servisi|Kubernetes MVP'de gerekmez; hacim<br>artarsa yeniden değerlendirilir|
|İzleme|**[VERİLDİ]**Prometheus +<br>Grafana + Loki; hata takibi<br>kendi barındırma veya PII<br>maskeli|Hata ve log mesajlarına hasta verisi<br>sızmamalı|



### 21.2 Kuyruk tasarımı: Redis kaynak değildir 

- **Outbox deseni:** Gerçek kaynak PostgreSQL'dir ( `webhook_events` , `zoho_sync_jobs` ). İşler transaction içinde bu tablolara yazılır; BullMQ'ya aktaran bir yayıncı (publisher) kaydı kuyruğa alır. Redis kaybolsa bile işler tablodan yeniden üretilir. 

- **Sıra:** Aynı chat'in olayları sırayla işlenir (chat_id bazlı grup/kilit). Durum olayı mesajdan önce gelirse Bölüm 8.2'deki `pending_orphan` mantığı uygulanır. 

- **Idempotency:** `wa_message_id` ve `client_message_id` ; iş düzeyinde de tekrar güvenli (aynı iş iki kez çalışsa aynı sonuç). 

- **Hata:** Üstel bekleme, deneme sınırı, dead-letter kuyruğu ve alarm. 

Page 25 of 31 

### 21.3 Mimari şema 

```
Meta Cloud API --> Webhook alıcı --> PostgreSQL (ham kayıt, outbox)
                                          |
                                   Yayıncı --> Redis/BullMQ --> Worker
                                                              |-> Zoho CRM
API
                                                              |-> Medya
deposu
                                                              |-> Bildirim /
WebSocket
Next.js Panel  <--> API (NestJS) <--> PostgreSQL
Zoho Widget    <--> API (NestJS)      (yetki: erişim servisi)
WAHA/Evolution <--> QR servisi --> API
```

### 21.4 Kod deposu yapısı (monorepo) 

```
/apps
  /web        Next.js panel
  /widget     Vite + React, Zoho widget
  /api        NestJS API
  /webhook    Webhook alıcı (küçük servis)
  /worker     BullMQ worker + outbox yayıncısı
  /qr-service WAHA/Evolution entegrasyonu (Faz 4)
/packages
  /database   SQL migration + sorgu katmanı
  /shared     ortak tipler, doğrulama
  /zoho       Zoho istemcisi
  /whatsapp   Meta Cloud API istemcisi
  /access     erişim (RBAC + hiyerarşi) hesaplama
  /queue      iş tanımları
```

### 21.5 Çok kiracılık notu 

K6'ya göre ilk sürüm şirket içi araçtır. Şemada `organization_id` bulunur, ancak kiracı yönetimi, faturalama ve kiracı bazlı şifreleme anahtarı MVP dışıdır. Kimlik ve erişim kodu bu sınırı koruyacak şekilde yazılır. 

### 21.6 Zoho widget ve ilk 30 gün 

Widget, Bölüm 18'e göre **Faz 2'de** (hafta 5–8) salt-okunur olarak geliştirilir; Faz 1 sonunda Zoho'ya Not ve alan yazımı çalışır. Önerilen ilk dört hafta (Faz 0 kararları kapandıktan sonra): 

1. **Hf 1:** Monorepo, SQL migration (Bölüm 9), kimlik ve temel RBAC, CI. 

Page 26 of 31 

2. **Hf 2:** Webhook alıcı, imza doğrulama, ham kayıt, outbox ve worker iskeleti. 

3. **Hf 3:** contact/chat/eşleştirme, telefon normalizasyonu, Zoho kişi arama. 

4. **Hf 4:** Zoho Not ve alan yazımı, eşleşmemiş kuyruk, gerçek numarayla uçtan uca test (kilometre taşı Hf 4). 

### 21.7 Kod öncesi doğrulanacaklar 

- Redis/BullMQ sürüm gereksinimleri ve BullMQ'nun chat bazlı sıra/gruplama özelliği (lisans ve sürüm). 

- WAHA ve Evolution API lisans ve ticari kullanım koşulları. 

- Zoho Widget SDK: kimlik ve oturum bilgisi, iframe ve çerez davranışı. 

- Keycloak veya seçilen kimlik sağlayıcının hosting konumu ve yönetim yükü. 

- Seçilen bulut/hosting sağlayıcısının TR/AB bölgesi ve yedekleme özellikleri. 

## 22. Ana yol haritası (takip planı) 

Proje, Faz 0'dan pilot sonu geçiş kararına kadar yaklaşık 20 haftadır; her faz bir **kapı** (çıkış kriteri) ile kapanır ve kapı geçilmeden sonraki fazda kod yazılmaz. Haftalar, Faz 0'ın başladığı güne göreceli sayılır (H0); **başlangıç tarihi [AÇIK]** , belirlenince haftalar takvime çevrilir. Süreler küçük ekip varsayımıyla tahmindir ve Faz 0 sonunda revize edilir. 

### 22.1 Faz özeti ve kapılar 

|Faz|Hafta|Ana çıktı|Kapı (geçmek için)|Durum|
|---|---|---|---|---|
|Faz 0|H0–1 (+1<br>hafta<br>pay)|Karar kaydı kapanışı,<br>ERD/migration, OpenAPI,<br>doğrulamalar, ortamlar|9 açık karar (Bölüm 20.1)<br>kapandı; build-vs-buy<br>sonucu yazıldı;<br>Zoho/Meta doğrulamaları<br>tamam; şema ve API<br>onaylandı|Başlamadı|
|Faz 1|H1–4|Cloud API → Zoho hattı|Gerçek numaradan gelen<br>mesaj kaynak bilgisiyle<br>Zoho'da; ham kayıt<br>kayıpsız; webhook yanıtı<br>p95 ≤ 2 sn; idempotency<br>testi geçti|Başlamadı|



Page 27 of 31 

|Faz|Hafta|Ana çıktı|Kapı (geçmek için)|Durum|
|---|---|---|---|---|
|Faz 2|H5–8|Panel, gönderim, medya,<br>Zoho widget (salt-<br>okunur)|Panelden şablon/pencere<br>kontrollü gönderim<br>çalışıyor; widget Zoho<br>içinde açılıyor; widget<br>kimlik doğrulama testleri<br>temiz|Başlamadı|
|Faz 3|H9–11|Hiyerarşi, sahiplik, erişim<br>motoru, denetim|Devir senaryoları geçti;<br>erişim matrisi ve IDOR<br>testleri temiz; append-<br>only ve audit zinciri<br>doğrulanır|Başlamadı|
|Faz 4|H12–14|QR izleme, sertleştirme,<br>pilot hazırlığı|QR kopma tespiti<br>dakikalar içinde; pentest<br>bulguları kapandı; yedek<br>geri yükleme testi geçti;<br>KVKK kontrol listesi<br>onaylı|Başlamadı|
|Pilot|H15–20|3–5 kullanıcı, TimelinesAI<br>ile paralel|Aktarım ≥ %99,5, mesaj<br>kaybı 0, yetkisiz erişim 0,<br>kullanıcı memnuniyeti<br>eşdeğer veya daha iyi|Başlamadı|
|Geçiş<br>kararı|H20|Tam geçiş / uzatma / geri<br>dönüş kararı|Yönetim kararı;<br>TimelinesAI 2–4 hafta<br>daha açık|Başlamadı|
|Faz 5|H21+|Widget'tan gönderim,<br>SLA, otomasyon, Zoho<br>Desk, raporlar, AI|Her özellik için ayrı karar<br>ve hukuki/güvenlik onayı|Başlamadı|



### 22.2 Faz 0 (H0–1): kararlar ve temel 

Ürün sahibi ve karar toplantısı tarihi belirlendi (Ürün) 

- Zoho hasta modülü ve alan eşlemesi kararı (K4) (Ürün + Zoho) 

- Şirket içi / ticari kararı (K6) ve ekip kadırosu (K11) onaylandı (Yönetim) 

- Build-vs-buy ön araştırması: Zoho yerleşik WhatsApp ve Chatwoot (2 gün) (Teknik lider) 

- Zoho Widget SDK, OAuth kapsamları, API limitleri resmî dokümandan doğrulandı (Zoho + Teknik) 

Page 28 of 31 

- Meta doğrulamaları: numara geçişi/coexistence, kimlik modeli, medya bağlantı ömrü, ücretlendirme (Teknik) 

- Hosting konumu ve Zoho veri merkezi kararı (K9); KVKK danışmanıyla ilk görüşme (Güvenlik/KVKK) 

- Saklama süreleri ve imha/anonimleştirme süreci taslakı (KVKK) 

- ERD ve SQL migration'ları (Bölüm 9) gözden geçirildi (Teknik) 

- OpenAPI v1 ve threat model ilk sürümü (Teknik + Güvenlik) 

- Repo, CI/CD, dev/staging ortamları, Meta test numarası, Zoho sandbox hazır (DevOps) 

### 22.3 Faz 1 (H1–4): Cloud API → Zoho 

- Monorepo, kimlik ve temel RBAC, CI (H1) 

- Webhook alıcı: imza doğrulama, ham kayıt, 200 (H2) 

- Outbox, BullMQ yayıncısı, worker iskeleti, chat bazında sıra (H2) 

- Telefon normalizasyonu, contact/chat oluşturma (H3) 

- Zoho kişi arama, hasta eşleştirme, eşleşmemiş kuyruk (H3) 

- Zoho Not (30 dk özet) ve özel alan yazımı: chat_id, kanal, kaynak (H4) 

- Durum olayları ve yetim olay yeniden eşleştirme (H4) 

- QA: uçtan uca test, Zoho kesintisi ve retry senaryoları (H4) 

- **Kapı G1 gözden geçirmesi** 

### 22.4 Faz 2 (H5–8): panel, gönderim, widget 

- Gelen kutusu, sohbet görünümü, WebSocket (H5–6) 

- Panelden mesaj gönderme: client_message_id, 24 saat penceresi, şablon (H6–7) 

- Medya indirme, şifreli depolama, imzalı link (H6–7) 

- Şablon listesi ve durum izleme (H7) 

- Widget iskeleti (Vite), oturum belirteci ve sunucu tarafı kimlik doğrulama (H6–7) Widget: sohbet listesi, hasta eşleştirme/düzeltme, derin link (H7–8) 

- UI/UX tasarımı (panel + widget) (H4–7, tasarımcı katılır) 

- **Kapı G2 gözden geçirmesi** 

### 22.5 Faz 3 (H9–11): hiyerarşi ve erişim 

- Organizasyon, birim, ekip, rol tabloları ve yönetim ekranları (H9) 

- Tarihçeli sahiplik, devir (tek transaction, kilit) (H9–10) 

- Erişim servisi: owner, ekip, hiyerarşi, grant, denetçi (H9–10) 

- Grant ve handover erişimi, süre dolumu (H10) 

Page 29 of 31 

Audit log zincirleme hash, append-only veritabanı yetkileri (H10) 

- Çalışan ayrılışında toplu devir (H11) 

Yetki testleri: IDOR, rol matrisi, widget yetki (H11) 

- **Kapı G3 gözden geçirmesi** 

### 22.6 Faz 4 (H12–14): QR ve sertleştirme 

- QR servisi, allowlist, onay kaydı (H12) 

- Oturum sağlığı, kopma tespiti, uyarı ve boşluk işaretleme (H12–13) İzleme ve alarmlar, runbook'lar (H12–13) 

- Penetrasyon testi ve bulguların kapatılması (H13–14) 

- Yedekleme ve geri yükleme testi (H13) 

KVKK kontrol listesi, aydınlatma metni, çalışan onayı (H13–14) 

- Pilot kullanıcı eğitimi ve geçiş/geri dönüş planı (H14) 

- **Kapı G4 gözden geçirmesi** 

### 22.7 Pilot (H15–20) 

Pilot numaraları ve kullanıcıları bağlandı; TimelinesAI paralel (H15) Günlük Zoho kayıt karşılaştırması, haftalık ölçüm raporu (H15–20) 

Hata düzeltme ve kullanıcı geri bildirimi turları (H16–19) 

- Memnuniyet anketi (H19) 

Kapı G5 raporu ve geçiş kararı toplantısı (H20) 

### 22.8 Takip düzeni 

- **Haftalık:** 30 dk durum toplantısı; bu bölümdeki kutular ve Durum sütunu güncellenir. **2 haftalık sprint:** sprint sonunda canlı demo ve geri bakış. 

- **Faz kapısı:** Ürün sahibi, teknik lider ve güvenlik/KVKK sorumlusu kriterleri birlikte gözden geçirir. Kriter karşılanmazsa faz uzar, bir sonraki fazda kod başlamaz (hazırlık, tasarım ve araştırma paralel sürebilir). 

- **Kapsam değişikliği:** yalnızca ürün sahibi onaylar; her değişiklik karar kaydına (Bölüm 6) ve ADR'ye yazılır. 

- **Kritik yol:** Faz 0 kararları → şema → webhook ve kuyruk → eşleştirme ve Zoho yazımı → widget kimlik doğrulama → erişim motoru → pilot. Zoho modül kararı veya KVKK konum kararı gecikirse tüm zincir kayar. 

- **Gecikme tetiklerini** (kapının bir hafta kayması, kritik riskin gerçekleşmesi) ürün sahibi aynı hafta yönetime bildirir. 

Page 30 of 31 

## 23. Sonuç 

Ürünün değeri, doğru sohbet–hasta–sahiplik modeli ile değiştirilemez, denetlenebilir kayıttadır. v2.1 ile çelişkiler giderildi, hiyerarşi ve güvenlik modeli tamamlandı, kararlar işaretlendi. **Kodlamaya geçiş için kalan tek eşik, Bölüm 20.1'deki 9 kararın kapatılması ve 20.2'deki dogrulamalardır;** bunların çoğu Faz 0'da bir hafta içinde kapatılabilir. Ardından sırasıyla ERD/migration, OpenAPI ve Faz 1 iskeleti üretilir. 

Page 31 of 31 

