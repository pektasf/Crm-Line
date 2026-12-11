# İyileştirme ve fikir havuzu (2026-12-11)

Kaynak: ajan taraması (kod değişmeden okuma + yerel test koşusu). Kural kaynağı `AGENTS.md`; burada kural tekrarlanmaz. Bu belge karar değildir: kapı, ADR ve ürün sahibi onayı gerektirenler yalnız listelenir, kodlanmaz. Dış bilgi (Meta/Zoho) **doğrulanacak**, karar dayanağı yapılmadı. Tüm veri sahte.

Ölçüm (main @ 5a6ea6f, `pnpm` yok → `node_modules/.bin` araçları): typecheck 5 paket temiz; lint ve format yalnız izlenmeyen `vesta_os_*.tsx`'te hatalı; TODO / `as any` / `@ts-ignore` yok. DB'siz test: 1076 geçti, 57 atlandı. Yerel DB ile (0001–0007, atılabilir `izgi_agent_test` ve `izgi_sandbox_test`): worker DB testleri 3/3 dosya geçti; sandbox paketinde 36 dosyadan 34'ü geçti, 1'i atlandı (perf, `IZGI_SANDBOX_PERF=1` ister), 1 dosyada bir test tekrar çalıştırılamıyor; ayrıca bir test aralıklı kırılıyor (aşağıda).

## 1. Mevcut kodun zayıf noktaları

| Önem | Yer | Neden / senaryo | Durum |
|---|---|---|---|
| ORTA | `.github/workflows/ci.yml:62-70` | CI yalnız 0001–0004'ü uygular ve 3 worker DB testini koşar. Sandbox'ın 6 DB test dosyası CI'da hiç çalışmaz; 0005–0007 (not silinmez, yetki) CI'da sınanmaz. | 0007 onayı ürün sahibinde; CI'a eklemek karar |
| ORTA | `apps/sandbox/src/store.integration.test.ts:186-191` (düzeltildi, PR) | Test `auth.setup` ile yönetici açar; `setup` kimlik bilgisi varsa `"exists"` döner ve hiçbir şey yapmaz. Aynı DB'de ikinci koşuda veya `notes`/`users-admins` testlerinden sonra `login` null döner, test kırılır. Sıfır DB'de 1. koşu geçer, 2. koşu kırılır (doğrulandı). CI'a eklenirse dosya sırasına bağımlı olur. | Test hijyeni; küçük PR |
| ORTA | `apps/sandbox/src/first-transfer.ts:247`, `main.ts:151`, `store.ts:558` | İlk aktarım sınırı uygulama saatinden (`new Date(now())`), `messages.created_at` ise DB saatinden (`DEFAULT now()`) gelir. Saatler kayarsa Lead açılırken yeni gelen ilk mesajlar aktarıma girmez (`created_at <= sınır`). Yerelde Docker VM saati ana makineden ~0,6 sn ileride ölçüldü ve değişiyor; "ilk aktarım (K40)" testi bu yüzden aralıklı kırıldı. Üretimde NTP ile kayma küçüktür ama sıfır değil. | Karar: sınırı DB saatinden almak (`clock_timestamp()`). Zoho yazan yol, ADR-018, insan incelemesi. Test tarafı PR'da düzeltildi |
| ORTA | `apps/webhook/src/app.ts:76` | Yalnız 1 MB gövde sınırı var, hız sınırı yok. | B17, karar bekliyor |
| ORTA | `apps/sandbox/src/zoho-connection.ts` (audit yolu) | `connect_failed` audit ve hata kaydı hataları yutuluyordu. | PR #76 (insan incelemesi bekliyor) |
| DÜŞÜK | `apps/worker/src/config.ts:180` | Public Suffix List kısmi: ccTLD ikinci seviyeleri ve PR #77'deki paylaşımlı alanlar; tam liste yok. Yapılandırmayı yalnız yönetici verir. | PR #77; tam liste kararı (paket mi gömülü liste mi) |
| DÜŞÜK | `apps/worker/src/zoho-token-provider.ts:134-178` | `oauth_*` hatalarında bekleme sınırsız (kabul edilen davranış, yalnız `error` logu); alarm yok. | Karar: üst sınır/alarm |
| DÜŞÜK | `apps/worker/src/meta-media-client.ts:159-185` | Başlıksız yanıtta chunk birleştirmede tepe bellek ~2×maxBytes (T-08). | Faz 2 medya sunumundan önce; akışla S3 |
| DÜŞÜK | `apps/worker` medya yolu | MIME allowlist ve sunumda `nosniff`/`Content-Disposition` yok (sandbox'ta var: `app.ts:217,398,505`). Üretim hattı = Faz 2 kodu. | G2'ye kadar yazılmaz |
| DÜŞÜK | `apps/web/src/components/**` (~20 yer: `Composer`, `ZohoCard`, `UsersPage`, `TagSettings`…) | `.catch(() => null)` kalıbı: hata türü ayırt edilmiyor; kullanıcıya hata gösterilip gösterilmediği **doğrulanacak**. | Vercel tasarımı birleşince |
| DÜŞÜK | `apps/sandbox` (`app.ts:541`, `backfill.ts:72`, `ingest.ts:17`, `waha-client.ts:91`) | Sessiz `.catch(() => null)`: bilinçli en iyi çaba yolları (telefon, avatar, alternatif ref, backfill medya). | İşlem yok; istenirse yorum |
| DÜŞÜK | `apps/sandbox/src/*.integration.test.ts` | Testler veriyi temizlemiyor: aynı DB'de 20+ koşu sonra 4275 sohbet birikti, `listChats` taramaları 5 sn zaman aşımına düştü. CI her koşuda temiz DB kullanırsa sorun yok; yerelde DB sıfırlanmalı. | CI'a eklenirken geçici DB şart; yerel kılavuz notu |
| BİLGİ | Ortam | `pnpm`/corepack makinede yok; yerelde CI komutları birebir koşmaz. | Dokümana not |

Çözülmüş/kapsam dışı (tekrar açılmaz): T-31 testleri ve paralellik kuralı kodda var (`test-db.ts`, `vitest.config.ts:9`); sandbox sunum başlıkları; lease signal (B12).

## 2. Yeni özellik fikirleri

Büyüklük: S ≤ 1 gün, M birkaç gün, L bir hafta+. "Çakışma" T-25 havuzu veya rapor §4.1/§4.2/Faz 5 ile örtüşmeyi gösterir. Hepsi AGENTS.md kural 5 altında; "kapı" sütunu hangi kapıya takıldığını söyler.

### A. Kapı gerektirmeyen (yalnız `apps/sandbox` + `apps/web`, K29–K32/K45 istisnası içinde)

| Fikir | Kullanıcı değeri | Bağımlılık | Çakışma | Boyut |
|---|---|---|---|---|
| Sandbox DB testlerini tekrar çalıştırılabilir ve sıra bağımsız yapma | Güvenilir test, CI'a hazırlık | Yok | Yok (sağlamlaştırma) | S |
| Panelde sohbet içi/kişi arama | Danışman hızlı bulur | KVKK: içerik şifreliyse sunucu tarafı arama kısıtlı (**doğrulanacak**) | T-25 "arama" | M |
| Hazır yanıtta değişken (`{ad}`) | Hızlı kişisel yanıt | KVKK düşük (panel içi); ADR-015 genişlemesi | Yok | S |
| Klavye kısayolları ve "sonraki okunmamış" | Hız | Yok | Yok | S |
| Yanıt süresi/yük özetini danışmana gösterme | Öz farkındalık | Rapor uçları (ADR-020) var; erişim kuralı ADR-021 | Kısmen yapıldı (K41–K43) | S |
| Yedek geri yükleme otomatik doğrulama betiği (sahte veriyle) | Faz 4 hazırlığı | Pilot ortamı gerekmez | Faz 4 kalemiyle örtüşür | M |
| Kopuk hatlarda radardan Hatlar'a "QR göster" bağlantısı | Yönetici kopuk hattı tek tıkla bulur | Yok; yalnız bağlantı (radar eylem içermez, sözleşme §5.1-1; QR Hatlar'da kalır) | ADR-022 "sonraya" maddesi; T-25 "QR sağlık panosu" ile kısmen | S |
| Gerçek tarayıcıda görsel doğrulama ve a11y otomasyonu (Playwright + axe) | Tasarım v3 doğrulama borcu kapanır (T-35); gerileme erken yakalanır | Playwright tarayıcı kurulumu, sahte veriyle yerel sandbox; CI süresi | Sözleşme §8-1 (axe 0 ihlal, Lighthouse ≥ 95); görsel gerileme testi riski ADR-017 | M |

### B. Karar gerektiren (ürün sahibi/architect/ADR)

| Fikir | Kullanıcı değeri | Bağımlılık | Kapı / çakışma | Boyut |
|---|---|---|---|---|
| Lead açılışını ilk mesajdan sonra ~30 sn geciktirme | İlk görseller kaçmaz | Zoho akışı | Karar maddesi zaten `pilot-kapilari.md`'de | S |
| Yanıtsız sohbette ekip lideri bildirimi (yalnız iç bildirim) | SLA'ya hazırlık | İç bildirim; mesaj gitmez | Rapor Faz 5 "escalasyon"; `wait-levels.ts` kısmen | M |
| Aynı kişinin birden çok hattaki sohbetlerini tek Lead altında birleştirme | Çift Lead azalır | Zoho eşleme, KVKK (aynı kişi birleştirme) | Yeni; ADR-008 ile ilişkili | L |
| Audit/erişim raporunun dışa aktarımı (CSV) | Denetçi | KVKK, B3 (audit bütünlüğü) önce | T-25 "denetçi raporu" | M |
| Not imha/saklama politikası | Hukuki netlik | D4/B11 | G3/G4; ürün sahibi | M |
| SaaS kullanıcı daveti: e-posta/bağlantı daveti + e-posta doğrulamalı giriş; QR yalnız kendi hattını bağlamak için (iki adım) | Yönetici kullanıcıyı uzaktan ekler; danışman kendi hattını kendisi bağlar | **Dış bağımlılık da var:** çok kiracılık (K6 varsayım, T-15, T-29a), e-posta sağlayıcısı, MFA/parola kurtarma (B2, ADR-006), WAHA çoklu oturum lisansı (**doğrulanacak**); dağıtım sonrası süreç. Riskler: açık bağlantıda QR görünmesi (bağlantı sızarsa başkası hat bağlar: tek kullanımlık, süreli, oturumlu olmalı), kişisel WhatsApp hesabının bağlanması (K14, T-29b). Ürün sahibi hukuk teyidini şimdilik göz ardı etmeyi söyledi; T-23 ayrıca açık | Faz kapısı (dağıtım, K1/K29); T-29a "davet"; §3 "çok kiracılı faturalama" kapsam dışı kalır | L |

### C. Dış bağımlılık (Meta, Zoho, hukuk)

| Fikir | Neye bağlı | Çakışma | Boyut |
|---|---|---|---|
| Üretim hattında panelden gönderim ve medya sunumu | G2; T-08/D5 medya sertleştirmeleri | Faz 2 | L |
| QR kanalı üretimde, QR sağlık panosu | T-23 hukuk teyidi + ADR-010; sandbox'ta `line-watch` var | T-25 "QR sağlık panosu" | L |
| Zoho widget (salt-okunur → sonra yazma) | K10 widget kimliği, G2 | T-25, rapor §4.1 | L |
| Resmî API açılırsa şablon yönetimi | Meta (doğrulanacak) | T-25 | M |
| Zoho Desk ticket bağı | Desk kapsamı/lisans (**doğrulanacak**) | Rapor Faz 5 | L |
| MFA / SSO | B2, ADR-006; SSO rapor Faz 5 | — | M–L |
| Çalışma saati dışı otomatik bilgi mesajı | Meta şablon kuralları (doğrulanacak), hukuk; "otomatik mesaj" | Rapor Faz 5 | M |

## 3. Kapsam dışı ve önerilmez (rapor §4.2)
AI otomatik yanıt ve klinik öneri; toplu/kampanya (broadcast) ve QR üzerinden toplu/giden kampanya; çeviri; diğer kanallar (Instagram, e-posta, web chat); Flow Builder; çok kiracılı faturalama.

## 4. Bu belgenin sınırı
Fikirler önceliklendirilmedi ve onaylanmadı. Seçilenler `docs/takip.md`'ye `T-nn` ve gerekirse ADR olarak girer. Yerel DB testleri için atılabilir `izgi_agent_test` / `izgi_sandbox_test` veritabanları ve `izgi_agent` rolü yerel `izgi-dev-pg` kapsayıcısında oluşturuldu; üretim veya gerçek veri yok.
