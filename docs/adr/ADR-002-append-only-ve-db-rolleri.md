# ADR-002: Append-only tablolar ve veritabanı rolleri
Durum: Taslak (Faz 0, G0 öncesi; insan gözden geçirmesi gerekli)

## Karar
1. **Rol ayrımı.** İki rol vardır:
   - Sahip / migration rolü: tabloların sahibidir ve migration'ları uygular. Uygulama bu rolle bağlanmaz.
   - `izgi_app`: uygulamanın bağlandığı rol. `NOLOGIN` grup rolü olarak oluşturulur; bağlanan kullanıcı ortam bazında bu role üye yapılır.
2. **Bootstrap.** `izgi_app` rolü migration'ın içinde oluşturulmaz, ayrı bir bootstrap adımıyla oluşturulur. Roller cluster düzeyinde nesnelerdir. `0001_core.sql` yalnızca rolün var olup olmadığını denetler, yoksa durur.
   ```sql
   CREATE ROLE izgi_app NOLOGIN;
   ```
3. **Append-only tablolar.** `messages`, `message_revisions` ve `audit_logs` için `izgi_app`'e yalnızca `SELECT` ve `INSERT` verilir. `UPDATE`, `DELETE` ve `TRUNCATE` açıkça `REVOKE` edilir.
4. **En az yetki.** 0001'de hiçbir tabloda `izgi_app`'e `DELETE` verilmez. Tarihçeli kayıtlar silinmez, `valid_to` alanıyla kapatılır. `roles` tablosu salt okunurdur.
5. **Engelin yeri.** Engel yalnızca GRANT/REVOKE iledir. 0001'de sahibi de engelleyen bir tetikleyici yoktur.
6. **Organizasyon bütünlüğü.**
   - Kiracı kökü tablolar `UNIQUE (organization_id, id)` taşır: `org_units`, `users`, `teams`, `channels`, `contacts`, `patients`, `chats`, `media_objects`, `messages`.
   - Bu tablolara başvuran her FK, `(organization_id, x_id)` biçiminde bileşik FK'dir.
   - Bunun için şu tablolara `organization_id` sütunu eklendi (rapora ek): `team_members`, `role_assignments`, `patient_contacts`, `chat_patient_links`, `chat_owners`, `chat_grants`, `messages`, `message_revisions`, `media_objects`, `message_templates`, `webhook_events`, `zoho_sync_jobs`, `qr_allowlist`.
   - `patients` tekilliği organizasyon kapsamlıdır: `(organization_id, zoho_module, zoho_id)`.
   - `messages` ayrıca `UNIQUE (chat_id, id)` taşır. `zoho_sync_jobs (chat_id, message_id)` bileşik FK'si, bir işin mesajının aynı sohbete ait olmasını zorlar.
   - `webhook_events.organization_id` NULL olabilir, çünkü kanalı çözülemeyen ham olay da kaydedilmelidir (imza doğrula → ham kaydet → 200). `channel_id` doluysa `organization_id` de zorunludur. Bunu bir CHECK zorlar; yoksa bileşik FK (MATCH SIMPLE) denetimi atlanırdı.
7. **Rol kapsamı.** Rapordaki polimorfik `role_assignments.scope_id` yerine ayrı, NULL olabilen `unit_id` ve `team_id` bileşik FK'leri kullanılır. Hangisinin dolu olacağını `scope_type`'a bağlı bir CHECK zorlar.

## Neden
- Rapor v2.1 Bölüm 8.3 ve AGENTS.md kural 2 gereği.
- Tablo sahibi yetki kısıtlarından etkilenmez. Bu yüzden uygulamanın sahip rolüyle bağlanmaması, kısıtın gerçekten işlemesinin ön koşuludur.
- Organizasyonlar arası karışma (örneğin A'nın sohbetinin B'nin hastasına bağlanması) KVKK açısından veri ihlali sayılır. Bu yüzden yalnızca uygulama katmanına bırakılmaz; veritabanında da reddedilir.
- Polimorfik `scope_id` için FK kurulamaz. Ayrı sütunlarla kapsam hedefinin hem var olduğu hem de aynı organizasyonda olduğu doğrulanır.
- Sahibi de engelleyen bir tetikleyici, K7'deki denetimli imhayı (`legal_erase`) şema düzeyinde imkânsız kılar. Bu karar imha yöntemi belirlenmeden verilmemeli.

## Alternatifler
- **Rolü migration içinde `DO` bloğuyla oluşturmak.** Reddedildi: migration'ı cluster yetkisine bağlar ve ortamlar arasında rol adı ya da parola yönetimini karıştırır.
- **`BEFORE UPDATE OR DELETE` tetikleyicisi.** Ertelendi; madde 5'teki gerekçeyle imha yöntemine bağlı.
- **Satır düzeyi güvenlik (RLS).** Erişim hesabı `packages/access` içinde yapılıyor (AGENTS.md kural 4). RLS ayrı bir karar olarak değerlendirilebilir.

## Riskler ve açık konular
- **[AÇIK] Yasal imha yöntemi (K7).** Seçenekler:
  - (a) Alan düzeyinde şifreleme ve anahtar imhası (crypto-shredding).
  - (b) Ayrı bir ayrıcalıklı imha rolü ve denetimli prosedür.
  Hukuk teyidi gerekli.
- **[AÇIK] `messages` üzerindeki teslim alanları.** Rapor `delivery_status`, `error_*` ve `retry_count` alanlarını `messages`'a koyuyor, ama tablo değişmez. 0001'de bu alanlar yalnızca ilk değeri tutuyor. Seçenekler:
  - (a) Güncel durum `message_delivery_events`'ten türetilir; görünüm ya da önbellek kullanılabilir.
  - (b) Bu alanlar ayrı bir değişebilir tabloya taşınır.
  - (c) Yalnızca bu kolonlara kolon düzeyinde `UPDATE` yetkisi verilir.
  Karar verilene kadar bu alanlara yazan kod yazılmaz.
- **[AÇIK] `audit_logs` hash zinciri.** `row_hash` ve `prev_hash` değerlerini kim hesaplayacak?
  - Veritabanı tetikleyicisi: sıralama garantisi verir, ama eşzamanlı yazımda kilitleme gerekir.
  - Uygulama: daha basit, ama zincire uymayan yazım veritabanında engellenmez.
  Günlük özetin WORM depoya yazımı da bu kararla birlikte ele alınır.
- **[AÇIK] Değer listesi raporda olmayan durum alanları** (bkz. `0001_core.sql` başlığı). Bu alanlar CHECK'siz bırakıldı. Değerler belirlenince yeni migration ile kısıt eklenir.
- **[DOĞRULANACAK] PostgreSQL sürümü.** `gen_random_uuid()` için en az 13 gerekir. ADR-001 sürüm belirtmiyor.
- **Risk: kalan organizasyon boşlukları.** Şu başvurular hâlâ tek sütunlu FK'dir:
  - `messages.template_id` → `message_templates`: mesaj başka organizasyonun şablonuna işaret edebilir. Kapatmak için `message_templates`'e `UNIQUE (organization_id, id)` ve bileşik FK eklenmeli.
  - `message_delivery_events`: `message_id` ve `raw_event_id` arasında organizasyon tutarlılığı zorlanmıyor; tabloda `organization_id` sütunu yok. Eşleşmemiş olaylarda (`message_id` NULL) organizasyon henüz bilinmeyebilir.
  - `audit_logs`: bilinçli olarak gevşek. `chat_id` ve `patient_id` FK'siz, `user_id` tek sütunlu.

  Karar G0 gözden geçirmesinde verilmeli.
- **Risk: tek organizasyon varsayımı (K6).** K6 şirket içi tek organizasyon diyor. Bileşik FK'ler o durumda da zararsızdır ve ileride çok kiracılığa geçişi korur. Bedeli, her bağ tablosunda fazladan bir sütun ve uygulamanın `organization_id` değerini taşıma zorunluluğu.
- **Risk:** Bağlantı yanlışlıkla sahip rolüyle kurulursa append-only kuralı fiilen devre dışı kalır. Önlem: dağıtım kontrolü ve ortam yapılandırmasında ayrı kimlik bilgileri.
