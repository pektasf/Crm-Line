# Faz 1 kapanışı (G1 öncesi hazırlık)

Kapı (docs/yol-haritasi.md): **"Gerçek numaradan mesaj kaynakla Zoho'da, kayıpsız."**
Kural 5: G1 geçilmeden Faz 2 kodu yazılmaz. Bu belge insan tarafından yürütülecek adımları ve ölçütleri içerir; ajan canlı veritabanı, canlı Zoho/Meta hesabı veya gerçek token kullanmaz (kural 7). Tüm veri sahtedir (kural 1).

Açık iş listesi: `docs/takip.md`.

## 1. Durum
| İş | Durum |
|---|---|
| Webhook → outbox → BullMQ → worker | Kod var, birim testli |
| Medya: Meta → S3/MinIO → `media_objects` | Kod var; host `lookaside.fbsbx.com` **doğrulandı**, yönlendirme yok (dogrulama §8.1, 2026-12-05); gerçek MinIO/SSE ve belge/ses/video yok |
| Zoho K5: iki alan `write_fields` (Leads/Contacts) | Kod var; **Leads'te canlı doğrulandı** (Skype_ID, Industry Gelen/Giden); metadata (`GET /settings/fields`) ve Contacts **[AÇIK]** |
| Lease çitleme (0003), `upsert_note` geçişi (0004) | Yerel boş PostgreSQL'de uygulandı (2026-12-05); gerçek/pilot DB'ye **uygulanmadı** |
| Zoho OAuth yenileme | Kod var ve gerçek Zoho'da çalıştı (2026-12-05); kalıcı hata politikası **karara bağlandı** (T-17, seçenek A: `oauth_*` hatasında iş deneme tüketmez); üst sınır/alarm yok (T-19) |
| Gerçek numara uçtan uca | Yapıldı (2026-12-05): Meta test numarası → webhook → DB → worker → Zoho Leads (sandbox değil: süresi dolmuş free org, sahte Lead). 30 dk gerçek bekleme ve Contacts yok |

## 2. Migration doğrulama prosedürü (insan çalıştırır; canlı DB yok)
Ön koşul: atılabilir, boş, yerel PostgreSQL (≥ 13; `docker compose up -d postgres` ya da yerel kurulum). Her adımda `psql -v ON_ERROR_STOP=1`.
1. `CREATE ROLE izgi_app NOLOGIN;`
2. `0001_core.sql` → `tests/0001_core.constraints.sql` (beklenen: "TÜM TESTLER GEÇTİ").
3. `0002_media_objects_storage_key_uq.sql`; ikinci kez çalıştır (NOTICE "zaten var; atlandı"). Duplicate senaryosu: aynı `(organization_id, storage_key)` iki satır ekle → migration açık hata vermeli, satır sayısı değişmemeli.
4. `0003_zoho_sync_jobs_lease_version.sql`; tekrar çalıştır (hata yok).
5. ~~`tests/0003_zoho_lease_fencing.constraints.sql`~~ T-09: `apps/worker/src/lease-fencing.integration.test.ts` ile değişti (gerçek `sql.ts` sorguları; CI `claim-concurrency` işinde koşar, yerelde `IZGI_TEST_DATABASE_URL` ile).
6. `tests/0003_0004_zoho_jobs.constraints.sql` (`tests/` klasöründen çalıştır; 0004'ü `\i` ile uygular; kendi sahte verisini siler).
7. `izgi_app` ile: `SET ROLE izgi_app;` → `media_objects` INSERT/UPDATE çalışmalı (`ON CONFLICT DO UPDATE` UPDATE ister), `zoho_sync_jobs` UPDATE çalışmalı, `messages` UPDATE **reddedilmeli**.
8. Sonuçları (tarih, sürüm, çıktı özeti) bir doğrulama kaydına yaz.

Canlı/pilot ortamda sıra: `0002` → `0003` → **eski worker'ları durdur** → `0004` → yeni worker. `0002` duplicate varsa önce insan çözer. `0004` canlı `running` `upsert_note` görürse bilerek hata verir.
Not: Bu dosyaları ajan uygulamaz (AGENTS.md: migration'ı otomatik çalıştırma).

## 3. Smoke test planı (sahte veri, yerel)
Zincir: imzalı sahte webhook → `webhook_events` → BullMQ → worker → sahte Meta stub → MinIO → `media_objects`/`messages` → `write_fields` işi → sahte Zoho stub.
Hazırlık: yerel stub sunucu (Meta `GET /{id}` + indirme; Zoho `PUT /{Module}/{id}`), `META_MEDIA_DOWNLOAD_HOSTS` = stub host'u, sahte alan adları. Gerçek token/numara yok.

| # | Senaryo | Beklenen |
|---|---|---|
| 1 | Metin mesajı | `messages` 1 satır, `write_fields` işi `pending` (30 dk sonra) |
| 2 | Resim mesajı | MinIO'da nesne, `media_objects` 1 satır, `messages.media_object_id` dolu |
| 3 | Aynı olay iki kez | çift mesaj/medya yok |
| 4 | Sınırı aşan medya (`Content-Length`'li ve chunked) | `media_unavailable=true`, mesaj yine kayıtlı, bellek sınırı aşılmaz |
| 5 | Stub 3xx döner | `redirect_blocked`, ikinci istek yok |
| 6 | Stub 401 döner | medya kalıcı "alınamadı" olmaz; geçici hata, yeniden denenir |
| 7 | İzinsiz host'lu URL / port 8443 | token gönderilmez, `untrusted_host` |
| 8 | Redis kapalıyken olay | outbox süpürücü yakalar, kayıp 0 |
| 9 | İş çalışır (vade gelince) | Zoho stub'ına **yalnızca** iki alan + `id` gelir; metin/caption/URL/telefon/chat id yok |
| 10 | Eski/geç iş | Zoho'ya en yeni mesajın zamanı yazılır, geri alınmaz |
| 11 | Zoho stub 429 / 5xx / 400 | geri çekilme, `dead` yalnızca kalıcı hata veya deneme sınırı |
| 12 | İki worker aynı işi | tek sonuç; eski sahibin yazımı DB'yi ezmez |

Ölçüt: gönderilen N mesaj = DB'de N mesaj (**kayıp 0, çift 0**); Zoho stub'ında beklenen alan değerleri.

## 4. Gerçek numaralı sandbox kanıtı (G1'in ikinci yarısı)
Meta sandbox/test numarasıyla (canlı hesap değil): (a) gerçek `GET /{media-id}` yanıtındaki `url` host'unu al, `META_MEDIA_DOWNLOAD_HOSTS`'a ekle, yönlendirme olup olmadığına bak (dogrulama §8); (b) Zoho sandbox organizasyonunda `GET /settings/fields?module=Leads|Contacts` ile iki alanın `api_name`'ini ve picklist değerlerini doğrula; (c) Leads/Contacts kaydında alanların yazıldığını gör, workflow/cadence tetiklenip tetiklenmediğine bak. Sonuçlar `docs/dogrulama/` altına yazılır.

## 5. PR öncesi kabul kriterleri
- [ ] `vitest`, worker `tsc --noEmit`, `eslint`, `prettier --check` temiz.
- [ ] §2'deki migration prosedürü yerel PostgreSQL'de tamamlandı, kayıt var.
- [ ] §3 smoke testin 12 senaryosu geçti: kayıp 0, çift 0.
- [ ] Meta indirme host'u sandbox'ta doğrulandı **veya** PR açıklamasında "dağıtımı bloklar" olarak işaretli.
- [ ] Zoho alan adları/picklist değerleri tenant metadata'sında doğrulandı **veya** "dağıtımı bloklar".
- [ ] ADR-005 güncel (K5 write_fields, lease çitleme, `upsert_note` geçişi, host/redirect/401 kararları); karar sahibi onayı.
- [ ] Depoda gerçek veri, token veya `.env` yok.
- [ ] Kritik alanlar (şema, WhatsApp, Zoho) için insan incelemesi; `security` ajanı token/host konusunu, `reviewer` ajanı faz kapısını inceledi.
- [ ] Açık riskler PR açıklamasında: OAuth hata davranışı (iş sınırsız bekleyebilir, T-17/T-19), Zoho'ya gitmiş gecikmiş PUT riski (ADR-005 "Kalan risk"), Contacts ve modül başına alan eşlemesi (şimdilik yalnızca Leads, T-12/T-18), eski `upsert_note` işlerinin 0004 ile taşınması.

## 6. G1 sonrası (Faz 2'ye geçmeden)
OAuth yenileme tamamlandı (2026-12-05; kalan: T-19 sertleştirme); gerçek iki oturumlu eşzamanlı claim entegrasyon testi (PostgreSQL kurulu ortam); medya akışla yükleme (bellek).

## 7. Hatırlatıcılar (2026-12-05: bir kısmı tamamlandı)
- [~] **Sandbox doğrulaması** (§4; Meta host ve Leads yazımı yapıldı, metadata ve Contacts kaldı): Meta CDN host'u ve yönlendirme, Zoho alan `api_name`/picklist. Sandbox hazır olunca yapılacak; o zamana dek `META_MEDIA_DOWNLOAD_HOSTS` ve `ZOHO_FIELD_*` sahte değerlerdir, dağıtım bloklanır.
- [x] **Zoho OAuth yenileme** (kod ve canlı doğrulama 2026-12-05; politika T-17): refresh token ile token alır, tek yenileme, 401'de bir kez yenile+tekrar, token loglanmaz; hesaplar adresi allowlist'te. Kalan: hata gövdesi/HTTP kodu, Türkiye adresi **[DOĞRULANACAK]** (dogrulama §7.1).
- [ ] Son Codex incelemesi (sandbox sonuçları kodu değiştirdikten sonra, tek seferde): smoke kapsamı. (`sql.ts` / SQL test kopya senkronu T-09 ile kapandı: kopya kalmadı.)
- [ ] PR açılışı (§5 kriterleriyle).

## 8. Yerel smoke test sonucu (2026-12-04; yeniden koşu 2026-12-05: 31/31 geçti, OAuth/redirect/allowlist sonrası; S3 portu 19000)
PostgreSQL 16 + Redis 7 + S3 taklidi + sahte Meta/Zoho ile `scripts/smoke/` sürücüsü: 31/31 kontrol geçti (kayıp 0, çift 0; iki worker, 6 iş, 6 PUT). Migration 0001–0004 ve SQL testleri gerçek PostgreSQL'de geçti. Bulgu: BullMQ `ioredis`'i isteğe bağlı bağımlılık sayar; eksikti, eklendi. BullMQ worker bağlantısında `maxRetriesPerRequest`'i kendisi `null` yapar (kodda ayrıca ayar gerekmez). Gerçek eşzamanlı iki oturumlu claim ve gerçek Meta/Zoho hâlâ kanıtlanmadı.

## 9. Son Codex incelemesi (2026-12-04) ve sonuç
- **Düzeltildi:** 0004 kontrol ile UPDATE arasında kilitsizdi; başa `LOCK TABLE zoho_sync_jobs IN SHARE ROW EXCLUSIVE MODE` eklendi (gerçek PG'de doğrulandı: açık UPDATE tutan oturum varken migration kilit zaman aşımına düşer). Not: düz `SELECT ... FOR UPDATE` tablo kilidiyle çakışmaz; eski worker'ın claim'i UPDATE olduğu için kapsanır.
- **Düzeltildi:** 0003 kolon kısıtsız önceden eklenmişse CHECK'i eklemiyordu; kısıt ayrı, idempotent eklenir (kısmi şema onarımı doğrulandı).
- **Reddedildi (hatalı bulgu):** "smoke S7a farklı port aynı hostname'i kanıtlamıyor" — senaryo `127.0.0.1:8443` ile allowlist'teki `127.0.0.1`'i kullanır; yani aynı hostname, farklı port. Birim testleri de (`cdn.example.test:8443`) kapsar.
- **Bilinen açık, kabul edildi:** gerçek iki oturumlu aynı-işi-devralma yarışı (§6); Zoho'ya gitmiş gecikmiş PUT (ADR-005 "Kalan risk").
- **Bilinen açık, sonra:** medya indirmede tepe bellek (chunk birleştirme ~2x, eşzamanlı indirmeler); akışla S3 yüklemesi §6'da. Sınır bayt sayısını uygular, bellek tavanı concurrency × maxBytes × ~2 olarak planlanmalı.

## 10. G1 kararı (2026-12-05)
Ürün sahibi **koşullu geçiş** seçti. Faz 1 kodu `main`'de (PR #4). Koşullar K1 (gerçek ortam migration, T-05), K2 (Zoho metadata, T-02) ve K3 (güvenlik sertleştirmeleri, T-19) kapanana kadar Faz 2 kodu yazılmaz; ayrıntı `docs/takip.md` "G1 kararı".
