# ADR-006: Çok kiracılı yetki modeli (çekirdek): izin sözlüğü, roller, takım/kapsam, tenant sınırı, davet, MFA, hat, giden mesaj
Durum: Taslak, **beşinci revizyon (2026-12-06; K27 eklendi; dördüncü revizyon: security 2. tur N-1, N-6, N-9, N-11, N-12, N-13, N-17; K25, K26)**; **2026-12-06'da ikiye bölündü (taşıma, anlam değişmedi)**. `security` yeniden incelemesi ve insan onayı gerekli. Kod ve migration yazılmaz (kural 3, 5). Kaynak: `docs/karar-kaydi.md` K2, K13–K27; takip T-26..T-30; rapor v2.1 §13; `docs/inceleme/2026-12-06-adr-006-009-yeniden-inceleme.md`. Teknik mekanizma ADR-007'dedir; burada **kim neyi yapabilir** yazılıdır. **İzin sözlüğü (1a) esastır; ADR-007/008/009/010 buna atıf yapar, kendi izin adı türetmez.**

**Bölünme ve atıf kuralı:** Kurtarma/onay/custodian/break-glass/imha kısmı **ADR-006a**'dadır (`ADR-006a-kurtarma-custodian-ve-break-glass.md`). Bölüm numaraları iki dosyada ortaktır ve değişmemiştir: **§3, §7d–7g, §11a–11e, §14c → ADR-006a**; diğer tüm bölümler bu dosyadadır. Bu dosyada "006a 7d" biçimindeki atıf 006a'yı, öneksiz atıf bu dosyayı gösterir. Eski-yeni eşleme tablosu 006a'nın başındadır.

Etiketler: **[KARAR Kn]** ürün sahibi kararı. **[ÖNERİ]** onay bekler (sayılar pilotta ayarlanır). **[AÇIK]** varsayım yapılmaz. **[doğrulanacak]** resmî kaynakla teyit edilmemiş dış bilgi (kural 9). "Kapatıldı" ifadeleri **tasarım düzeyindedir**; migration/kodla doğrulanana kadar kapanmış sayılmaz.

## Revizyon notu (bu dosyayı ilgilendirenler; kurtarma/onay satırları 006a'da)
| Kaynak | Değişiklik (bölüm) | Durum |
|---|---|---|
| N-11, K26-2 | Giriş (tenant, e-posta) çiftiyle, tenant slug; e-posta tek başına arama yok (2b, 5e) | Tasarım |
| N-12 | İzin sözlüğü tek yerde (1a); `data.erase.approve`; `content.view_*` tanımı; atama sınırı aşımı (1c); Lead sınırı 7d | Tasarım |
| N-13 | `channel.link` WebAuthn şartı, Admin tavanında `channel.*` yok, `roles` CHECK kapsamı, tenant kaydı/ad onayı (4e, 7b, 8a) | Tasarım |
| N-17 | Bayat atıflar (13b, ADR-009 C-8, ADR-008 C-3), Etkilenen dosyalar | Düzeltildi |
| K27 | Sabit sistem rolleri, S11 kapandı (14b); takım/kapsam modeli (1f); `channel.revoke` TOTP kabulü (8a); 72 saat bekleme ve yıllık yenileme onayı (006a'da) | Tasarım |
| Bölme | ADR-006 → ADR-006 (çekirdek) + ADR-006a (kurtarma); numaralar korundu, atıflar önekli | Taşıma |

## Bağlam
Çok kiracılı SaaS (K17): her şirket (tenant) ayrı alan, kullanıcılar davetle girer, roller şirket içinde atanır. Giden mesaj, içerik ve owner yetkiye bağlıdır (K15); yetkiyi yalnızca CEO/Admin verir, kimse devredemez. Riskler: CEO hesabı kaybı/ele geçirilmesi, **sahte ikinci CEO/kurtarma kişisiyle kontrolün atlatılması**, bildirim kanalının tenant kontrolünde olması, yetkinin dolaylı yollarla delinmesi, tenantlar arası sızıntı, operatörün içeriğe ulaşması, davetle hesap kaçırma.

## Karar

### 1. Yetki: erişim = izin ∩ kapsam ∩ tenant
a. **İzin sözlüğü (esas):** `chat.view`, `chat.send`, `chat.send_new` (13), `chat.assign_owner`, `content.view`, `content.view_restricted`, `content.view_redacted`, `grant.manage`, `system.manage`, `member.invite` (4), `channel.link/manage/revoke` (8), `audit.view`, `data.export`, `data.erase` (imha talebi), `data.erase.approve` (CEO onayı), `retention.manage`, `legal_hold.manage` (14). ADR-009 `erasure.request/approve` adlarını bırakıp bu adlara atıf yapacaktır. "Gönder" "gör"ü kapsamaz. **İçerik izinleri tek tanım, eklemelidir:** `content.view` normal gövde; `content.view_restricted` **kısıtlı işaretli sohbetin** (9d) gövdesi/medyası, yani sohbet ekseni; `content.view_redacted` **redakte edilmiş mesajın maskelenmiş orijinal gövdesi** (ADR-009 C-2, `message_revisions`), yani mesaj ekseni. Biri diğerini vermez, hiçbiri `content.view` yerine geçmez; ikisi de step-up + audit ister, CEO'da örtük yok, tek-CEO'da ve kurtarma sonrası 72 saatte kapalı (006a 7e, 11b; tek-CEO'da `content.view_redacted` kapalı [KARAR K27]). **`audit.view` içerik çözmez:** audit satırı ve redakte metaveri görünür; gövde/medya (redakte eski gövde dahil) yalnızca `content.view*` ve görüntüleme audit'iyle açılır. Kapsam: tenant (zorunlu), birim, ekip, hat, tek sohbet; isteğe bağlı bitiş.
b. Erişim: (i) rol izni, (ii) kapsam tavanında sohbet, (iii) "yalnızca sahibi olduklarım" kapsamında güncel owner, (iv) aynı tenant. **Owner olmak izin vermez**; `chat.view` olmayan rol owner yapılsa da erişemez. `packages/access` her istekte sunucuda hesaplar. Testler: rolsüz owner erişemez, tavan dışı atama erişim vermez, başka tenant hiçbir rolle açılmaz.
c. **El ile owner atama:** `chat.assign_owner` sahibi kendi kapsamında atar. Geniş kapsamlı alıcıda atama erişimi değiştirmez. **Own-only alıcıda atama görüş alanını alıcının tavanı içinde genişletir** (tavan dışı görünmez); "atama erişim devri olmaz" own-only için geçerli değildir. **Kabul edilen risk [KARAR K24-3]:** her atama audit'e yazılır, CEO/Admin uyarısı gider, kullanıcı başına **günlük atama sınırı** (S10) vardır. **Sınır aşımı (ADR-008 C-3 ile hizalı):** aşan atama **uygulanmaz**; bekletilir, CEO/Admin'e alarm gider, sınır penceresi yenilenene veya sınırı CEO/Admin yükseltene dek (006a 7d) uygulanmaz. "Aşım yalnızca alarmdır" ifadesi geçersizdir.
d. **`auto` atama (K20):** Zoho owner değişince owner otomatik atanır; Zoho'daki olgunun kaydıdır, rol izni/tavanı aşılamaz. Geniş kapsamlıda erişim değişmez; izni olmayanda "erişimsiz owner" uyarısı CEO/Admin'e gider. **Own-only'de 1c ile aynı etki ve risk** (ek önlem: toplu değişim freni/alarmı; sınır aşımı davranışı ADR-008 C-3'te). ADR-008 C-3 testleri own-only için `access ⊆ tavan ∩ sahip olunanlar` biçiminde yazılır. `assigned_by NULL` yalnızca `source ∈ auto|user_left|escalation|zoho_sync|line_owner` ve audit `actor_type=system`; insan atamasında (`user`, `ui`) zorunlu (CHECK).
e. **Owner history (K20):** INSERT-only; güncel owner son satır; `source ∈ user|auto|zoho_sync|ui|line_owner|user_left|escalation` (ortak sözlük; şema ADR-008).
f. **Takımlar ve kapsam [KARAR K27]:** CEO/Admin (devretme yok, 6a) kişinin rolünü değiştirir (takım lideri yap / danışmana indir; CEO/Admin rolünü yalnızca CEO, 7a) ve **takım (grup) oluşturur**; her takım için takım liderinin göreceği **hat, sohbet ve etiket kapsamını** belirler. Takım lideri rol atayamaz, kendi takım kapsamı dışını göremez, devredemez. Tablolar (taslak, 0017): `teams` (`organization_id`, ad), `team_members` (takım, kullanıcı, `lead|member`, başlangıç/bitiş; tarihçeli), `team_scopes` (takım, tür `line|chat|label`, hedef kimliği); üçü de yalnızca `grant.manage` + step-up ile yazılır, yazım Admin tavanıyla (7b) sınırlıdır; bileşik FK + RLS (5a-b). **İlişki:** takım kapsamı 1b (ii)'deki "kapsam tavanı"nın kaynağıdır; erişim yine `izin ∩ kapsam ∩ tenant`: takım kapsamı izin vermez, üyenin rol iznini yalnızca sınırlar; izni olmayan rol takım kapsamıyla erişemez. Etiket kapsamı yalnızca sohbet görünürlüğünü belirler, içerik izinlerini (1a) vermez. **Takım değişimi:** üyelik/kapsam değişince erişim bir sonraki istekte yeniden hesaplanır (oturum iptali 10c); **açık sohbetlerin görünürlüğü yeni kapsama göre düşer veya açılır**; owner geçmişi (1e) ve audit değişmez; kişi yeni kapsam dışına çıktıysa sohbetin owner'lığı kalır ve 1d'deki "erişimsiz owner" uyarısı CEO/Admin'e gider. Kapsam/üyelik değişimi audit'e yazılır. Kişi çıkarılırsa owner'lar 4d'deki gibi ekibe döner.

### 2. Tenant sınırı ve giriş
a. Her kullanıcı, rol, grant, hat, sohbet, audit satırı tek tenanta aittir; hiçbir rol (CEO dahil) sınırı aşamaz. Roller tenant CEO/Admin'ince atanır; operatör tenant rolü atayamaz (K17).
b. **Hesap modeli [KARAR K26-2]:** tenant başına ayrı hesap, `UNIQUE (organization_id, email)`, WebAuthn kimlik bilgisi hesap/tenant bazlı; global kimlik yok. **Giriş (tenant, e-posta) çiftiyle:** her şirketin kendi adresi (alt alan/slug) vardır; tenant adresten çözülür, e-posta yalnızca o tenant içinde aranır. **E-posta tek başına aranmaz;** "bu e-posta hangi şirketlerde" bilgisi sızmaz (yanıt/süre kayıtlı olsun olmasın aynı). S1'in üye modeli kısmı bununla kapandı; kayıt doğrulaması 4e.

### 3. Platform operatörü
**Tamamı ADR-006a §3'e taşındı** (3a–3e harfleri aynı: operatör rolleri, içerik yasağı, kapalı liste, destek erişimi, break-glass).

### 4. Üyelik, davet, hesap kaçırma
a. **Davet yalnızca yetkisiz hesap açar [KARAR K24-4].** `member.invite` sahibi e-posta ile davet eder (Gmail dahil); davet rol/kapsam/grant/kanal izni **taşımaz**. Rol ve kapsam kabulden sonra yalnızca `grant.manage` ile (step-up; CEO/Admin rolü 006a 7d) verilir; alt küme kuralı bu atamadadır (7a). Domain ile otomatik katılım yok.
b. Belirteç: ≥ 256 bit, DB'de özeti, tek kullanımlık, tenant+e-postaya bağlı, 72 saat [ÖNERİ], iptal edilebilir. **İkinci kanal kodu tüm rollerde zorunlu:** davet eden kodu telefon/yüz yüze iletir, kabulde sorulur; yanlış denemede davet kilitlenir. Kabulde e-posta doğrulanır, ilk WebAuthn kaydı yapılır (CEO/Admin için iki anahtar); rol verilene dek hesap yetkisizdir. Kabul, davet edene ve CEO'lara bildirilir.
c. Kaçırma önlemleri: parola ile giriş yok; CEO/Admin yalnızca e-postayla kurtarılmaz; e-posta değişimi step-up + yeni adres doğrulaması + eski adrese bildirim; `left` hesap yalnızca e-postayla açılmaz; takma adlar (`+`/nokta) ayrı sayılır, kopya uyarısı (ADR-007 K1).
d. **Kişi çıkarma:** hesap `left`; oturumlar iptal; owner'lar ekibe döner; bağladığı hatlar "sahipsiz" olur, CEO/Admin'e yeniden bağlama/iptal görevi; verdiği grant/davetler iptal. CEO çıkarma ayrı prosedürdür (006a 11e).
e. **Kötüye kullanım, tenant kaydı (N-13, O-11):** tenant kaydı e-posta/alan doğrulaması **ve platform operatörü teyidi** ister; **ilk CEO yetkisi operatör teyidi ve tenant dışı doğrulama (006a 7d, 7g) olmadan açılmaz** [ÖNERİ; self-servis mi S1]. **Şirket adı serbest metin marka taklidine açıktır:** görünen ad (arayüz, davet, bildirim) **operatör onaylıdır**; onaysız tenantta yalnızca sabit tenant kimliği/slug görünür; slug ayrılmış/benzer ad kontrolünden geçer. Davet e-postası **sabit şablon** (serbest metin/bağlantı yok); davet eden ve tenant başına **alıcı/gün sınırı** [ÖNERİ]; aşım ve sıçrama alarmı (ADR-007 K7).

### 5. Tenant izolasyonu
a. Her tabloda `organization_id`, bileşik FK; küresel UNIQUE'ler tenant/kanal kapsamına: `users (organization_id, email)`, `(organization_id, zoho_user_id)`, `channels (organization_id, phone_e164)`, mesaj `(channel_id, channel_message_id)`; slug küresel tekildir.
b. RLS: `BYPASSRLS` yok, `FORCE ROW LEVEL SECURITY`, bağlam `SET LOCAL`, bağlamsız sorgu boş; havuz sızması test edilir; worker, kuyruk, önbellek, nesne yolu, log tenant taşır.
c. **`izgi_app` daraltma (K-3):** geniş UPDATE yeni migration ile kalkar; `users`, rol/izin, `chat_grants`, `channels`, MFA alanları yalnızca dar roller/SECURITY DEFINER ile değişir (ADR-007 K0). Test: izgi_app role_assignments'a yazamaz, MFA'yı kapatamaz.
d. CI çapraz tenant testleri: her uç noktada IDOR reddi, her kuyruk işinde tenant bağlamı.
e. **Bağlam öncesi aramalar (O-3, N-11):** **tenant slug → `organization_id`**, davet belirteci, `widget_install_id`, Zoho bildirim bağlantı kimliği, webhook `phone_number_id` yalnızca ADR-007 K0'daki dar, tek anahtarlı SECURITY DEFINER fonksiyonlarla yapılır; `organization_id` ve eşlenen kimlikten fazlasını döndürmez; imza sırrı bağlantı/tenant başınadır. **E-postadan tenant bulan fonksiyon yoktur.** `izgi_app`'e geniş okuma verilmez.

### 6. Devretme yok; handover ve `chat_grants`
a. **Devretme yok [KARAR K15]:** "grant option" yok; `grant.manage` yalnızca CEO/Admin'de. K23 `channel.link` kişiye verilmesi devretme değildir: kişi başkasına veremez.
b. `chat_grants` yazımı yalnızca `grant.manage`, `granted_by` oturum kullanıcısı, step-up, dar kimlikten. DB CHECK: `special`/`audit` ≤ 30 gün, `handover` ≤ 72 saat [ÖNERİ]; iptal olay tablosuna yazılır.
c. Handover (K2, VARSAYIM, T-15): yalnızca önceki owner'a, `read`/`reply`, ≤ 72 saat; kim oluşturur [AÇIK] (S5).

### 7. CEO/Admin ayrımı (7a–7c bu dosyada; onaylar, tek CEO, custodian, bildirim kanalı 7d–7g → ADR-006a)
a. Admin tavanı CEO'since daraltılır [KARAR K21]; Admin kendi tavanını genişletemez; **alt küme kuralı**: kimse kendi etkin izin/kapsamı dışında veremez. Admin CEO hesabına ve başka Admin'in tavanına dokunamaz. CEO/Admin rolünü yalnızca CEO verir/alır.
b. Varsayılan Admin tavanı [ÖNERİ]: `chat.view`, `chat.assign_owner`, `member.invite`, kendi birim/ekibinde `grant.manage` (yalnızca `agent`/`team_lead`). **`channel.*` (link/manage/revoke), `content.view*`, `system.manage`, `audit.view`, `data.*`, `retention.manage`, `legal_hold.manage` yok.** Alt küme kuralı gereği Admin `channel.link` veremez; CEO verir (8a).
c. CEO yetkileri listelidir (kodda "CEO ise ver" yasak): `chat.view`, `content.view`, `chat.assign_owner`, `grant.manage`, `system.manage`, `member.invite`, `channel.*`. `chat.send`, `chat.send_new`, `content.view_restricted`, `content.view_redacted`, `audit.view`, `data.*` (`data.erase.approve` dahil, 006a 14c), `retention.manage`, `legal_hold.manage` örtük değil; CEO kendine verirse 006a 7d. Kendi eylem kaydını okuması [AÇIK] (S7).

### 8. Hat yetkileri (K23; mekanizma ADR-007 K4)
a. `channel.link`, `channel.manage`, `channel.revoke` ayrıdır; **varsayılan yalnızca CEO** (Admin tavanında yok, 7b); CEO başkasına verir. **K23:** yönetici izin verirse **kişi kendi hattını** QR ile bağlar, Zoho bağlantısını kurar; `channel.link` kişiye (kendi bağladığı hat kapsamında) verilir, devretme yok (6a). Hat sahibi = bağlayan. **Step-up WebAuthn şarttır (N-13):** TOTP'li hesap (10a'da diğer rollerde TOTP kabul) hat bağlayamaz; `channel.link` yalnızca hesapta kayıtlı WebAuthn anahtarı olan kişiye verilebilir/etkindir, aksi hâlde reddedilir. `channel.revoke` (iptal, güvenliği azaltmaz) TOTP step-up ile de kullanılabilir [KARAR K27].
b. Bağlama: step-up (WebAuthn, tek işleme özel) + aydınlatma kaydı (9c) + tek kullanımlık kısa ömürlü eşleştirme; olay CEO'lara bildirilir. İkinci kişi onayı ana hatta zorunlu [ÖNERİ] (S3).
c. İptal bağımsız: `channel.revoke` sahibi (ve kendi hattını bağlayan) anında iptal eder. Kill switch: `channel.revoke`/`manage` ve platform hattı durdurur; durduran yeniden başlatamaz.

### 9. Eşleşmesiz trafik, filtre/gizleme (K14, K18, K19, K24)
a. Politika denetim değildir [KARAR K14/K18]: hat olduğu gibi yansır (gruplar dahil), kalıcı saklanır; eşleşmesiz sohbet de `chat.view` + kapsamdan geçer.
b. **izgi'de CRM onay kuyruğu yok [KARAR K19]:** kaydı olmayan numara akışı ve karar Zoho'da yürür; `lead.triage` ve `link.review` yoktur. Grup ve geçmiş sohbet kayıt açmaz (K24-1); birleştirmede `chat_id` değişmez (ADR-008).
c. **Aydınlatma önkoşulu (K14):** hat bağlayan kişinin aydınlatma/onay kaydı (sürüm, zaman) yoksa `channel.link` reddedilir; yazılı onay tek başına dayanak sayılmaz, hukuk teyidi gerekir.
d. **Filtre/gizleme:** sohbet, hat sahibi veya CEO/Admin'ce "kısıtlı" işaretlenir; normal rollere kapanır, `content.view_restricted` sahibine (varsayılan CEO; gerekçe + audit + ikinci CEO bildirimi) açık. **Silinmez** (K18); işaretleme audit'e; varlığı/meta veriyi gizlemez; toplu işaretleme alarm. Tek-CEO'da kapalı (006a 7e). Kim işaretler [AÇIK] (S4).

### 10. MFA ve kimlik doğrulama (K21)
a. CEO/Admin için WebAuthn zorunlu; TOTP yedek bile değil; en az iki anahtar, tek anahtarlı hesap yetki kullanamaz. Diğer rollerde WebAuthn tercih, TOTP kabul; **TOTP'li hesap WebAuthn gerektiren izinleri (`channel.link`, 8a) kullanamaz.**
b. Kayıp: yedek anahtarla yeni anahtar; yoksa CEO için 006a 11b-c, Admin için CEO onayı. Faktör ekleme/sıfırlama yetki olayıdır (step-up + audit + eski kanala bildirim). WebAuthn desteği/tedariki [doğrulanacak].
c. Oturum iptali: rol/kapsam/grant değişimi, `left`, askı, MFA sıfırlama, dondurma, break-glass sonrası anında (`token_version`). Süreler [ÖNERİ]: CEO/Admin boşta 15 dk, mutlak 8 saat; diğerleri 30 dk/12 saat; step-up 5 dk; widget ≤ 15 dk.

### 11. Widget (11f; değişmezler, kurtarma, acil durum, dondurma, çıkarma 11a–11e → ADR-006a)
f. **Widget (T-28d, Y-6):** salt okunur, step-up yok. **`content.view` yalnızca aynı tenant/kullanıcı için WebAuthn'li canlı `panel` oturumuna cihaz bağıyla bağlı belirteçte ve Zoho kimlik kanıtı sunucuda doğrulandıktan sonra** verilir; kanıt biçimi [doğrulanacak] iken **widget'ta içerik kapalı**, yalnızca meta (ADR-008 **B-6**). `zoho_user_id` eşlemesini yalnızca CEO (veya `grant.manage` + step-up Admin), tenant içinde tekil, CEO'lara bildirimle yapar.

### 12. Yetki kararı ve denetim
Karar platformda verilir (`packages/access`, kural 4); Zoho yalnızca kimlik eşler, izin üretmez. Yetki, onay (imzalı kanıtla), davet, giriş/MFA, içerik görüntüleme, gönderme, owner değişimi, hat, operatör/destek/break-glass, dışa aktarma/imha ve reddedilenler tenant zincirine yazılır (ADR-007 K6).

### 13. Giden mesaj ve TOCTOU
a. `chat.send` yalnızca mevcut sohbete yanıt (K16). Yeni numaraya ilk mesaj `chat.send_new`; varsayılan hiçbir rolde yok, açma 006a 7d, tek-CEO'da kapalı; başlangıçta kapalı [ÖNERİ] (S8).
b. **TOCTOU:** iletme anında yetki yeniden hesaplanır (aktif, grant, `token_version`, kapsam, hat, `recovery_restricted_until`); düştüyse `failed(authz_revoked)`. Hız sınırı/kill switch yetkiden bağımsız (ADR-007 K4). Başka belgelerin "ADR-006 13b" atfı bu maddedir.

### 14. Veri hakları, KVKK sorumlusu (O-8; 14c imha → ADR-006a)
a. `data.export`, `data.erase`, `data.erase.approve`, `retention.manage`, `legal_hold.manage` ayrı izinlerdir; hiçbiri `content.view` vermez, CEO'da örtük yok; `grant.manage` + 006a 7d ile verilir.
b. **"KVKK sorumlusu" tenant rolü:** `data.export`, `data.erase`, `retention.manage`, `legal_hold.manage`, `audit.view`; içerik görme/gönderme ve `data.erase.approve` yok. Rolü CEO verir (006a 7d); kişi tenant dışı doğrulanmış, CEO ile aynı kişi değil. Hukuki sorumluluk tenantta, platform veri işleyen. **Roller sabit sistem rolleridir [KARAR K27]:** `ceo`, `admin`, `team_lead` (takım lideri), `agent` (danışman), `kvkk_officer`; `roles` CHECK bu beş adla sınırlıdır, tenant özel rol yoktur (sonraya; S11 kapandı).
c. **İmha:** ADR-006a 14c'dedir (KVKK sorumlusu talebi, CEO onayı, 7 gün bekleme, legal hold, operatör iptal talebi).
d. **Dışa aktarma:** `data.export` + ikinci kişi onayı + gerekçe; çıktı imzalı, süreli (ADR-007 K5); tek-CEO'da ve kurtarma sonrası 72 saatte kapalı.

## Alternatifler
DB-per-tenant (işletme ağır; RLS + tenant KEK seçildi); global kimlik (K26-2 ile reddedildi: e-posta tenant haritası sızdırır); tenant özel roller (K27: sonraya). Reddedilenler: yetkiyi Zoho'dan türetmek, davetle rol taşımak, izgi'de CRM onay kuyruğu. (Operatöre içerik break-glass'ı, operatörü onaylayıcı yapmak, kimlik belgesini saklamak, bildirim alıcısını CEO'nun değiştirmesi: 006a.)

## Riskler (bu dosyayı ilgilendirenler; tenant dışı doğrulama, yaşlandırma, custodian, dondurma/çıkarma, imha iptali riskleri 006a'da)
- Hukuk (K7, K14, K18): geniş erişim, çalışan izleme, kalıcı saklama; 9d delil gizlemede kötüye kullanılabilir. Kimlik doğrulama kaydı da kişisel veridir (kayıt minimal, hukuk teyidi).
- Own-only kayması (1c-d) kabul edilmiştir; günlük sınır düşükse operasyonu, yüksekse korumayı bozar.
- Takım kapsamı değişince açık sohbetlerin görünürlüğü ani düşer (1f); iş sürekliliği için CEO/Admin uyarısı ve audit tek telafidir. Kapsamı belirleyen CEO/Admin güven noktasıdır.
- KVKK sorumlusu `data.export` ile içerik çıkarabilir: ikinci onay, imzalı çıktı, alarm.
- Operatör onaylı tenant adı, operatörü marka kararında güven noktası yapar.

## Açık sorular (ürün sahibi; varsayım yapılmaz; S2, S6 ve S9'un imha iptali kısmı 006a'dadır)
- **S1** Tenant kaydı ve ilk CEO doğrulaması: self-servis mi, operatör teyidiyle mi (4e öneri: operatör teyidi). Üye modeli K26-2 ile kapandı.
- **S3** `channel.link` ikinci kişi onayı kapsamı; eşleştirme TTL. **S4** "Kısıtlı" işareti kimde; `content.view_restricted` kimde. **S5** Handover kimde.
- **S7** CEO kendi eylem audit'ini okuyabilsin mi. **S8** `chat.send_new` başlangıçta kapalı mı; Admin tavanı (7b).
- **S9 (kısmen)** KVKK sorumlusu ataması/kimlik şartı. **S10** Kullanıcı başına günlük atama sınırı değeri ve aşımda bekleyen atamanın akıbeti. **S11 KAPANDI (K27):** sabit sistem rolleri, özel rol yok.
- **Doğrulanacak (bu dosya):** WebAuthn/FIDO2 tedarik, RLS + havuz, hukuk (veri işleyen, aydınlatma).

## Etkilenen dosyalar ve tablolar (yazılmadı)
Belge: ADR-007 (K0 slug fonksiyonu, e-posta arama kaldırma); **ADR-008** C-3 (günlük sınır aşımı: uygulanmaz + alarm; own-only test; takım kapsamı 1f ile erişim hesabı); **ADR-009** (`erasure.*` yerine `data.erase`/`data.erase.approve`; `content.view_redacted` tanımı 1a; C-2 "`audit.view` ile eski gövde" ifadesi 1a ile çelişir, C-4 yerine **C-8** legal hold atfı); ADR-010 (izin adları); `docs/api/openapi.yaml` (ilgili fazda). Kurtarma tarafı belgeleri (karar-kaydi, T-30, ADR-002, ADR-007 K10): 006a.
Taslak migration (**yazılmadı**; sözlük: ADR-008 0005–0011, ADR-009 0012–0016, **ADR-006 0017–0020**, ADR-007 0021–0025, ADR-010 0026–0031). Mevcut tablo adları `0001_core.sql` ile doğrulanacak; alan eklemeleri yeni migration'dadır. **0019 ADR-006a'dadır**; bu dosyada:
- `0017_authz_permissions`: `roles` ad CHECK (beş sabit ad, 14b); izin tabloları (sözlük 1a; `lead.triage`/`link.review` yok), `admin_ceilings`, **`teams`, `team_members`, `team_scopes` (1f)**; **`role_assignments.approver_eligible_from`**; `assigned_by` kuralı; `chat_grants` CHECK; günlük atama sayacı **ADR-008 `0008` `owner_sync_limits`** tablosundadır (burada tanımlanmaz).
- `0018_mfa_sessions`: `mfa_factors` (credential `UNIQUE`), `sessions` (`token_version`), `users.status` `frozen`, **`users.recovery_restricted_until`** (yalnızca SECURITY DEFINER yazar; 006a 11b).
- `0020_tenant_membership`: `invitations` (rol/kapsam kolonu yok), tenant tekilliği ve **slug (küresel UNIQUE) + operatör onaylı görünen ad**, RLS, `platform_operators`, `support_grants`, `employee_notice_acks`, kısıtlı sohbet işareti.
