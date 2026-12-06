# ADR-006a: Operatör sınırları, onaylar, custodian, kurtarma, dondurma/çıkarma, break-glass, imha iptali
Durum: Taslak, **beşinci revizyon (2026-12-06; K27 onayları işlendi; dördüncü revizyon: K25, K26; security 2. tur N-1, N-6, N-9)**; **ADR-006'dan bölündü (2026-12-06; taşıma, anlam değişmedi)**. `security` yeniden incelemesi ve insan onayı gerekli. Kod ve migration yazılmaz (kural 3, 5). Kaynak ve etiketler (**[KARAR]**, **[ÖNERİ]**, **[AÇIK]**, **[doğrulanacak]**) ADR-006 ile aynıdır. İzin adları yalnızca ADR-006 1a sözlüğündendir. Teknik mekanizma ADR-007'dedir.

**ADR-006'dan bölündü; ADR-007/008/009/010'daki ADR-006 §3/§7/§11/§14 atıfları 006a'ya yönlenir.** Bölüm numaraları ve alt harfler korunmuştur; bu dosyada öneksiz atıf bu dosyayı, "ADR-006 4d" biçimi çekirdek dosyayı (`ADR-006-yetki-modeli-ve-kurtarma.md`) gösterir.

| Eski atıf (ADR-006 §) | Yeni konum | Not |
|---|---|---|
| §1, §2, §4, §5, §6, §8, §9, §10, §12, §13 | ADR-006 aynı § | değişmedi (K27 takım/kapsam: ADR-006 1f) |
| §3 (3a–3e) | **006a §3** (aynı harfler) | operatör, break-glass |
| §7a–7c | ADR-006 §7a–7c | Admin tavanı, CEO yetkileri |
| §7d, 7e, 7f, 7g | **006a §7d–7g** | onaylar, tek CEO, custodian, bildirim kanalı |
| §11a–11e | **006a §11a–11e** | değişmez, kurtarma, acil durum, dondurma, çıkarma |
| §11f (widget) | ADR-006 §11f | ADR-007/008'deki "ADR-006 11e" widget atfı bayattır, widget 11f'dedir (o dosyalara dokunulmadı) |
| §14a, 14b, 14d | ADR-006 aynı § | |
| §14c (imha) | **006a §14c** | |
| Açık S2, S6, S9 (imha iptali) | **006a** | S1, S3–S5, S7, S8, S9 (KVKK sorumlusu), S10: ADR-006; S11 kapandı (K27) |
| Migration 0019 | **006a** | 0017, 0018, 0020: ADR-006 |

Diğer ADR'lerdeki atıflar: ADR-007 "ADR-006 7d/7f" → 006a 7d/7f; "ADR-006 11b" → 006a 11b; "ADR-006 14c" → 006a 14c; "ADR-006 3, 11" → 006a §3 ve §11a–e; "ADR-006 7, 11" → 7a–c ADR-006, 7d–g ve 11a–e 006a. ADR-009 "ADR-006 14c", "7d" → 006a. ADR-006 1a/14a sözlüğü (ADR-009, ADR-010) ADR-006'da kalır.

## Revizyon notu (kurtarma/onay satırları)
| Kaynak | Değişiklik (bölüm) | Durum |
|---|---|---|
| security K-1, K-2, Y-1 (1. tur) | Tenant dışı doğrulama, kişi başına tek onay, 7 gün yaşlandırma, tek-CEO kısıtı, kurtarma sonrası 72 saat, ayrı custodian kimliği, dondurma muafiyeti | Tasarım; yöntem [AÇIK] |
| N-1, K26-3 | Bildirim alıcıları operatör teyidiyle sabit, değişim custodian M-of-N; kurtarılan/açılan CEO sahibi doğrulanır; custodian yaşam döngüsü; belge saklanmaz; `recovery_restricted_until`/`approver_eligible_from` doğru tabloda (7g, 11b, Etkilenen) | Tasarım; yöntem [AÇIK] |
| N-6 | Operatör imha geri alma yalnızca "iptal talebi açar"; uygulama custodian/ikinci operatör, KMS planlama penceresi, süre sınırı (14c, 3c) | Tasarım; ADR-007 K10'a eklenecek |
| N-9 | CEO çıkarma prosedürü; dondurulan CEO'ya itiraz; onaylayan custodian doğrulaması (11d-e) | Tasarım |
| N-17 | Bayat atıflar (ADR-009 C-8) | Düzeltildi |
| K27 | Ürün sahibi onayı: 72 saat değişim/çıkarma beklemesi (7f, 7g, 11e), yıllık kimlik yenileme (7d, 7f), tek-CEO'da `content.view_redacted` kapalı (7e); bu maddelerde [ÖNERİ] kaldırıldı | Karar |
| Bölme | ADR-006 → ADR-006 (çekirdek) + ADR-006a | Taşıma |

## Karar

### 3. Platform operatörü
a. Operatör rolleri (`platform.admin|support|security|recovery`) ayrı kimlik havuzunda, tenant üyesi değil, WebAuthn zorunlu; tenant izin tablosuna giremez (CHECK).
b. **Operatör müşteri içeriğini göremez [KARAR K17]**: `content.view*`, `chat.*`, `grant.manage`, tenant rolü verme yok (ADR-007 K10). **Dürüst sınır:** dağıtan taraf teorik olarak kodla içeriğe ulaşabilir; tam engel yalnızca BYOK/HYOK [AÇIK, S6].
c. Operatör (kapalı liste): tenant yaşam döngüsü (kapatma yalnızca CEO talebi + 7d), altyapı bakımı, kill switch (yalnızca durdurur), meta veri/sayaç, bağımsız audit doğrulaması, **tenant dışı kimlik doğrulaması ve bildirim alıcısı teyidi (4e, 7g)**, **imha iptal talebi açma (14c; yalnızca talep, uygulama değil)**. Bunlarda onaylayıcı sayılmaz. **ADR-007'ye eklenecek:** K10 kapalı listesine "imha iptal talebi açma (14c)" maddesi (ADR-007'ye yazılmadı).
d. **Destek erişimi:** CEO süreli (≤ 24 saat [ÖNERİ]) `support_grant` açar (ikinci CEO onayı; tek CEO ise 7e); yalnızca ayar/meta veri, **içerik asla**; tenant anında iptal eder; tenant zincirinde görünür.
e. **Break-glass:** yalnızca (a) tenant CEO hesabını kurtar (11c), (b) altyapı acil durumu; kapsam izin izin listelidir (ADR-007 K10). İçerik, sohbet, yetki verme, gönderme, dışa aktarma, KMS politikası değişimi ve unwrap izni yasak. Onaylayan custodian (7f), operatör yürütücü. İçerik için acil yol yok; yasal talepler tenanta yönlenir (S6).
(3c'deki "4e" atfı ADR-006 4e'dir: tenant kaydı ve operatör teyidi.)

### 7. Onaylar, tek CEO, custodian, bildirim kanalı (7d–7g; 7a–7c ADR-006'dadır) (K21, K24, K26)
d. **Onaylar.** CEO'nun kendine izin vermesi; CEO/Admin rolü verme/alma; `grant.manage`/`system.manage` verme; CEO MFA sıfırlama/ekleme; Admin tavanı genişletme; **Lead/kayıt açma kotası ve günlük atama sınırı yükseltme**; alarm/çapa ayarı; destek erişimi; `chat.send_new`/`content.view_*`/`data.*` açma; imha onayı/hold/dışa aktarma; tenant kapatma: başlatandan farklı, aktif, WebAuthn'li, dondurulmamış, **yaşlanmış** bir CEO onayı ve iki tarafta step-up olmadan uygulanmaz.
   - **Kanıt (O-1):** `approval_requests` istekçi, onaylayan, zaman, gerekçe, işlem kimliği ile **WebAuthn assertion + challenge + işlem özeti hash'ini** (`op_digest`) tutar; challenge `op_digest`'e bağlıdır. İmzalı kanıt tenant `authz` zincirine ve çapaya girer (ADR-007 K6). 24 saatte onaylanmazsa düşer.
   - **Kişi başına tek onay [KARAR K24]:** aynı kişi bir işlemde bir kez sayılır; tekillik WebAuthn kimlik bilgisi (`UNIQUE`), tenant dışı doğrulama kaydı ve e-posta alan adıyla sağlanır (ortak posta alan adlarında kimlik kaydı esas). Yorum [AÇIK] (S2).
   - **Yaşlandırma [KARAR K24]:** yeni CEO ve yeni kurtarma kişisi 7 gün onaylayıcı sayılmaz; yalnızca bildirim alır. Şema: `approver_eligible_from` **kişinin rol/görev kaydındadır**, işlem kaydında değil: CEO için `role_assignments`, kurtarma kişisi için `custodians` (0017, 0019).
   - **Tenant dışı doğrulama [KARAR K24, K26-3]:** ikinci CEO ve kurtarma kişisinin kimliği/yetkisi tenant hesabından bağımsız doğrulanır; **ilk aşamada platform operatörü elle** (kimlik + sözleşme), iki farklı operatör kimliğince teyit. Doğrulanmayan hesap onaylayıcı olamaz. **Kimlik belgesi saklama kuralı (KVKK, veri minimizasyonu):** kimlik belgesi/kopyası/numarası **saklanmaz**, depoya, ticket'a, e-postaya, loga girmez; `identity_verifications` yalnızca meta veri tutar: kişi referansı, yöntem, **doğrulama tarihi**, **doğrulayan iki operatör kimliği**, sonuç, geçerlilik bitişi (yıllık yenileme [KARAR K27]). Belge doğrulama anında görülür, kayıt dışı kopyalanmaz. Yöntem/sağlayıcı ve hukuk teyidi [AÇIK] (S2).
e. **Tek CEO (kurulum):** ikinci aktif, yaşlanmış CEO yoksa: (i) `content.view_restricted`, `content.view_redacted` [KARAR K27] ve `chat.send_new` **kapalı, 7d ile bile açılamaz**; (ii) 7d işlemleri custodian M-of-N onayı + bekleme (24 saat [ÖNERİ]) + bağımsız kanal bildirimiyle; alarm. İkinci aktif CEO pilot/canlı öncesi **kapı koşuludur**.
f. **Kurtarma kişileri (custodian) [KARAR K21, K24]:** tenantın tanımladığı, birbirinden farklı, CEO olmayan kişiler; en az biri CEO hattı dışında. N=3, M=2 [ÖNERİ]; kişiler [AÇIK] (S2). Her biri tenant dışı doğrulanmış ve **ayrı tenant-dışı WebAuthn kimliğiyle** (`custodian_identities`; tenant hesabı/operatör rolü değil) onaylar; bildirimler **bağımsız kanala** gider (7g). Onaylar 7d kanıtıyla audit'e. Operatör custodian olamaz. **Yaşam döngüsü (N-1):**
   - *Kayıt:* CEO adayı önerir; operatör iki kimlikle tenant dışı doğrular (7d); aday iki WebAuthn anahtarı kaydeder; 7 gün yaşlanır; bildirim alıcısı olarak 7g'ye girer. Kayıt tek CEO'nun işi değildir: tenantın diğer custodian'ları/ikinci CEO bildirim alır.
   - *Kayıp (anahtar/kişi):* kalan custodian'lar M-of-N ile kişiyi askıya alır; yeniden doğrulama + yeni anahtar; kişi kaybı M'nin altına düşürürse alarm, tenant yeni custodian'ı yalnızca kalan M-of-N + bekleme + operatör doğrulamasıyla ekler.
   - *Yenileme:* doğrulama yıllık yenilenir [KARAR K27]; süresi dolan custodian onaylayıcı sayılmaz; kişi değişimi M-of-N + bekleme (72 saat [KARAR K27]) ister, CEO tek başına değiştiremez.
g. **Bağımsız bildirim kanalı (N-1, K26-3):** alıcılar (custodian'lar, CEO'ların tenant dışı adresleri) **kayıt anında platform operatörü teyidiyle sabitlenir** (`notification_recipients`: alıcı, kanal, teyit eden operatör, tarih). **Değişimi yalnızca custodian M-of-N + bekleme (72 saat [KARAR K27])** yapar; CEO, Admin ve operatör tek başına değiştiremez; değişim eski alıcılara bildirilir ve itiraz edilebilir. Tenant kontrolündeki posta/hat bağımsız kanal sayılmaz. Sağlayıcı [doğrulanacak].

### 11. Değişmezler, kurtarma, acil durum, dondurma, çıkarma (11a–11e; widget 11f ADR-006'dadır)
a. **Değişmez: aktif, WebAuthn'li, dondurulmamış, yaşlanmış CEO ≥ 2 (kurulum sonrası).** CHECK yetmez (write skew): (i) CEO sayısını azaltabilecek işlem `organizations` satırını `FOR UPDATE` kilitler, SERIALIZABLE çalışır; (ii) `DEFERRABLE INITIALLY DEFERRED` constraint trigger commit'te doğrular (ADR-002 §5 ile çelişmez; ADR-002'ye not); (iii) zamanlanmış sayım, <2 alarm. Operatör/Admin son CEO'yu silemez. **İstisnalar: 11d (dondurma) ve 11e (çıkarma).** Kurulumda (`ceo_quorum_enforced_at` boş) tek CEO'nun çıkarılması yalnızca M-of-N + bekleme; ikinci CEO eklenince değişmez zorunlu ve geri alınamaz.
b. **Normal kurtarma:** faktör kaybında kalan CEO'lardan en az ikisinin (iki CEO varsa kalan CEO + bir custodian) onayı + 72 saat bekleme [ÖNERİ]; eski cihaz, e-posta ve **bağımsız kanala (7g)** bildirim; tüm CEO'lar ve kurtarılan kişi **veto** edebilir; eski oturumlar iptal. **Kurtarılan hesabın sahibi tenant dışı doğrulanır (K26-3):** kurtarma, hesap sahibinin kimliği operatörce (7d, belge saklanmadan) yeniden doğrulanmadan tamamlanmaz. **Kurtarma dolaylı içerik erişimidir [KARAR K24]:** hesapta **72 saat** `content.view*`, `data.export`, `chat.send*`, `grant.manage`, `system.manage` kapalı. **Şema:** bu kısıt `users.recovery_restricted_until` (tenant hesabı satırı; yalnızca SECURITY DEFINER kurtarma fonksiyonu yazar, `izgi_app` yazamaz) ile uygulanır; `packages/access` her istekte kontrol eder; yeni açılan CEO hesabı için de aynı alan kurulum anında ayarlanır (ADR-006 0018).
c. **Acil durum (tüm CEO'lar erişilemez):** custodian M-of-N (yaşlanmış, tenant dışı doğrulanmış) + operatör yürütmesi (3e). Oturum ≤ 1 saat, yalnızca "CEO hesabını kurtar"; tüm bağımsız kanallara alarm; **açılan CEO hesabının sahibi de tenant dışı doğrulanır (K26-3)**; hesap 11b'nin 72 saat kısıtında; sonunda kimlik bilgileri ve paylar yenilenir. Kod/pay depoya/ajanlara verilmez (kural 7, 8).
d. **Dondurma:** bir CEO diğerini dondurabilir; (i) tüm CEO'lara, dondurulana ve custodian'lara bağımsız kanaldan bildirim; (ii) **24 saatte** dondurandan farklı bir onaylayıcı (başka yaşlanmış CEO; yoksa custodian M-of-N) onaylamazsa düşer; (iii) kaldırma iki onaylayıcı; (iv) 30 günde ≤ 2; (v) dondurulan sayıya girmez. **İki CEO'lu tenantta şüpheli CEO'yu dondurmak 11a'dan muaftır** (sayı geçici 1; tenant tek-CEO kısıtına girer, 7e, alarm). **İtiraz (N-9):** dondurulan CEO, bildirimin geldiği **bağımsız kanaldan** itiraz eder (tenant oturumu dondurulduğu için ona bağımlı değil); itiraz onaylayıcılara ve custodian'lara iletilir, 24 saatlik onay karar öncesi görür; itiraz tek başına dondurmayı kaldırmaz (kaldırma (iii)). **Dondurmayı onaylayan custodian**, onay anında tenant dışı doğrulanmış, yaşlanmış ve geçerli doğrulama süresinde olmalıdır; onay 7d kanıtıyla yazılır.
e. **CEO çıkarma (N-9):** CEO'yu yalnızca iki yoldan biri çıkarır: (i) başka bir yaşlanmış CEO + custodian M-of-N onayı, ya da (ii) CEO'nun kendi talebi. Prosedür: talep + gerekçe, custodian M-of-N 7d onayı, **bekleme 72 saat [KARAR K27]**, bu sürede çıkarılacak CEO bağımsız kanaldan bildirilir ve itiraz eder (11d), CEO yetkileri bekleme boyunca dondurulabilir (11d); bekleme sonunda hesap `left` (ADR-006 4d), oturumlar iptal. **11a istisnasıdır:** CEO sayısı <2 olabilir; tenant tek-CEO kısıtına girer (7e) ve yeni CEO ekleninceye dek alarm. Çıkarma, operatör/Admin tek başına yapamaz; onaylayan custodian'lar için 11d şartı geçerlidir.

### 14. İmha (14c; 14a, 14b, 14d ADR-006'dadır) (O-8)
c. **İmha (crypto-shredding, ADR-009 C; K25, K26):** KVKK sorumlusu talep açar (`data.erase`), CEO onaylar (`data.erase.approve` + 7d); ardından **tenant dışı 7 gün bekleme** (K26 ile kabul sayıldı; hukuki uygunluk S9): bağımsız kanala bildirim, sonra silme planlanır (şirket anahtarı: tenant kapanışı; sohbet anahtarı: kişi silme talebi); kesin silme geri alınamaz. Legal hold imhayı durdurur (**ADR-009 C-8**). **Operatör geri alma (N-6):** operatör yalnızca **"iptal talebi açar"** (`erasure_cancel_requests`); iptali **bir custodian veya talebi açandan farklı ikinci bir operatör kimliği** uygular, **yalnızca KMS silme planlama penceresinde** (KMS silme planlaması geri alma [doğrulanacak]); pencere bitince iptal edilemez. **Süre sınırı:** iptal talebi en çok 7 gün [ÖNERİ] içinde açılır ve uygulanır; operatör imhayı başlatamaz/onaylayamaz, KMS politikasını değiştiremez (3e); işlem tenant zincirine ve bağımsız kanala yazılır; yinelenen iptal talebi alarmdır. Bu yetki ADR-007 K10 listesine **"ADR-007'ye eklenecek"** (3c).

## Alternatifler
Reddedilenler: operatöre içerik break-glass'ı, operatörü onaylayıcı yapmak, kimlik belgesini saklamak, bildirim alıcısını CEO'nun değiştirmesi. (DB-per-tenant, global kimlik, tenant özel rolleri, yetkiyi Zoho'dan türetmek, davetle rol taşımak, CRM onay kuyruğu: ADR-006.)

## Riskler
- **Tenant dışı doğrulamada operatör güven noktasıdır** (sahte doğrulama, sosyal mühendislik; bildirim alıcı teyidi dahil); iki operatör ve tenant zinciri azaltır. Yöntem seçilmeden eşik güvenilir değildir. Kimlik doğrulama kaydı kişisel veridir (kayıt minimal, hukuk teyidi).
- **Yaşlandırma iki yönlü:** saldırgana süre verir, meşru acil onarımı 7 gün geciktirir; sahte onaylayıcı eklemek kurtarmayı oyalama aracı olabilir.
- **Custodian havuzu yüksek değerli hedef** (bir kişi çok tenantta olabilir); alıcı değişim M-of-N'i ele geçiren kanalı da çevirir. Alan adı tekilliği ortak posta alan adlarında işlemez.
- **Dondurma ve çıkarma muafiyetleri** kötüye kullanılabilir (telafi: 24 saat onay, 30 günde ≤ 2, bekleme, itiraz, bildirim); custodian gecikirse tek-CEO kısıtı.
- **İmha iptal yetkisi** meşru imhayı geciktirebilir (KVKK süreleri) ve bir custodian/operatör ikilisi baskı altında iptal edebilir; süre sınırı ve zincir kaydı azaltır.
- İki CEO/custodian iş birliği ve dağıtım yetkisi önlenemez (3b).

## Açık sorular (ürün sahibi; varsayım yapılmaz; diğerleri ADR-006'da)
- **S2** Tenant dışı doğrulama yöntemi/sağlayıcısı (ilk aşama operatör, K26-3) ve hukuk teyidi; custodian N/M (öneri 3/2), kişiler; "WebAuthn + alan adı tekilliği" yorumu; bağımsız kanal sağlayıcısı. (Yıllık yenileme ve 72 saat değişim/çıkarma beklemesi K27 ile karara bağlandı.)
- **S6** Yasal talep için platform içerik yolu; BYOK/HYOK.
- **S9 (kısmen)** İmha 7 gün bekleme ve operatör iptal penceresinin hukuki uygunluğu; iptal süre sınırı (7 gün).
- **Doğrulanacak (bu dosya):** bağımsız kanal sağlayıcısı, deferrable constraint trigger + SERIALIZABLE, KMS silme planlaması geri alma, hukuk (kimlik doğrulama kaydı, imha).

## Etkilenen dosyalar ve tablolar (yazılmadı)
Belge: `docs/karar-kaydi.md` (K8/K15/K19 bayat son cümleler); takip T-30; ADR-002 (deferrable trigger notu); **ADR-007** (K10 kapalı listesine "imha iptal talebi açma"); `docs/api/openapi.yaml` (ilgili fazda).
Taslak migration (**yazılmadı**; ADR-006 sözlüğü 0017–0020, bu dosyada **0019**; tablo adları `0001_core.sql` ile doğrulanacak):
- `0019_approvals_recovery`: `approval_requests` (assertion, challenge, `op_digest`; yaşlandırma alanı yok), `identity_verifications` (belge/numara kolonu yok), `custodians` (**`approver_eligible_from`**, doğrulama bitişi), `custodian_identities`, **`notification_recipients`**, `erasure_cancel_requests`, `organizations.ceo_quorum_enforced_at`, CEO sayısı constraint trigger.
