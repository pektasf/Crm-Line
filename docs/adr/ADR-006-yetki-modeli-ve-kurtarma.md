# ADR-006: Çok kiracılı yetki modeli, CEO/Admin yetkilendirmesi, operatör erişimi ve kurtarma
Durum: Taslak, **üçüncü revizyon (2026-12-06; T-30 güvenlik bulguları, K19 sadeleştirme, K23, K24)**. `security` yeniden incelemesi ve insan onayı gerekli. Kod ve migration yazılmaz (kural 3, 5). Kaynak: `docs/karar-kaydi.md` K2, K13–K24; takip T-26..T-30; rapor v2.1 §13; `docs/inceleme/2026-12-06-adr-006-009-yeniden-inceleme.md`. Teknik mekanizma ADR-007'dedir; burada **kim neyi yapabilir** yazılıdır.

Etiketler: **[KARAR Kn]** ürün sahibi kararı. **[ÖNERİ]** onay bekler (sayılar pilotta ayarlanır). **[AÇIK]** varsayım yapılmaz. **[doğrulanacak]** resmî kaynakla teyit edilmemiş dış bilgi (kural 9). "Kapatıldı" ifadeleri **tasarım düzeyindedir**; migration/kodla doğrulanana kadar kapanmış sayılmaz.

## Revizyon notu
| Kaynak | Değişiklik (bölüm) | Durum |
|---|---|---|
| security K-1, K-2, Y-1 | Tenant dışı doğrulama, kişi başına tek onay, 7 gün yaşlandırma, tek-CEO'da yükseltmeler kapalı, kurtarma sonrası 72 saat kısıt, ayrı custodian kimliği, iki CEO'da dondurma muafiyeti (7d-f, 11b-d) | Tasarım; yöntem [AÇIK] |
| security Y-2, Y-3, K24-3 | Own-only + `auto`: "atama erişim devri olmaz" düzeltildi (1c-d); davet yalnızca yetkisiz hesap açar, kod tüm rollerde (4) | Kabul edilen risk / tasarım |
| security O-1, O-3, O-5, O-7, O-8, O-11 | Onay kanıtı (7d); bağlam öncesi arama (5e); break-glass (3e); `audit.view` (1a); KVKK sorumlusu (14); kötüye kullanım (4e) | Tasarım; hukuk |
| K19, K23 | `lead.triage`/`link.review` ve izgi'de onay kuyruğu **kaldırıldı** (9b); hat bağlama kişide (8) | Kararlı |
| Tutarlılık | Migration 0017–0020; widget atfı ADR-008 **B-6**; owner `source` sözlüğü | Düzeltildi |

## Bağlam
Çok kiracılı SaaS (K17): her şirket (tenant) ayrı alan, kullanıcılar davetle girer, roller şirket içinde atanır. Giden mesaj, içerik ve owner yetkiye bağlıdır (K15); yetkiyi yalnızca CEO/Admin verir, kimse devredemez. Riskler: CEO hesabı kaybı/ele geçirilmesi, **sahte ikinci CEO/kurtarma kişisiyle kontrolün atlatılması**, yetkinin dolaylı yollarla delinmesi, tenantlar arası sızıntı, operatörün içeriğe ulaşması, davetle hesap kaçırma.

## Karar

### 1. Yetki: erişim = izin ∩ kapsam ∩ tenant
a. İzinler: `chat.view`, `chat.send`, `chat.send_new` (13), `chat.assign_owner`, `content.view`, `content.view_restricted` (9d), `grant.manage`, `system.manage`, `member.invite` (4), `channel.link/manage/revoke` (8), `audit.view`, `data.export`, `data.erase`, `retention.manage`, `legal_hold.manage` (14). "Gönder" "gör"ü kapsamaz. **`audit.view` içerik çözmez:** audit satırı ve redakte metaveri görünür; gövde/medya (redakte edilmiş eski gövde dahil) yalnızca `content.view*` ve görüntüleme audit'iyle açılır. Kapsam: tenant (zorunlu, en dış), birim, ekip, hat, tek sohbet; isteğe bağlı bitiş.
b. Erişim: (i) rol izni, (ii) kapsam tavanında sohbet, (iii) "yalnızca sahibi olduklarım" kapsamında güncel owner, (iv) aynı tenant. **Owner olmak izin vermez**; `chat.view` olmayan rol owner yapılsa da erişemez. `packages/access` her istekte sunucuda hesaplar. Testler: rolsüz owner erişemez, tavan dışı atama erişim vermez, başka tenant hiçbir rolle açılmaz.
c. **El ile owner atama:** `chat.assign_owner` sahibi kendi kapsamında atar. Geniş kapsamlı alıcıda atama erişimi değiştirmez. **Own-only alıcıda atama görüş alanını alıcının kendi tavanı içinde genişletir** (tavan dışı sohbet görünmez); "atama erişim devri olmaz" own-only için **geçerli değildir**. **Kabul edilen risk [KARAR K24-3]:** her atama audit'e yazılır, kullanıcı başına günlük atama sınırı (S10), CEO/Admin uyarısı; aşım alarmdır.
d. **`auto` atama (K20):** Zoho owner değişince owner otomatik atanır; Zoho'daki olgunun kaydıdır, rol izni/tavanı aşılamaz. Geniş kapsamlı kullanıcıda erişim değişmez; izni olmayanda "erişimsiz owner" uyarısı CEO/Admin'e gider. **Own-only'de 1c ile aynı etki ve kabul edilen risk** (Zoho'da owner değiştirebilen biri görüş alanını tavan içinde kaydırır; ek önlem toplu değişim freni/alarmı). ADR-008 C-3 testlerinin (özellikle totolojik özellik testi) own-only için `access ⊆ tavan ∩ sahip olunanlar` biçiminde yeniden yazılması gerekir. `assigned_by NULL` yalnızca `source ∈ auto|user_left|escalation|zoho_sync|line_owner` ve audit `actor_type=system`; insan atamasında (`user`, `ui`) zorunlu (CHECK).
e. **Owner history (K20):** INSERT-only; güncel owner son satır; `source ∈ user|auto|zoho_sync|ui|line_owner|user_left|escalation` (ortak sözlük; şema ADR-008).

### 2. Tenant sınırı
a. Her kullanıcı, rol, grant, hat, sohbet, audit satırı tek tenanta aittir; hiçbir rol (CEO dahil) sınırı aşamaz. Roller tenant CEO/Admin'ince atanır; operatör tenant rolü atayamaz (K17).
b. **[ÖNERİ]** tenant başına ayrı hesap (`UNIQUE (organization_id, email)`, WebAuthn hesap bazlı). Global kimlik daha rahat ama etkiyi büyütür. Seçim [AÇIK] (S1).

### 3. Platform operatörü
a. Operatör rolleri (`platform.admin|support|security|recovery`) ayrı kimlik havuzunda, tenant üyesi değil, WebAuthn zorunlu; tenant izin tablosuna giremez (CHECK).
b. **Operatör müşteri içeriğini göremez [KARAR K17]**: `content.view`, `chat.*`, `grant.manage`, tenant rolü verme yok (ADR-007 K10). **Dürüst sınır:** dağıtan taraf teorik olarak kodla içeriğe ulaşabilir; tam engel yalnızca BYOK/HYOK [AÇIK, S6].
c. Operatör (kapalı liste): tenant yaşam döngüsü (kapatma yalnızca CEO talebi + 7d), altyapı bakımı, kill switch (yalnızca durdurur), meta veri/sayaç, bağımsız audit doğrulaması, **tenant dışı kimlik doğrulaması (7d), imha geri alma penceresi (14c)**. Bunlarda onaylayıcı sayılmaz.
d. **Destek erişimi:** CEO süreli (≤ 24 saat [ÖNERİ]) `support_grant` açar (ikinci CEO onayı; tek CEO ise 7e); yalnızca ayar/meta veri, **içerik asla**; tenant anında iptal eder; tenant zincirinde görünür.
e. **Break-glass:** yalnızca (a) tenant CEO hesabını kurtar (11c), (b) altyapı acil durumu; kapsam **izin izin listelidir** (ADR-007 K10). İçerik, sohbet, yetki verme, gönderme, dışa aktarma, **KMS politikası değişimi ve unwrap izni verme yasak**. Onaylayan custodian (7f), operatör yürütücü. İçerik için acil yol yok; yasal talepler tenanta yönlenir (S6).

### 4. Üyelik, davet, hesap kaçırma
a. **Davet yalnızca yetkisiz hesap açar [KARAR K24-4].** `member.invite` sahibi e-posta ile davet eder (Gmail dahil); davet rol/kapsam/grant/kanal izni **taşımaz**. Rol ve kapsam kabulden sonra yalnızca `grant.manage` ile (step-up; CEO/Admin rolü 7d) verilir; alt küme kuralı bu atamadadır (7a). Domain ile otomatik katılım yok.
b. Belirteç: ≥ 256 bit, DB'de özeti, tek kullanımlık, tenant+e-postaya bağlı, 72 saat [ÖNERİ], iptal edilebilir. **İkinci kanal kodu tüm rollerde zorunlu:** davet eden kodu telefon/yüz yüze iletir, kabulde sorulur; yanlış denemede davet kilitlenir. Kabulde e-posta doğrulanır, ilk WebAuthn kaydı yapılır (CEO/Admin için iki anahtar); rol verilene dek hesap yetkisizdir. Kabul, davet edene ve CEO'lara bildirilir.
c. Kaçırma önlemleri: parola ile giriş yok; CEO/Admin yalnızca e-postayla kurtarılmaz; e-posta değişimi step-up + yeni adres doğrulaması + eski adrese bildirim; `left` hesap yalnızca e-postayla açılmaz; takma adlar (`+`/nokta) ayrı sayılır, kopya uyarısı (ADR-007 K1).
d. **Kişi çıkarma:** hesap `left`; oturumlar iptal; owner'lar ekibe döner; bağladığı hatlar "sahipsiz" olur, CEO/Admin'e yeniden bağlama/iptal görevi; verdiği grant/davetler iptal.
e. **Kötüye kullanım:** tenant kaydı e-posta/alan doğrulaması ister, ilk CEO yetkisi doğrulama olmadan açılmaz (S1); davet e-postası **sabit şablon** (serbest metin/bağlantı yok); davet eden ve tenant başına **alıcı/gün sınırı** [ÖNERİ]; aşım ve sıçrama alarmı (ADR-007 K7).

### 5. Tenant izolasyonu
a. Her tabloda `organization_id`, bileşik FK; küresel UNIQUE'ler tenant/kanal kapsamına: `users (organization_id, email)`, `(organization_id, zoho_user_id)`, `channels (organization_id, phone_e164)`, mesaj `(channel_id, channel_message_id)`.
b. RLS: `BYPASSRLS` yok, `FORCE ROW LEVEL SECURITY`, bağlam `SET LOCAL`, bağlamsız sorgu boş; havuz sızması test edilir; worker, kuyruk, önbellek, nesne yolu, log tenant taşır.
c. **`izgi_app` daraltma (K-3):** geniş UPDATE yeni migration ile kalkar; `users`, rol/izin, `chat_grants`, `channels`, MFA alanları yalnızca dar roller/SECURITY DEFINER ile değişir (ADR-007 K0). Test: izgi_app role_assignments'a yazamaz, MFA'yı kapatamaz.
d. CI çapraz tenant testleri: her uç noktada IDOR reddi, her kuyruk işinde tenant bağlamı.
e. **Bağlam öncesi aramalar (O-3):** giriş e-postası, davet belirteci, `widget_install_id`, Zoho bildirim bağlantı kimliği, webhook `phone_number_id` yalnızca ADR-007 K0'daki dar, tek anahtarlı SECURITY DEFINER fonksiyonlarla yapılır; `organization_id` ve eşlenen kimlikten fazlasını döndürmez; imza sırrı bağlantı/tenant başınadır. `izgi_app`'e geniş okuma verilmez.

### 6. Devretme yok; handover ve `chat_grants`
a. **Devretme yok [KARAR K15]:** "grant option" yok; `grant.manage` yalnızca CEO/Admin'de. K23 `channel.link` kişiye verilmesi devretme değildir: kişi başkasına veremez.
b. `chat_grants` yazımı yalnızca `grant.manage`, `granted_by` oturum kullanıcısı, step-up, dar kimlikten. DB CHECK: `special`/`audit` ≤ 30 gün, `handover` ≤ 72 saat [ÖNERİ]; iptal olay tablosuna yazılır.
c. Handover (K2, VARSAYIM, T-15): yalnızca önceki owner'a, `read`/`reply`, ≤ 72 saat; kim oluşturur [AÇIK] (S5).

### 7. CEO/Admin ayrımı, onaylar (K21, K24)
a. Admin tavanı CEO'since daraltılır [KARAR K21]; Admin kendi tavanını genişletemez; **alt küme kuralı**: kimse kendi etkin izin/kapsamı dışında veremez. Admin CEO hesabına ve başka Admin'in tavanına dokunamaz. CEO/Admin rolünü yalnızca CEO verir/alır.
b. Varsayılan Admin tavanı [ÖNERİ]: `chat.view`, `chat.assign_owner`, `member.invite`, kendi birim/ekibinde `grant.manage` (yalnızca `agent`/`team_lead`). `content.view`, `system.manage`, `channel.*`, `audit.view`, `data.*` yok.
c. CEO yetkileri listelidir (kodda "CEO ise ver" yasak): `chat.view`, `content.view`, `chat.assign_owner`, `grant.manage`, `system.manage`, `member.invite`, `channel.*`. `chat.send`, `chat.send_new`, `content.view_restricted`, `audit.view`, `data.*`, `retention.manage`, `legal_hold.manage` örtük değil; CEO kendine verirse 7d. Kendi eylem kaydını okuması [AÇIK] (S7).
d. **Onaylar.** CEO'nun kendine izin vermesi; CEO/Admin rolü verme/alma; `grant.manage`/`system.manage` verme; CEO MFA sıfırlama/ekleme; Admin tavanı genişletme; alarm/çapa ayarı; destek erişimi; `chat.send_new`/`content.view_restricted`/`data.*` açma; imha/hold/dışa aktarma; tenant kapatma: başlatandan farklı, aktif, WebAuthn'li, dondurulmamış, **yaşlanmış** bir CEO onayı ve iki tarafta step-up olmadan uygulanmaz.
   - **Kanıt (O-1):** `approval_requests` istekçi, onaylayan, zaman, gerekçe, işlem kimliği ile **WebAuthn assertion + challenge + işlem özeti hash'ini** (`op_digest`) tutar; challenge `op_digest`'e bağlıdır (onay başka işleme taşınamaz). İmzalı kanıt tenant `authz` zincirine ve çapaya girer (ADR-007 K6). 24 saatte onaylanmazsa düşer.
   - **Kişi başına tek onay [KARAR K24]:** bir işlemde aynı kişi bir kez sayılır; tekillik WebAuthn kimlik bilgisi (`UNIQUE`, tek hesapta), tenant dışı doğrulama kaydı ve e-posta alan adıyla sağlanır (aynı alan adından iki hesap tek onay; ortak posta alan adlarında kimlik kaydı esas). Yorum [AÇIK] (S2).
   - **Yaşlandırma [KARAR K24]:** yeni CEO ve yeni kurtarma kişisi 7 gün onaylayıcı sayılmaz (`approver_eligible_from`); yalnızca bildirim alır.
   - **Tenant dışı doğrulama [KARAR K24]:** ikinci CEO ve kurtarma kişisinin kimliği/yetkisi tenant hesabından bağımsız doğrulanır (şirket belgesi/sözleşme + kişi kimliği, iki farklı operatör kimliğince teyit); `identity_verifications` yalnızca meta veri tutar. Doğrulanmayan hesap onaylayıcı olamaz. Yöntem [AÇIK] (S2).
e. **Tek CEO (kurulum):** ikinci aktif, yaşlanmış CEO yoksa: (i) `content.view_restricted` ve `chat.send_new` **kapalı, 7d ile bile açılamaz**; (ii) 7d işlemleri custodian M-of-N onayı + bekleme (24 saat [ÖNERİ]) + dış kanal bildirimiyle; alarm. İkinci aktif CEO pilot/canlı öncesi **kapı koşuludur**.
f. **Kurtarma kişileri (custodian) [KARAR K21, K24]:** tenantın tanımladığı, birbirinden farklı, CEO olmayan kişiler; en az biri CEO hattı dışında. N=3, M=2 [ÖNERİ]; kişiler [AÇIK] (S2). Her biri tenant dışı doğrulanmış ve **ayrı tenant-dışı WebAuthn kimliğiyle** (`custodian_identities`; tenant hesabı/operatör rolü değil) onaylar; bildirimler tenantın kontrol ettiği kanala değil **bağımsız kanala** gider. Onaylar 7d kanıtıyla audit'e. Operatör custodian olamaz.

### 8. Hat yetkileri (K23; mekanizma ADR-007 K4)
a. `channel.link`, `channel.manage`, `channel.revoke` ayrıdır; varsayılan CEO, Admin'e CEO tavanıyla. **K23:** yönetici izin verirse **kişi kendi hattını** QR ile bağlar, Zoho bağlantısını kurar; `channel.link` kişiye (kendi bağladığı hat kapsamında) verilir, devretme yok (6a), **step-up MFA** şart. Hat sahibi = bağlayan.
b. Bağlama: step-up (WebAuthn, tek işleme özel) + aydınlatma kaydı (9c) + tek kullanımlık kısa ömürlü eşleştirme; olay CEO'lara bildirilir. İkinci kişi onayı ana hatta zorunlu [ÖNERİ] (S3).
c. İptal bağımsız: `channel.revoke` sahibi (ve kendi hattını bağlayan) anında iptal eder. Kill switch: `channel.revoke`/`manage` ve platform hattı durdurur; durduran yeniden başlatamaz.

### 9. Eşleşmesiz trafik, filtre/gizleme (K14, K18, K19, K24)
a. Politika denetim değildir [KARAR K14/K18]: hat olduğu gibi yansır (gruplar dahil), kalıcı saklanır; eşleşmesiz sohbet de `chat.view` + kapsamdan geçer.
b. **izgi'de CRM onay kuyruğu yok [KARAR K19]:** kaydı olmayan numara akışı ve karar Zoho'da yürür; `lead.triage` ve `link.review` **kaldırıldı**. Grup ve geçmiş sohbet kayıt açmaz (K24-1); birleştirmede `chat_id` değişmez (ADR-008).
c. **Aydınlatma önkoşulu (K14):** hat bağlayan kişinin aydınlatma/onay kaydı (sürüm, zaman) yoksa `channel.link` reddedilir; yazılı onay tek başına dayanak sayılmaz, hukuk teyidi gerekir.
d. **Filtre/gizleme:** sohbet, hat sahibi veya CEO/Admin'ce "kısıtlı" işaretlenir; normal rollere kapanır, `content.view_restricted` sahibine (varsayılan CEO; gerekçe + audit + ikinci CEO bildirimi) açık. **Silinmez** (K18); işaretleme audit'e; varlığı/meta veriyi gizlemez; toplu işaretleme alarm. Tek-CEO'da kapalı (7e). Kim işaretler [AÇIK] (S4).

### 10. MFA ve kimlik doğrulama (K21)
a. CEO/Admin için WebAuthn zorunlu; TOTP yedek bile değil; en az iki anahtar, tek anahtarlı hesap yetki kullanamaz. Diğer rollerde WebAuthn tercih, TOTP kabul.
b. Kayıp: yedek anahtarla yeni anahtar; yoksa CEO için 11b-c, Admin için CEO onayı. Faktör ekleme/sıfırlama yetki olayıdır (step-up + audit + eski kanala bildirim). WebAuthn desteği/tedariki [doğrulanacak].
c. Oturum iptali: rol/kapsam/grant değişimi, `left`, askı, MFA sıfırlama, dondurma, break-glass sonrası anında (`token_version`). Süreler [ÖNERİ]: CEO/Admin boşta 15 dk, mutlak 8 saat; diğerleri 30 dk/12 saat; step-up 5 dk; widget ≤ 15 dk.

### 11. Değişmezler, kurtarma, widget
a. **Değişmez: aktif, WebAuthn'li, dondurulmamış, yaşlanmış CEO ≥ 2 (kurulum sonrası).** CHECK yetmez (write skew): (i) CEO sayısını azaltabilecek işlem `organizations` satırını `FOR UPDATE` kilitler, SERIALIZABLE çalışır; (ii) `DEFERRABLE INITIALLY DEFERRED` constraint trigger commit'te doğrular (ADR-002 §5 ile çelişmez; ADR-002'ye not); (iii) zamanlanmış sayım, <2 alarm. Operatör/Admin son CEO'yu silemez. **Tek istisna 11d.** Kurulumda (`ceo_quorum_enforced_at` boş) tek CEO'nun çıkarılması yalnızca M-of-N + bekleme; ikinci CEO eklenince değişmez zorunlu ve geri alınamaz.
b. **Normal kurtarma:** faktör kaybında kalan CEO'lardan en az ikisinin (iki CEO varsa kalan CEO + bir custodian) onayı + 72 saat bekleme [ÖNERİ]; eski cihaz, e-posta ve **bağımsız kanala** bildirim; tüm CEO'lar ve kurtarılan kişi **veto** edebilir; eski oturumlar iptal. **Kurtarma dolaylı içerik erişimidir [KARAR K24]:** yeni/kurtarılmış CEO hesabında **72 saat** `content.view*`, `data.export`, `chat.send*`, `grant.manage`, `system.manage` kapalı.
c. **Acil durum (tüm CEO'lar erişilemez):** custodian M-of-N (yaşlanmış, tenant dışı doğrulanmış) + operatör yürütmesi (3e). Oturum ≤ 1 saat, yalnızca "CEO hesabını kurtar"; tüm kanallara alarm; kurtarılan hesap 11b'nin 72 saat kısıtında; sonunda kimlik bilgileri ve paylar yenilenir. Kod/pay depoya/ajanlara verilmez (kural 7, 8).
d. **Dondurma:** bir CEO diğerini dondurabilir; (i) tüm CEO'lara, dondurulana ve custodian'lara bağımsız kanaldan bildirim; (ii) **24 saatte** dondurandan farklı bir onaylayıcı (başka yaşlanmış CEO; yoksa custodian M-of-N) onaylamazsa düşer; (iii) kaldırma iki onaylayıcı; (iv) 30 günde ≤ 2; (v) dondurulan sayıya girmez. **İki CEO'lu tenantta şüpheli CEO'yu dondurmak 11a'dan muaftır** (sayı geçici 1; aksi hâlde ele geçirilmiş CEO dondurulamaz); tenant bu sürede tek-CEO kısıtına girer (7e), alarm.
e. **Widget (T-28d, Y-6):** salt okunur, step-up yok. **`content.view` yalnızca aynı tenant/kullanıcı için WebAuthn'li canlı `panel` oturumuna cihaz bağıyla bağlı belirtecte ve Zoho kimlik kanıtı sunucuda doğrulandıktan sonra** verilir; kanıt biçimi [doğrulanacak] iken **widget'ta içerik kapalı**, yalnızca meta (ADR-008 **B-6**). `zoho_user_id` eşlemesini yalnızca CEO (veya `grant.manage` + step-up Admin), tenant içinde tekil, CEO'lara bildirimle yapar.

### 12. Yetki kararı ve denetim
Karar platformda verilir (`packages/access`, kural 4); Zoho yalnızca kimlik eşler, izin üretmez. Yetki, onay (imzalı kanıtla), davet, giriş/MFA, içerik görüntüleme, gönderme, owner değişimi, hat, operatör/destek/break-glass, dışa aktarma/imha ve reddedilenler tenant zincirine yazılır (ADR-007 K6).

### 13. Giden mesaj ve TOCTOU
a. `chat.send` yalnızca mevcut sohbete yanıt (K16). Yeni numaraya ilk mesaj `chat.send_new`; varsayılan hiçbir rolde yok, açma 7d, tek-CEO'da kapalı; başlangıçta kapalı [ÖNERİ] (S8).
b. İletme anında yetki yeniden hesaplanır (aktif, grant, `token_version`, kapsam, hat); düştüyse `failed(authz_revoked)`. Hız sınırı/kill switch yetkiden bağımsız (ADR-007 K4).

### 14. Veri hakları, KVKK sorumlusu (O-8)
a. `data.export`, `data.erase` (imha talebi/onayı), `retention.manage`, `legal_hold.manage` ayrı izinlerdir; hiçbiri `content.view` vermez, CEO'da örtük yok; `grant.manage` + 7d ile verilir.
b. **"KVKK sorumlusu" tenant rolü:** `data.export`, `data.erase`, `retention.manage`, `legal_hold.manage`, `audit.view`; içerik görme/gönderme yok. Rolü CEO verir (7d); kişi tenant dışı doğrulanmış, CEO ile aynı kişi değil. Hukuki sorumluluk tenantta, platform veri işleyen.
c. **İmha (crypto-shredding, ADR-009 C):** KVKK sorumlusu talep açar, CEO onaylar (7d); ardından **tenant dışı 7 gün bekleme**: bağımsız kanala bildirim ve **operatör geri alma penceresi** (operatör yalnızca imhayı durdurur/anahtar silme planlamasını iptal eder; başlatamaz, onaylayamaz; müdahale tenant zincirinde). Sonra silme planlanır; kesin silme geri alınamaz. Legal hold imhayı durdurur (ADR-009 C-4). Tenant kapatma imhası aynıdır.
d. **Dışa aktarma:** `data.export` + ikinci kişi onayı + gerekçe; çıktı imzalı, süreli (ADR-007 K5); tek-CEO'da ve kurtarma sonrası 72 saatte kapalı.

## Alternatifler
DB-per-tenant (işletme ağır; RLS + tenant KEK seçildi); global kimlik [AÇIK]. Reddedilenler: operatöre içerik break-glass'ı, yetkiyi Zoho'dan türetmek, operatörü onaylayıcı yapmak, davetle rol taşımak, izgi'de CRM onay kuyruğu.

## Riskler (yeni açıklar dahil)
- Hukuk (K7, K14, K18): geniş erişim, çalışan izleme, kalıcı saklama; 9d delil gizlemede kötüye kullanılabilir.
- **Tenant dışı doğrulamada operatör güven noktasıdır** (sahte doğrulama, sosyal mühendislik); iki operatör ve tenant zinciri azaltır. Yöntem seçilmeden eşik güvenilir değildir.
- **Yaşlandırma iki yönlü:** saldırgana bekleme süresi verir, meşru acil onarımı 7 gün geciktirir; sahte onaylayıcı eklemek kurtarmayı oyalama (DoS) aracı olabilir.
- **Custodian havuzu yüksek değerli hedef** (bir kişi çok tenantta custodian olabilir); ayrı inceleme. Alan adı tekilliği ortak posta alan adlarında işlemez.
- **Dondurma muafiyeti** kötüye kullanılabilir (telafi: 24 saat onay, 30 günde ≤ 2, bildirim); custodian gecikirse 24 saat tek-CEO kısıtı.
- Own-only kayması (1c-d) kabul edilmiştir; sınır düşükse operasyonu, yüksekse korumayı bozar.
- **Operatör geri alma penceresi** meşru imhayı geciktirebilir (KVKK süreleri); hukuk teyidi. KVKK sorumlusu `data.export` ile içerik çıkarabilir: ikinci onay, imzalı çıktı, alarm.
- İki CEO/custodian iş birliği ve operatörün dağıtım yetkisi önlenemez (3b).

## Açık sorular (ürün sahibi; varsayım yapılmaz)
- **S1** Üye modeli (tenant başına hesap öneri / global); tenant kaydı ve ilk CEO doğrulaması (self-servis mi, operatör teyidiyle mi).
- **S2** Tenant dışı doğrulama yöntemi/sağlayıcısı; custodian N/M (öneri 3/2), kişiler, 72 saat; "WebAuthn + alan adı tekilliği" yorumu.
- **S3** `channel.link` ikinci kişi onayı kapsamı; eşleştirme TTL. **S4** "Kısıtlı" işareti kimde; `content.view_restricted` kimde. **S5** Handover (K2/T-15) kimde.
- **S6** Yasal talep için platform içerik yolu (öneri yok); BYOK/HYOK. **S7** CEO kendi eylem audit'ini okuyabilsin mi. **S8** `chat.send_new` başlangıçta kapalı mı; Admin tavanı (7b).
- **S9** KVKK sorumlusu ataması/kimlik şartı; imha 7 gün bekleme ve operatör geri alma penceresinin hukuki uygunluğu. **S10** Kullanıcı başına günlük owner atama sınırı değeri.
- **Doğrulanacak:** WebAuthn/FIDO2 tedarik, dış kanal bildirim, deferrable constraint trigger + SERIALIZABLE, RLS + havuz, KMS silme planlaması geri alma, hukuk (veri işleyen, aydınlatma, imha).

## Etkilenen dosyalar ve tablolar (yazılmadı)
Belge: karar-kaydi (K8/K15 bayat son cümleler), takip T-30, ADR-002, ADR-007..010 (ADR-008 C-3 testleri; ADR-009 C-2 "`audit.view` ile eski gövde" ifadesi 1a ile çelişir); `docs/api/openapi.yaml` (ilgili fazda).
Taslak migration (**yazılmadı**; ortak sözlük: ADR-008 0005–0011, ADR-009 0012–0016, **ADR-006 0017–0020**, ADR-007 0021–0025, ADR-010 0026–0031):
- `0017_authz_permissions`: `roles` CHECK (`ceo`, `admin`, `kvkk_officer`); izin tabloları (`lead.triage`/`link.review` yok), `admin_ceilings`; `assigned_by` kuralı; `chat_grants` CHECK; günlük atama sayacı.
- `0018_mfa_sessions`: `mfa_factors` (credential `UNIQUE`), `sessions` (`token_version`), `users.status` `frozen`.
- `0019_approvals_recovery`: `approval_requests` (assertion, challenge, `op_digest`, `approver_eligible_from`), `identity_verifications`, `custodians`, `custodian_identities`, `organizations.ceo_quorum_enforced_at`, CEO sayısı constraint trigger.
- `0020_tenant_membership`: `invitations` (rol/kapsam kolonu yok), tenant tekilliği, RLS, `platform_operators`, `support_grants`, `employee_notice_acks`, kısıtlı sohbet işareti.
