# ADR-005: Medya aktarımı (S3) ve Zoho özet alan güncellemesi (apps/worker)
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

### Zoho özet alan güncellemesi (K5, geçerli karar — ürün sahibi, 2026-12-04)
Zoho Notes kullanılmaz. Yalnızca Leads ve Contacts kaydında **iki alan** güncellenir (`write_fields` işi). **Kapsam (ürün sahibi, 2026-12-05): şimdilik yalnızca Leads ile doğrulanır ve ilerlenir; Contacts sonra.** Kod Contacts'a da izin verir ama bu yol denenmedi:
1. **Son iletişim zamanı:** sohbetin en yeni mesajının `sent_at` değeri (ISO 8601, açık ofsetli, saniye çözünürlüklü, ör. `2026-12-03T07:20:00+00:00`).
2. **Son iletişim yönü:** o mesajın yönü (`in`/`out`) → yapılandırmadaki seçenek değeri (`ZOHO_DIRECTION_IN_VALUE` / `ZOHO_DIRECTION_OUT_VALUE`).

Zoho'ya **gitmez:** mesaj metni, caption, medya URL'si/içeriği/`storage_key`, telefon, sohbet geçmişi, platform `chat_id`. Gövde yalnızca iki eşlenmiş alan ve kayıt `id`'sidir; testle kilitlidir.

- **Alan API adları tenant metadata doğrulamasına bağlıdır.** Kodda sabit alan adı yoktur: `ZOHO_FIELD_LAST_CONTACT_AT`, `ZOHO_FIELD_LAST_CONTACT_DIRECTION` ve iki yön değeri yapılandırmadan gelir, varsayılan yoktur. Özel alanlar ve seçenek listesi değerleri her Zoho organizasyonunda farklı olabilir; bu yüzden **tahmin edilmez**. Doğrulama yolu: `GET /settings/fields?module=Leads|Contacts` (`api_name`; kapsam `ZohoCRM.settings.fields.READ`). Doğrulama yapılmadan üretimde açılmaz. Leads ve Contacts şimdilik aynı alan adlarını paylaşır; modüllerde farklıysa modül başına eşleme gerekir (**[AÇIK]**).
- **İş açma:** Olay transaction'ında, sohbette `pending` bir `write_fields` işi yoksa yeni iş açılır (`next_attempt_at = now() + 30 dk`; art arda mesajları tek yazmaya indirir). İş `running` ise yeni iş açılır; böylece okumadan sonra gelen mesaj kaçmaz. Sohbet satırı kilidi eşzamanlı çift `pending` açılmasını önler.
- **Değer çalışma anında hesaplanır** (işin açıldığı pencereden değil): sohbetin tüm geçmişindeki en yeni mesaj, `ORDER BY sent_at DESC, created_at DESC, id DESC`. Geç gelen eski bir mesaj değeri geri almaz.
- **Zaman kuralı (eski değer yeniyi ezmez):** aynı sohbetin işleri **oluşturulma sırasıyla ve tek tek** alınır (canlı lease'li `running` iş veya daha eski bitmemiş iş varsa sonraki alınmaz). Her iş yazarken güncel değeri okuduğundan, sıra gereği sonraki yazım daha eski bir anı taşımaz. Aynı değeri tekrar yazmak zararsızdır (PUT idempotent).
- **Hedef kayıt:** sohbetin güncel `chat_patient_links` bağlantısı → `patients.zoho_module` / `zoho_id`. Yalnızca `Leads` ve `Contacts` (K4); başka modül `dead`. Bağlantı yoksa deneme sayılmadan `ZOHO_NO_TARGET_RETRY_MS` sonra yeniden bakılır.
- **API:** `PUT {apiBase}/{Module}/{record_id}`, gövde `{ "data": [ { <alanlar>, "id": "<record_id>" } ] }`, `Authorization: Zoho-oauthtoken <token>`. Doğrulama durumu: `docs/dogrulama/faz0-teknik-dogrulamalar.md` §7.
- **`zoho_sync_jobs.status`:** `pending`, `running`, `done`, `dead` (ürün sahibi onayı, 2026-12-03; şemada CHECK yok).
- **Hata:** `attempts + 1`, `next_attempt_at = now + min(maxMs, baseMs · 2^(attempts-1))`. Hız sınırında `Retry-After` daha uzunsa o kullanılır, turdaki kalan işler denenmeden aynı zamana ertelenir. Kalıcı Zoho hatası veya `ZOHO_MAX_ATTEMPTS` → `dead`. `last_error` yalnızca kod taşır (`http_503`, `rate_limited`, `zoho_INVALID_DATA`).

#### Lease çitleme (fencing) — migration 0003
- `zoho_sync_jobs.lease_version` (integer, varsayılan 0). **Her claim sürümü 1 artırır** ve yeni sürümü işe verir.
- `completeJob`, `rescheduleJob`, `killJob` ve lease yenileme sorguları `WHERE status = 'running' AND lease_version = <claim sürümü>` ister ve `RETURNING id` ile sonucu bildirir. Satır dönmezse **hiçbir şey yazılmamıştır**; worker `LeaseLostError` ile işi bırakır (`leaseLost` sayacı). Lease süresi dolup iş B'ye geçince geç kalan A, B'nin `done` sonucunu pending/dead/done ile ezemez.
- **Lease yenileme:** Zoho çağrısı sürerken worker lease'i `lease/3` aralığıyla yeniler (`renewLease`). Yenileme reddedilirse (iş başka worker'a geçti) çağrı `AbortSignal` ile iptal edilir.
- **Zaman aşımı–lease ilişkisi:** `ZOHO_LEASE_SECONDS * 1000 >= 4 * ZOHO_REQUEST_TIMEOUT_MS` (varsayılan 600 sn / 30 sn); yapılandırma aksini reddeder. Yenileme ve bu oran birlikte, çağrı sürerken lease'in dolmasını olağan dışı duruma indirir.
- **Kalan risk (kapatılamaz):** Lease kaybolmadan hemen önce dış API'ye **gönderilmiş** bir istek, iptal edilse bile Zoho tarafında işlenmiş olabilir; bu gecikmiş istek, yeni worker'ın daha yeni değerinden **sonra** uygulanırsa eski bir değer Zoho'da kalabilir. Çitleme yalnızca **bizim veritabanındaki** durumu korur, Zoho'yu değil. Zoho'da sürüm/ETag/koşullu yazma bulunamadı (§7). Etkisi: yalnızca iki özet alan, bir sonraki mesajda veya iş yeniden çalışınca düzelir. Zoho'ya yazılan değer her zaman o anki en yeni mesajdan hesaplandığından kalıcı bozulma beklenmez, ama kısa süreli eski değer **mümkündür**. Alan değerinin kendi `sent_at`'ini karşılaştırarak yazmak (okuma+koşullu yazma) bu pencereyi daraltır ama kapatmaz; ayrı karar (**[AÇIK]**).

#### Eski `upsert_note` işlerinin geçişi — migration 0004
- **Dokunulmayanlar:** `done` ve `dead` `upsert_note` kayıtları (geçmiş). **Silme yok.**
- **Taşınanlar:** `pending` ve ölmüş (1 saatten eski) `running` `upsert_note` işleri → `write_fields` + `pending`, `attempts = 0`, `last_error = 'migrated_upsert_note'`. İçerik taşınmaz; değer çalışma anında hesaplanır, bu yüzden kayıp olmaz.
- **Güvenlik:** son 1 saatte güncellenmiş bir `running` `upsert_note` işi (eski worker çalışıyor olabilir) veya beklenmeyen `status` varsa migration **hata verir ve hiçbir şeyi değiştirmez**. Önce eski worker'lar durdurulur. Çalışırken `NOTICE` ile öncesi sayımları ve taşınan sayıyı raporlar; tekrar çalıştırılabilir (idempotent). Sıra: 0003 → eski worker'ları durdur → 0004 → yeni worker. İnsan uygular.
- Test: `packages/database/tests/0003_0004_zoho_jobs.constraints.sql`.

### Geçmiş / GEÇERSİZ karar: Zoho 30 dk özet Not (2026-12-03 → 2026-12-04'te yürürlükten kalktı)
İlk karar (K5) 30 dk'lık pencereler için Zoho Notes'a `upsert_note` ile metadata özeti yazmaktı (pencere, gelen/giden sayısı, tür dağılımı, medya sayısı, platform `chat_id`; `POST /{Module}/{id}/Notes`). Ürün sahibi bunu **Notes kirletilmez** gerekçesiyle kaldırdı. Bu davranış artık kodda yoktur; `upsert_note` iş tipi şemada (`0001` CHECK) kalır, yalnızca geçmiş kayıtlar için. Gerekçeler arasındaki eski "çift not" ve "pencere sınırı" riskleri geçerliliğini yitirdi.

## Neden
- `messages` append-only olduğundan medya ilişkisi sonradan kurulamaz; medya mesaj INSERT'inden önce hazır olmalıdır. Ağ işi kilitli transaction içinde yapılmaz.
- Outbox ilkesi: Zoho işi PostgreSQL'de kaynaktır; Redis'e bağlı değildir. `SKIP LOCKED`, lease ve lease sürümü birden çok worker'ı güvenli kılar.
- İki özet alan (zaman, yön) hekim/danışmanın Zoho'da ihtiyaç duyduğu en küçük bilgidir; mesaj içeriği şifreleme kararı olmadan Zoho'ya taşınırsa KVKK riski geri alınamaz.
- Alan değeri çalışma anında okunup PUT idempotent olduğundan "eski pencere yeniyi ezer" riski sıra + çitleme ile veritabanı tarafında kapanır.

## Alternatifler
- Medya için ayrı BullMQ kuyruğu ve sonradan bağlama: `messages` UPDATE gerektirir (reddedildi) ya da yeni bağ tablosu/migration gerektirir.
- Medyayı transaction içinde indirmek: olay ve sohbet satırı kilidi ağ süresince tutulur.
- `pending/done/failed` (running'siz): Zoho çağrısı süresince satır kilidi gerekir.
- Lease çitleme yerine yalnızca daha uzun lease: gecikmiş worker'ı engellemez, yalnızca olasılığını azaltır (reddedildi; ikisi birlikte kullanılır).
- `uuid` lease token yerine monoton sürüm: aynı korumayı sağlar, ek üretim ve karşılaştırma maliyeti yok, sürüm sırası hata ayıklamayı kolaylaştırır.
- Eski `upsert_note` işlerini silmek veya `dead` yapmak: veri kaybı/geçmiş değişikliği; taşıma seçildi.
- Zoho'dan mevcut değeri okuyup koşullu yazmak: ek API çağrısı, ek OAuth kapsamı; kalan riski kapatmaz (okuma-yazma arası yarış). Şimdilik yapılmadı.

## Riskler / açık işler
- **Meta (docs/dogrulama §8):** yanıt alanları, 5 dk URL / 7 gün webhook media ID ömrü, Bearer gereksinimi ve durum kodları (401 token, 404 süresi dolmuş) **onaylandı**. **[DOĞRULANACAK]** indirme CDN host'u (dokümanda yok; allowlist yapılandırmadan, sandbox'ta doğrulanarak), yönlendirme davranışı, 403/410 anlamı. Graph API tabanı/sürümü yapılandırmadan gelir, varsayılan yok.
- **[DOĞRULANACAK]** Zoho (bkz. dogrulama §7): tek kayıt uç noktasında gövdede `id` gerekliliği, `Z`/milisaniye kabulü, picklist hata kodu, 429/Retry-After, workflow/cadence tetikleme, EU/TR API tabanı (K9). Alan adları ve seçenek değerleri tenant metadata'sından.
- **Zoho OAuth yenileme (2026-12-05):** `zoho-token-provider.ts`. Refresh token ile `POST {accounts}/oauth/v2/token` (form gövdesi), önbellek (bitişten 5 dk önce yenile), tek uçuş, hata sonrası 30 sn bekleme (10 dk'da 10 token sınırı). 401'de reddedilen token geçersiz kılınır ve PUT bir kez tekrarlanır (idempotent). Statik `ZOHO_ACCESS_TOKEN` yalnızca yerel/smoke. **OAuth hatası iş tüketmez (T-17, ürün sahibi 2026-12-05):** `oauth_*` hata kodunda `attempts` artmaz, iş `dead` olmaz, 60 sn aralıkla ertelenir; `authBlocked` sayacı ve `error` logu uyarır. Hesaplar adresi allowlist'e bağlı (`ZOHO_ACCOUNTS_ALLOWED_HOSTS` ile genişletilir), token isteği ve PUT yönlendirme izlemez. **[DOĞRULANACAK]** hata gövdesi/HTTP kodu ve yenilemede yeni refresh_token dönüp dönmediği dokümanda yok; Türkiye hesaplar adresi.
- **ERTELENDİ (ürün sahibi, 2026-12-05):** Modül başına ayrı alan eşlemesi (Leads ≠ Contacts); önce yalnızca Leads, Contacts aşamasında karar (takip T-12/T-18).
- **Şema:** `media_objects (organization_id, storage_key)` tekilliği `0002`; `lease_version` `0003`; `upsert_note` geçişi `0004`. Hepsi insan tarafından uygulanır, henüz uygulanmadı. `zoho_sync_jobs (chat_id, job_type, created_at)` dizini yok; yeni migration ve `architect` kararı ister.
- **Zoho tarafı geç yazım:** yukarıdaki "Kalan risk".
- **Workflow/cadence:** kayıt güncellemesi Zoho'da workflow veya cadence tetikleyebilir (dokümanda `skip_feature_execution` içinde `cadences` geçer); tetikleme davranışı ve kapatma biçimi **[DOĞRULANACAK]**; kod `trigger` göndermez.
- **Bellek:** Medya bellekte tamponlanır (`MEDIA_MAX_BYTES`, varsayılan 100 MiB). Sınır akış sırasında uygulanır (`Content-Length` yoksa da); çok parçalı yanıtta birleştirme geçici olarak ~2× bellek kullanır, tek parçada kopya yoktur. Akışla yükleme ileride.
- Hasta eşleştirme (8.2 adım 5) yok; bağlantısız sohbetlerin işleri `pending` kalıp periyodik bakılır.
- Gerçek PostgreSQL/MinIO/Zoho ile uçtan uca entegrasyon testi yok; birim testler sahte depo ve sahte `fetch` kullanır. Migration ve çitleme sorguları geçici PGlite (WASM PostgreSQL) üzerinde ayrıca denenmiştir; gerçek sunucuda denenmesi gerekir.

## Medya indirme güvenliği (2026-12-04)
- **Host allowlist:** Bearer token yalnızca `META_MEDIA_DOWNLOAD_HOSTS` listesindeki hostlara (tam ad veya `*.alanadi`) gider; https zorunlu, kullanıcı/parola ve varsayılan (443) dışı port reddedilir. Liste zorunludur, kodda varsayılan yoktur. **[DOĞRULANACAK]** Meta'nın gerçek indirme CDN hostları (resmî dokümanda yok, bkz. dogrulama §8). Neden: tahmini liste ya token sızdırır ya da tüm medyayı engeller. Risk: yanlış liste medyayı kalıcı "alınamadı" yapar (`untrusted_host`).
- **Yönlendirme:** `redirect: "manual"`; 3xx `redirect_blocked` (kalıcı hata), `Location` okunmaz ve izlenmez. **[DOĞRULANACAK]** Meta CDN'i meşru yönlendirme kullanıyor mu; kullanıyorsa hedef allowlist'e karşı doğrulanıp tek adım izlenebilir.
- **401 sınıflaması:** 401 geçersiz/eksik token demektir (resmî doküman); süresi dolmuş URL değil, geçici hata sayılır ve medyayı kalıcı `media_unavailable` yapmaz.
