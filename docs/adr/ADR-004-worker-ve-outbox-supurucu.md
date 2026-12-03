# ADR-004: Worker ve outbox süpürücüsü (apps/worker)
Durum: Önerildi (insan gözden geçirmesi bekler)

## Karar
- `apps/worker`, BullMQ `webhook-events` kuyruğunu tüketir. İş verisi yalnızca `webhook_events.id`'dir. Ham yük PostgreSQL'den okunur.
- Bir olay tek transaction'da işlenir: `webhook_events` satırı `FOR UPDATE` ile kilitlenir. `status <> 'received'` ise atlanır.
- **Kanal** oluşturulmaz, `channels.meta_phone_number_id` (`type='cloud_api'`) ile çözülür. Sıfır ya da birden çok eşleşme çıkarsa mesaj çözülemez. Organizasyon webhook'tan bilinemediği için kanal tanımı yönetim işidir.
- **contact** `(organization_id, wa_id)`, **chat** `(channel_id, contact_id)` ve **message** `wa_message_id` tekillikleriyle `ON CONFLICT` kullanılarak idempotent yazılır. `messages` için yalnızca `INSERT ... ON CONFLICT DO NOTHING` kullanılır (append-only). `chats.last_inbound_at` / `unread_count` yalnızca yeni eklenen mesajda güncellenir.
- **`messages.content` yazılmaz (NULL).** Rapor 13.2 alan düzeyinde şifreleme ister ve şifreleme kararı yoktur. Append-only tabloya düz metin yazılırsa sonradan düzeltilemez. `source_ref = {"webhook_event_id": ...}` kaynağı gösterir.
- **Sonuç durumu:** biçimsiz yük `failed` olur ve yeniden denenmez. Kanalı ya da `from`'u çözülemeyen mesaj varsa olay `orphan` olur; çözülenler yine kaydedilir. Diğer durumlarda olay `processed` olur. `processed_at`, tek kanal çözüldüyse `organization_id` / `channel_id` de doldurulur.
- **Geçici hata** (DB/Redis) transaction'ı geri alır, hata BullMQ'ya yükselir ve iş üstel beklemeyle 5 kez denenir. Son denemede olay `failed` işaretlenir. Geçersiz iş kimliği `UnrecoverableError` atar.
- **Süpürücü:** `SWEEP_INTERVAL_MS` aralıkla, `SWEEP_GRACE_SECONDS`'tan eski `received` satırlarını (`received_at` sırasıyla, `SWEEP_BATCH_SIZE` adet) `jobId = id` ile yeniden kuyruğa atar. Turlar üst üste binmez.
- Loglarda yalnızca kimlik, durum, sayılar ve hata adı/kodu bulunur; hata mesajı yazılmaz (pg ayrıntısı kişisel veri taşıyabilir).

## Neden
- Redis kaynak değildir (rapor 21.2): kuyruğa giremeyen olay tablodan yeniden üretilir. Tekilleştirme veritabanı kısıtıyla yapıldığı için iş iki kez çalışsa da sonuç aynıdır.
- `FOR UPDATE` ve `status` kontrolü, süpürücü ile webhook'un aynı olayı aynı anda kuyruğa koyduğu durumda çift işlemeyi önler.

## Alternatifler
- Webhook'tan kanal ve organizasyon oluşturmak: organizasyonun tahmin edilmesini gerektirir (K6 yalnızca VARSAYIM).
- Mesaj içeriğini düz metin yazmak: Faz 1 hedefine daha yakındır, ancak geri alınamaz KVKK riski taşır.
- Kuyruk sözleşmesi için ortak paket (`packages/queue`): `@izgi/database` gibi `dist` dışa aktarımı build düzeni ister (ADR-003). Şimdilik sabitler iki uygulamada tekrarlanır ve iki tarafta da sözleşme testi vardır.

## Risk / açık işler
- [AÇIK] `messages.content` şifreleme yöntemi ve anahtar yönetimi. Karar verilene kadar içerik yalnızca `webhook_events.payload`'da (düz jsonb) bulunur.
- [AÇIK] BSUID / kullanıcı adı kimliği (`docs/dogrulama` §6): `contacts`'a yeni kolon için migration ve architect kararı gerekir. O zamana kadar bu mesajlar `orphan` kalır.
- `orphan` olayların yeniden işlenmesi (kanal tanımlandıktan sonra `status='received'` yapılması) için yönetim aracı yok.
- Kapsam dışı: durum olayları (`statuses[]`, `message_delivery_events`, `pending_orphan`), hasta eşleştirme (8.2 adım 5), yeni sohbetin ekip kuyruğuna atanması (K3), `zoho_sync_jobs`, medya indirme. Yalnızca durum içeren olay `processed` olur, ham yük `webhook_events`'te kalır.
- Aynı chat'in olaylarının sıralı işlenmesi (21.2): `chats` satırındaki `ON CONFLICT DO UPDATE` kilidi transaction boyunca yazımı sıralar, ancak olaylar arası işleme sırası garanti değildir. `last_inbound_at` `GREATEST` ile geri gitmez.
- Son denemedeki `failed` işaretlemesi de başarısız olursa satır `received` kalır. BullMQ başarısız işi (`removeOnFail: 1000`) tuttuğu için aynı `jobId` ile yeniden ekleme etkisiz olur ve satır, iş silinene kadar takılı kalır.
- Gerçek PostgreSQL ile entegrasyon testi yok: SQL derleme testleri ve kısıtları taklit eden bellek içi depo kullanılır. Yerel DB ile `ON CONFLICT` hedeflerinin (özellikle kısmi indeks çıkarımı) doğrulanması gerekir.
