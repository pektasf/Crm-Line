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
   - Kiracı kökü tablolar `UNIQUE (organization_id, id)` taşır: `org_units`, `users`, `teams`, `channels`, `contacts`, `patients`, `chats`.
   - Bu tablolara başvuran her FK, `(organization_id, x_id)` biçiminde bileşik FK'dir.
   - Birden fazla kiracı varlığını birleştiren bağ tablolarına `organization_id` sütunu eklenir. Rapora ek olan tablolar: `team_members`, `role_assignments`, `patient_contacts`, `chat_patient_links`, `chat_owners`, `chat_grants`, `messages`, `qr_allowlist`.
   - `patients` tekilliği organizasyon kapsamlıdır: `(organization_id, zoho_module, zoho_id)`.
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
- **Risk: kalan organizasyon boşlukları.** Şu tablolar organizasyon kapsamını yalnızca tek üst kayıt üzerinden alır; bileşik FK ile korunmazlar:
  - `message_revisions`: `performed_by` ve `approved_by` başka organizasyondan olabilir.
  - `message_templates`, `webhook_events`, `zoho_sync_jobs`: `zoho_sync_jobs` içinde `message_id` ile `chat_id` uyuşmayabilir.
  - `message_delivery_events` ve `media_objects`: `media_objects` organizasyonsuzdur.
  - `audit_logs`: bilinçli olarak gevşek bırakıldı.

  Ele alınması için `messages` de `UNIQUE (organization_id, id)` alan bir kök tabloya dönüştürülebilir. Karar G0 gözden geçirmesinde verilmeli.
- **Risk: tek organizasyon varsayımı (K6).** K6 şirket içi tek organizasyon diyor. Bileşik FK'ler o durumda da zararsızdır ve ileride çok kiracılığa geçişi korur. Bedeli, her bağ tablosunda fazladan bir sütun ve uygulamanın `organization_id` değerini taşıma zorunluluğu.
- **Risk:** Bağlantı yanlışlıkla sahip rolüyle kurulursa append-only kuralı fiilen devre dışı kalır. Önlem: dağıtım kontrolü ve ortam yapılandırmasında ayrı kimlik bilgileri.
