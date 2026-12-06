# Takip dosyası: ertelenen işler, eksikler, riskler

Bu dosya "şimdi yapılmadı, sonra dönülecek" işlerin tek listesidir. Bir madde kapanınca
**silinmez**; durumu `KAPANDI` yapılır ve kanıt (commit/belge) yazılır. Yeni bulgu en alta,
sıradaki `T-nn` numarasıyla eklenir. Son güncelleme: 2026-12-05.

Durum: `AÇIK` (yapılmadı) · `BLOK` (dış bağımlılık bekliyor) · `KABUL` (bilinçli risk) · `KAPANDI`.
Kapı: bu iş G1'i (Faz 1 kapısı) engeller mi?

## Proje neredeyiz
Yol haritası (docs/yol-haritasi.md): Faz 0, Faz 1, Faz 2, Faz 3, Faz 4, Pilot = 6 aşama.

| Aşama | Durum |
|---|---|
| Faz 0 (kararlar, ERD, doğrulamalar) | Tamam (G0 geçildi); kalan: karar-kaydi "Faz 0 açık maddeleri" (T-14) |
| **Faz 1 (mesaj Meta → Zoho, kayıpsız)** | **Kod tamam; gerçek test numarası + gerçek Zoho Leads kanıtı alındı (2026-12-05). G1 KOŞULLU (reviewer):** kalan: 30 dk gerçek bekleme, Contacts/metadata, `security`+insan incelemesi, belge tutarlılığı |
| Faz 2 (panel gönderim, widget) | Başlanmadı; **G1 koşulları (K1–K3) kapanana kadar kod yazılmaz**, tasarım/ADR paralel sürer |
| Faz 3 (devir, erişim, audit) | Başlanmadı |
| Faz 4 (QR izleme, pentest, yedek, KVKK) | Başlanmadı |
| Pilot | Başlanmadı |

Özet: 6 aşamanın 1'i bitti (Faz 0), 2.'si (Faz 1) kod olarak bitti, kapı kanıtı bekliyor.

## G1 kararı (2026-12-05, ürün sahibi: KOŞULLU GEÇİŞ)
Faz 1 kodu `main`'de (PR #4); gerçek test numarası → Zoho Leads zinciri, resim indirme, OAuth ve smoke 31/31 kanıtlandı. Kapı, aşağıdaki koşullarla geçildi sayılır. Koşullar kapanana kadar Faz 2 kodu yazılmaz (AGENTS.md kural 5):

| Koşul | Ne | Sahibi | Takip |
|---|---|---|---|
| K1 | Migration 0001–0004'ün gerçek/pilot ortama uygulanması (yedek, 0002, 0003, eski worker'ları durdur, 0004; `izgi_app` `SET ROLE` kaydı) | İnsan | T-05 |
| K2 | Zoho alan metadata doğrulaması (`GET /settings/fields`, Leads). Mevcut refresh token kapsamı yetmiyor (`OAUTH_SCOPE_MISMATCH`); okuma kapsamı eklenmeli (kapsam adı doğrulanacak) | İnsan + ajan | T-02 |
| K3 | Güvenlik sertleştirmeleri: `ZOHO_API_BASE` host allowlist, statik token'ın production'da kapatılması, `oauth_*` ertelemesi için üst sınır ve alarm, medya host/MIME doğrulaması | Ajan, `security` incelemesi | T-19 |
| | **K3 ile yapıldı (2026-12-05):** `ZOHO_API_BASE` host allowlist (`www/sandbox/developer.zohoapis.*`, `ZOHO_API_ALLOWED_HOSTS` ile genişler, loopback serbest); statik token yalnızca `NODE_ENV=development|test` iken kabul edilir, loopback istisnası yalnızca `127.0.0.1` ve yalnızca dev/test (fail-closed, security O1/D1); `oauth_*` bekleme süresi iş yaşıyla artar ([baseMs, maxMs]); medya host listesi IP ve genel son ek jokerini (`*.com`, `*.co.uk`) reddeder (127.0.0.1 hariç); `media.ts` MIME değerini doğrular. **Kalan (küçük, security 3. tur D2–D6):** `ZOHO_*_ALLOWED_HOSTS` IP reddi ve `extraHosts` tekrarının birleştirilmesi, `META_GRAPH_API_BASE` host allowlist (D4, en değerlisi), medya host için PSL/paylaşımlı barındırma alanları (D3), MIME allowlist + sunumda `nosniff`/`Content-Disposition` (Faz 2 kontrol listesi, D5), `authRetryDelayMs` NaN koruması; `oauth_*` için üst sınır/alarm (kabul edilen davranış: sınırsız bekler, yalnızca `error` logu), `startsWith("oauth_")` yerine özel hata sınıfı, token isteğine lease `signal` iletimi / lease bütçesi (4×), Public Suffix tam listesi, smoke'a OAuth hata senaryosu | K3 KAPANDI (kalanlar küçük) | Faz 2 öncesi veya PR'da not |

Contacts (T-12) bu kapının dışında: Leads oturduktan sonra ayrı karar.

## Faz 1 kapısını (G1) engelleyenler
| # | Konu | Durum | Nasıl kapanır |
|---|---|---|---|
| T-01 | Meta medya indirme CDN host'u ve yönlendirme davranışı doğrulanmadı; HOST DOĞRULANDI (2026-12-05): `lookaside.fbsbx.com`, yönlendirme yok (dogrulama §8.1). Gerçek resim (image/jpeg, 1434 bayt) S3 taklidine indi, `media_objects` 1 kayıt (sha256 dolu), mesaja bağlandı (2026-12-05). Kalan: gerçek MinIO/S3 + SSE (T-11), belge/ses/video türleri | KAPANDI (resim için) | Sandbox'ta `GET /{media-id}` yanıtındaki `url` host'unu al, env'e yaz, yönlendirme var mı bak; sonucu `docs/dogrulama/` §8'e yaz. Ayrıntı: faz1-kapanis §4(a) |
| T-02 | Zoho alan `api_name`'leri bildirildi (2026-12-05): zaman=`Skype_ID` (Tek Satır, ISO 8601), yön=`Industry`; `.env.example` güncellendi. **Leads'te canlı yazma doğrulandı (2026-12-05, sahte Lead):** PUT SUCCESS, `Skype_ID` ISO 8601 metni ve `Industry`=`Gelen` kayıtta görüldü; OAuth yenileme gerçek Zoho'da çalıştı. `Giden` de yazıldı ve kabul edildi. Kayıt Timeline'ında yalnızca iki alan güncellemesi var, workflow/cadence/bildirim tetiklenmedi (hesap: süresi dolmuş free edition; üretim planında yeniden bakılmalı). Henüz: Contacts denenmedi, metadata (`GET /settings/fields`) ile doğrulama yok. `Industry` picklist ise Gelen/Giden seçenekleri listede olmalı; Contacts'ta `Industry` standart alan değil, iki modülde de var mı bakılmalı | KISMEN KAPANDI | `GET /settings/fields?module=Leads\|Contacts`; workflow/cadence tetiklenmesine bak. faz1-kapanis §4(b,c) |
| T-03 | Gerçek test numarasıyla uçtan uca: mesaj → webhook → DB → worker → Zoho Lead alanları DOĞRULANDI (2026-12-05, Gelen/Giden, Leads). Kalan: 30 dk gerçek bekleme, Contacts, workflow tetikleme (hesap free, süresi dolmuş) | KISMEN KAPANDI | faz1-kapanis §4; G1'in ikinci yarısı |
| T-04 | Zoho OAuth yenileme: kod yazıldı (`zoho-token-provider.ts`, testli) ve **gerçek Zoho'da çalıştı** (2026-12-05: refresh token ile token alındı, Leads PUT SUCCESS). `ZOHO_ACCOUNTS_BASE` allowlist'e bağlandı, token isteği yönlendirme izlemez (security #1). Doğrulanacak: hata gövdesi/HTTP kodu, yenilemede yeni refresh_token, Türkiye hesaplar adresi (`ZOHO_ACCOUNTS_ALLOWED_HOSTS` ile eklenir). 401'de otomatik yenileme canlıda tetiklenmedi (birim testli) | KISMEN KAPANDI | OAuth kalıcı hata politikası için T-17 |
| T-05 | Migration'lar 0001–0004 yalnızca yerel geçici Docker PostgreSQL'inde uygulandı (smoke ve `izgi-dev-pg`, 2026-12-05, temiz, 25 tablo); gerçek geliştirme/üretim veritabanına uygulanmadı. `izgi_app` ile `SET ROLE` (§2 adım 7) kayıt altına alınmadı | AÇIK (insan) | faz1-kapanis §2 prosedürü, yedek alındıktan sonra; eski worker'ları durdurup 0004 |
| T-06 | Faz 1 PR'ı #4 ile birleşti (G1 koşullu: PR #7, K3: PR #8). `security` (2026-12-05: kritik/yüksek yok; #1 ve #2 düzeltildi) ve `reviewer` (G1 koşullu) ajan incelemeleri yapıldı; insan incelemesi ve PR kabul kutuları (faz1-kapanis §5) bekliyor | AÇIK | PR açıklamasına açık riskleri yaz |

## Kod / test eksikleri
| # | Konu | Durum | Not |
|---|---|---|---|
| T-07 | Gerçek eşzamanlı (iki oturumlu) claim yarışı testi yok; SQL fencing testi sıralı, smoke S12 farklı işleri dağıtır | AÇIK | İki bağlantıdan aynı anda claim sorgusu; her iş yalnızca birine gitmeli. Docker ile yapılabilir (kod değişikliği gerekmez). Codex 2 kez işaret etti |
| T-08 | Medya indirmede tepe bellek ~2×maxBytes (chunk birleştirme); eşzamanlı indirmelerde toplam concurrency×maxBytes×2 | AÇIK | Kısa yama: `Content-Length` varsa tek seferde ayır/doldur. Kalıcı: akışla S3'e yükleme (`media.ts`, `s3-storage.ts`). Faz 2 öncesi |
| T-09 | `sql.ts` sorguları ile `packages/database/tests/0003_zoho_lease_fencing.constraints.sql` içindeki kopya sorgular elle senkron | AÇIK | Sapma riski; başlıktaki uyarı var. İdeal: testin sorguyu `sql.ts`'ten üretmesi veya CI'da fark kontrolü |
| T-10 | `scripts/smoke/` yeniden koşuldu (2026-12-05, OAuth/redirect/allowlist kodundan sonra): **31/31 geçti**, kayıp 0, çift 0 (iki worker, 6 iş, 6 PUT). Windows'ta 59000 portu sistem tarafından ayrılmıştı, smoke S3 portu 19000'e alındı. Bulgu: `ZOHO_API_BASE` port yasağı yerel stub'ı (127.0.0.1:8444) kırdı; port yalnızca loopback'te serbest bırakıldı. OAuth hata senaryosu smoke'ta yok (T-19) | KAPANDI | — |
| T-11 | `minio/minio` imajı çekilemedi; S3 yolu `adobe/s3mock` ile denendi, gerçek MinIO ile denenmedi | AÇIK | `docker-compose.yml` imaj adını/erişimi kontrol et; S3 SSE ve path-style gerçek MinIO'da dene |
| T-12 | Modül başına (Leads vs Contacts) ayrı alan eşlemesi: **ŞİMDİLİK YALNIZCA LEADS (2026-12-05, ürün sahibi).** Contacts'a Leads oturunca geçilir; o zaman karar verilir | ERTELENDİ (karar verildi) | Contacts aşamasında `config.ts` ve `zoho-field-sync.ts` |
| T-13 | CRLF/LF uyarısı: Windows çalışma kopyası CRLF, git LF'ye çevirir | AÇIK (küçük) | `.gitattributes`/editor ayarını gözden geçir |

## Bilinçli kabul edilen riskler
| # | Konu | Durum | Not |
|---|---|---|---|
| R-01 | Lease kaybından önce Zoho'ya gitmiş gecikmiş PUT, yeni değeri eski değerle ezebilir | KABUL | Zoho koşullu güncelleme/ETag sunmuyor; yerelde kapatılamaz. ADR-005 "Kalan risk". Sandbox'ta gerçek gecikme ölçülüp lease süresi ayarlanabilir; ZOHO_LEASE ≥ 4× timeout zaten zorunlu |
| R-02 | Statik `ZOHO_ACCESS_TOKEN` kipi hâlâ mevcut (yalnızca yerel/smoke; production'da kapatılmadı) | KABUL (geçici) | OAuth kipi canlıda çalıştı; production'da statik token kapatma T-19 |

## Faz 1 sonrası / diğer
| # | Konu | Durum | Not |
|---|---|---|---|
| T-14 | karar-kaydi "Faz 0 açık maddeleri": başlangıç tarihi (H0), build-vs-buy sonucu, saklama süreleri, geçmiş mesaj göçü, Direkt Cloud API / BSP. **Not (inceleme 2026-12-05):** `webhook_events.payload` ham JSON saklıyor (mesaj/kişi verisi olabilir); saklama süresi, erişim ve silme kapsamı bu karara bağlı (K7, KVKK) | AÇIK (karar) | Karar sahibi |
| T-15 | Varsayım olarak duran kararlar onay bekliyor: K2 (eski owner erişimi), K3 (yeni cloud sohbeti), K6 (çok kiracılık), K11 (ekip) | AÇIK (karar) | Faz 3 öncesi kapanmalı (K2, K3) |
| T-16 | Saklanan mesaj gövdesi yok kararı (ADR-004) ile panel gönderim/görüntüleme ihtiyacı çelişiyor. **K13 (2026-12-06) ile zorunlu hâle geldi:** sohbetler platformda görünüp yazılacağı için mesaj gövdesi saklanmalı; ADR-004 revizyonu, şifreleme, saklama süresi ve erişim (T-14, T-22, K7) birlikte | ADR-009 TASLAK YAZILDI (gövde şifreli saklama, ham payload TTL); insan onayı ve hukuk bekliyor | Faz 2 tasarımında ADR ile |
| T-17 | OAuth kalıcı hata politikası: **KAPANDI (2026-12-05, ürün sahibi: seçenek A).** `oauth_*` hatasında iş deneme hakkı tüketmez, `dead` olmaz; `backoff.baseMs` (60 sn) aralıkla ertelenir; `authBlocked` sayacı ve worker'da `error` logu uyarır. Test: `zoho-field-sync.test.ts` | KAPANDI | — |
| T-18 | Standart alanları (`Skype_ID`, `Industry`) yeniden kullanma riski. **Karar (2026-12-05, ürün sahibi): bu bir deneme Zoho sürümü, içi boş; riskli değil. Önce yalnızca Leads ile her şey oturur, sonra Contacts ve diğer alanlara geçilir.** Üretim organizasyonunda özel alan değerlendirilir | KABUL (deneme ortamı) | Contacts aşamasında `GET /settings/fields` ve T-12 |
| T-19 | security düşük bulgular: medya host allowlist'inde IP/`*.com` jokeri reddi, `getMediaUrl` ham URL notu, statik token'ın production'da kapatılması, `media.ts` MIME doğrulaması, token isteğine lease `signal` iletimi/lease bütçesi (4×); `ZOHO_API_BASE` için host allowlist (zohoapis.*, sandbox dahil); `oauth_*` ertelemesi için üstel artış, üst sınır (24–72 sa) ve bekleme yaşı alarmı (kabul edilen davranış: sınırsız bekler, yalnızca `error` logu); `startsWith("oauth_")` yerine özel hata sınıfı (`ZohoAuthError`); `ZOHO_ACCOUNTS_ALLOWED_HOSTS` yalnızca resmî Zoho hostu uyarısı; smoke'a OAuth hata senaryosu |AÇIK (küçük) | Faz 2 öncesi veya PR'da not |

| T-20 | Meta tarafı canlı doğrulama (kaynak: `docs/inceleme/2026-12-05-webhook-salt-okunur.md`): erişim token'ının geçerliliği/izinleri, WABA ve Phone Number için `subscribed_apps` durumu, yerel webhook GET (200/403) ve imza (401) davranışı. Salt okunur incelemede **bilinmiyor** kaldı | BLOK (T-21: Meta uygulama kısıtlaması; kısıt kalkana kadar Meta'ya istek atılmaz) | Yerel smoke → token'ı insan yeniler → yalnızca GET çağrıları → sonuç `docs/dogrulama/` altına (kural 9) |

| T-21 | **Meta uygulama kısıtlaması (2026-12-06 bildirildi):** uygulama "Zoho CRM Otomasyonu" (Canlı mod, işletme "Zoho Test Stüdyosu") `App Restricted`; gerekçe Platform Şartları 7.e.i.2. Tetikleyici Meta tarafından belirtilmedi (bilinmiyor; tünel/token/istek yoğunluğu varsayım, doğrulanmadı). Şartlar (güncelleme 3 Şubat 2026): 7.e.i.3 yaptırımı dolanmak için yeni uygulama açmak ayrı ihlal; 7.e.ii bildirimsiz işlem ve Platform Verisi silme talebi mümkün; itiraz süreci şartlarda yok, panel formundan işler. İtiraz formu ürün sahibi tarafından Meta'ya iletiliyor (gerçek hasta verisi yok, başka uygulama yok, denemeler 2026-12-05 test numarası + deneme Zoho ile beyan edildi). **Kural:** karar gelene kadar Meta'ya hiçbir istek, yeni uygulama, başka hesap, token denemesi yok; tünel kapalı | BLOK | Meta yanıtı gelince sonucu bu satıra yaz; kısıt kalkarsa T-20'yi aç. Kanıt klasörü (ekran görüntüleri) depoya eklenmez |
| T-22 | **Ham webhook payload'ı** (`webhook_events.payload`, `apps/webhook/src/store.ts`) mesaj metnini içerebilir; ADR-004 yalnızca `messages`/Zoho'da gövde saklamama der. "Mesaj metni hiç saklanmaz" denemez. Meta itirazında bu ayrım yazıldı | AÇIK (karar + ADR) | Saklama süresi/silme (T-14, K7) ile birlikte: payload'dan metin ayıklama veya kısa TTL + erişim kısıtı; Faz 2 öncesi |

| T-23 | **QR / bağlı cihaz kanalı doğrulamaları (K12).** `docs/dogrulama/` altında resmî/birinci elden kaynakla: (a) WhatsApp şartlarında bağlı cihaz/resmî olmayan istemci durumu ve numara kısıtlama riski, (b) açık kaynak istemci kütüphaneleri (bakım, lisans, güvenlik) ve protokol kırılganlığı, (c) build-vs-buy: TimelinesAI benzeri hazır çözüm (T-14), (d) coexistence koşulları, (e) KVKK: çalışan/hasta aydınlatma ve rıza, saklama, veri yeri, (f) QR oturum sırlarının (kimlik anahtarları) güvenli saklanması. Çıktı: QR kanal ADR'si (`architect`), sonra faz kapısı kararı | ARAŞTIRMA TAMAM (2026-12-06, `docs/dogrulama/qr-kanal-dogrulama.md`); karar bekliyor. Önemli: resmî olmayan istemciye hesap bağlamak WhatsApp koşullarını ihlal eder, ban riski; Baileys'te 4 Aralık 2026'da 6 güvenlik uyarısı; +90 için coexistence uygunluğu doğrulanamadı; Business Policy sağlık maddesi insan tarafından resmî sayfadan okunmalı | Kural 9; test yalnızca ayrı boş test numarasıyla (kural 7); şirketin gerçek hattı ve gerçek sohbetler kullanılmaz |

| T-24 | K13 özellik tasarımı (ADR'ler, kod yok): (a) sohbet ↔ Zoho `record_id` bağı (tek kayıt, çoklu sohbet, kayıt silinme/birleşme), (b) Zoho widget kimlik doğrulama ve gösterim (K10, kural 4), (c) Zoho owner değişimini algılama ve sohbet owner'ına yansıtma (kaynak: Zoho Notification API/webhook, gecikme, hata; **doğrulanacak**), (d) platformdan mesaj gönderme (QR kanalında gönderim riski T-23), (e) mesaj gövdesi saklama (T-16) | ADR-008 ve ADR-009 TASLAK YAZILDI; Zoho doğrulama araştırması tamam (`docs/dogrulama/zoho-owner-widget.md`), owner alanı bildirimi, merge/convert event'i ve widget kimlik yöntemi doğrulanamadı (sandbox gerekli) | `security` incelemesi + insan onayı; K2 (eski owner erişimi ve K3 (yeni sohbet) varsayımları onaylanmalı (T-15) |

| T-25 | **Ek özellik havuzu (ürün sahibi onayıyla eklendi, 2026-12-06; sırası ADR/faz planında):** gelen kutusu (atama, kuyruk, okunmadı, iç not, etiket); devir/escalasyon ve ekip lideri görünümü; medya önizleme (imzalı, süreli link); arama (hasta, kayıt, tarih); denetçi için audit/erişim raporu; QR sağlık panosu (hat durumu, son senkron, kopma uyarısı ve boşluk işareti); Zoho widget'tan yazma; Zoho kayıt owner senkronu. Resmî API açılırsa: şablon yönetimi. Rapor Faz 5 adayları: Zoho Desk ticket bağı, SLA, workflow ile otomatik mesaj, raporlama panoları. Kapsam dışı (rapor §4.2): AI otomatik yanıt, toplu/kampanya, çeviri | AÇIK (planlama) | `architect`; faz kapısı kuralı (kural 5) |

| T-26 | K15 yetki modeli tasarımı (ADR, kod yok): (a) yetki = rol + kapsam + isteğe bağlı bitiş; "gönder" yetkisi "gör" yetkisinden ayrı, (b) CEO/Admin rol-yetki verme-alma akışı: **devretme yok (karar)**, Admin yetkileri CEO tarafından kısıtlanabilir, CEO kendine verebilir ama tamamı loglanır; Zoho CRM profil/rol modeli referans, (c) verme/alma/kullanımın değiştirilemez audit kaydı, (d) rapor §13.1/§13.2 `role_assignments`/`chat_grants` modeliyle uyum (`packages/access`), (e) MFA zorunlu (karar); CEO'nun tüm içeriği görmesi bilinçli istisna, erişim loglanır; CEO hesabı kurtarma/break-glass, (f) gönderim hız sınırı yetkiden bağımsız (T-23). Eski owner erişimi K2 varsayımıyla bağlantılı (T-15) | ADR-006 TASLAK; `security` incelemesi YAPILDI (2026-12-06, `docs/inceleme/2026-12-06-adr-006-007-guvenlik-incelemesi.md`): 4 kritik, 7 yüksek bulgu; ADR revizyonu bekliyor, ürün sahibi onayı (break-glass süreleri öneri) | `security` incelemesi; kritik alan, insan onayı şart |

| T-27 | Güvenlik katmanları (ADR-007 taslak): iç tehdit/dışa aktarma kontrolü, audit hash zinciri (HMAC anahtarı DB dışında, günlük dış çapa), QR hız sınırı + kill switch, şifreleme/anahtar yönetimi, izleme/olay müdahale. Açık: eşikler (pilot), anahtar yönetimi aracı ve hosting, hukuk teyidi (CEO içerik erişimi, çalışan aydınlatma, ihlal bildirim süresi), ADR-002'deki "hash zincirini kim hesaplar" sorusu bu ADR ile kapanır | AÇIK (taslak yazıldı; security incelemesi yapıldı, bulgular T-26 ile aynı dosyada) | ADR revizyonu + yeniden inceleme + insan onayı |

## Doğrulananlar (kapanmış, kanıtlı)
- Medya sertleştirme (akış sınırı, host allowlist, redirect engeli, 401 geçici): birim testleri + smoke S4–S7.
- `storage_key` yarışı: 0002 + `ON CONFLICT`; gerçek PG'de rol yetkisiyle doğrulandı.
- K5 `write_fields`, içerik sızmaması, bayat iş koruması: birim testleri + smoke S9–S11.
- Lease çitleme (0003), `upsert_note` geçişi (0004, tablo kilidi dahil): gerçek PostgreSQL 16'da SQL testleri.
- `ioredis` eksikliği: smoke testte bulundu, düzeltildi.
