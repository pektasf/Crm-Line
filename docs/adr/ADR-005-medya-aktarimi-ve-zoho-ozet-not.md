# ADR-005: Medya aktarımı (S3) ve Zoho 30 dk özet not (apps/worker)
Durum: Önerildi (insan gözden geçirmesi bekler; kritik alan: Zoho, WhatsApp, şema kullanımı)

## Karar
### Medya
- Medya mesajında `messages[][type].id` (media_id) ayrıştırılır (`image`, `audio`, `video`, `document`, `sticker`). Açıklama (caption) alınmaz.
- **Olay transaction'ından önce** (`prepareEventMedia`) yalnızca yeni ve kanalı çözülen mesajların medyası aktarılır: `GET /{media-id}` ile taze URL çekilir ve hemen indirilir (URL 5 dk geçerli, saklanmaz; docs/dogrulama §1). İndirme süresi dolmuş URL hatası verirse bir kez yeni URL çekilir.
- Dosya S3/MinIO'ya deterministik anahtarla yüklenir: `meta-media/sha256(phone_number_id:media_id)`. Yeniden denemede aynı nesnenin üzerine yazılır.
- Transaction içinde `media_objects` satırı `(organization_id, storage_key)` ile aranır, yoksa eklenir. `messages.media_object_id` **INSERT anında** yazılır; `messages` güncellenmez (append-only, ADR-002). `source_ref` içine `media_id` eklenir.
- Kalıcı medya hatası (ör. 4xx, boyut sınırı): mesaj medyasız kaydedilir, `source_ref.media_unavailable = true` (ürün sahibi onayı, 2026-12-03). Geçici hatalar (ağ, 429, 5xx, S3) yükselir ve BullMQ yeniden dener.
- Hazırlıktan sonra mesaj yeni çıkıp medyası hazır değilse (yarış), `MediaNotPreparedError` ile transaction geri alınır ve iş yeniden denenir.
- `media_objects.encrypted` = S3 sunucu tarafı şifreleme (`S3_SSE`) ayarı. `retention_until` NULL (saklama süreleri [AÇIK]).

### Zoho 30 dk özet not (K5)
- Yeni mesaj eklenen her sohbet için, olay transaction'ında son 30 dk içinde açılmış `upsert_note` işi yoksa yeni iş açılır: `status='pending'`, `next_attempt_at = now() + 30 dk`. Pencere `[created_at, created_at + 30 dk)` aralığıdır ve `messages.created_at` üzerinden seçilir.
- `zoho_sync_jobs.status` değerleri: `pending`, `running`, `done`, `dead` (ürün sahibi onayı, 2026-12-03). Şemada CHECK yoktur; eklemek yeni migration gerektirir.
- İşleyici (`runNoteJobs`, periyodik): vadesi gelen `pending` ve lease'i (`ZOHO_LEASE_SECONDS`) dolmuş `running` işleri `FOR UPDATE SKIP LOCKED` ile `running` yapar. Zoho çağrısı kilit/transaction dışında yapılır.
- Hedef kayıt: sohbetin güncel `chat_patient_links` bağlantısı → `patients.zoho_module` / `zoho_id`. Yalnızca `Leads` ve `Contacts` desteklenir (K4); başka modül `dead` olur. Bağlantı yoksa deneme sayılmadan `ZOHO_NO_TARGET_RETRY_MS` sonra yeniden bakılır.
- Not içeriği **yalnızca metadata** taşır: pencere (Europe/Istanbul), gelen/giden sayısı ve tür dağılımı, medya sayısı, ilk/son mesaj saati, platform `chat_id`. Mesaj metni Zoho'ya gitmez (ürün sahibi onayı, 2026-12-03; ADR-004).
- Hata: `attempts + 1`, `next_attempt_at = now + min(maxMs, baseMs · 2^(attempts-1))`. 429'da `Retry-After` daha uzunsa o kullanılır ve turdaki kalan işler denenmeden aynı zamana ertelenir. Kalıcı Zoho hatası veya `ZOHO_MAX_ATTEMPTS` → `dead`. `last_error` yalnızca kod taşır (ör. `http_503`, `rate_limited`, `zoho_INVALID_DATA`); hata mesajı yazılmaz.

## Neden
- `messages` append-only olduğundan medya ilişkisi sonradan kurulamaz; medya mesaj INSERT'inden önce hazır olmalıdır. Ağ işi kilitli transaction içinde yapılmaz.
- Outbox ilkesi: Zoho işi PostgreSQL'de kaynaktır; Redis'e bağlı değildir. `SKIP LOCKED` ve lease birden çok worker'ı güvenli kılar.
- Mesaj içeriği şifreleme kararı olmadan Zoho'ya taşınırsa KVKK riski geri alınamaz.

## Alternatifler
- Medya için ayrı BullMQ kuyruğu ve sonradan bağlama: `messages` UPDATE gerektirir (reddedildi) ya da yeni bağ tablosu/migration gerektirir.
- Medyayı transaction içinde indirmek: olay ve sohbet satırı kilidi ağ süresince tutulur.
- `pending/done/failed` (running'siz): Zoho çağrısı süresince satır kilidi gerekir.

## Riskler / açık işler
- **[DOĞRULANACAK]** Meta: `GET /{media-id}` yanıt alanları (`url`, `mime_type`), indirmenin Bearer token istemesi, durum kodu anlamları, medya türü listesi. Graph API tabanı/sürümü yapılandırmadan gelir, varsayılan yok.
- **[DOĞRULANACAK]** Zoho: Notes uç noktası (`POST /{Module}/{id}/Notes`), gövde/yanıt biçimi, `Zoho-oauthtoken` başlığı, 429/Retry-After davranışı, EU/TR API tabanı (K9). Tümü `zoho-client.ts` içinde toplandı.
- **[AÇIK]** Zoho OAuth yenileme: şimdilik statik `ZOHO_ACCESS_TOKEN`; 401 geçici sayılır.
- **Şema:** `media_objects.storage_key` tekil değil (arama ile çift satır önlenir; eşzamanlı yarışta çift satır olabilir). `zoho_sync_jobs (chat_id, job_type, created_at)` dizini yok. İkisi de yeni migration ve `architect` kararı ister.
- **Çift not:** Zoho yazıldı ama `done` yazılamadıysa lease sonunda not yeniden yazılır (Zoho tarafında idempotency anahtarı yok).
- **Pencere sınırı:** Aynı sohbete eşzamanlı iki olayda transaction başlangıç zamanları (`now()`) farklıysa pencereler çakışabilir veya bir mesaj iki notta sayılabilir. Sohbet satırı kilidi bunu büyük ölçüde sıralar.
- **Bellek:** Medya bellekte tamponlanır (`MEDIA_MAX_BYTES`, varsayılan 100 MiB). Akışla yükleme ileride.
- Hasta eşleştirme (8.2 adım 5) yok; bağlantısız sohbetlerin işleri `pending` kalıp periyodik bakılır.
- Gerçek PostgreSQL/MinIO/Zoho ile entegrasyon testi yok; testler sahte depo, sahte S3 istemcisi ve sahte `fetch` kullanır.
