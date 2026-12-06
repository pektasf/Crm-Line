# ADR-006: Çok kiracılı yetki modeli, CEO/Admin yetkilendirmesi, operatör erişimi ve kurtarma
Durum: Taslak, **ikinci revizyon (2026-12-06; K17–K21 ve Codex bulguları işlendi)**. `security` yeniden incelemesi ve insan onayı gerekli (kritik alan). Kod ve migration yazılmaz (kural 3, 5). Kaynak: `docs/karar-kaydi.md` K2, K13–K21; takip T-26, T-28, T-29; rapor v2.1 §13; `docs/inceleme/2026-12-06-adr-006-007-guvenlik-incelemesi.md`. Teknik mekanizmalar ADR-007'dedir; burada **kim neyi yapabilir** yazılıdır.

Etiketler: **[KARAR Kn]** ürün sahibi kararı, bağlayıcı. **[ÖNERİ]** tasarım önerisi/sayısal değer, onay bekler. **[AÇIK]** varsayım yapılmaz ("Açık sorular"). **[doğrulanacak]** resmî kaynakla teyit edilmemiş dış bilgi (kural 9). Migration/OpenAPI uyumu bu revizyonda kodla yeniden taranmadı; kod fazında yetki testiyle doğrulanır.

## Revizyon notu
| Kaynak | Değişiklik (bölüm) | Durum |
|---|---|---|
| K17 | Tenant sınırı (2), operatör (3), üyelik/davet (4), izolasyon (5) | Üye modeli, onboarding [AÇIK] |
| K21 | İkinci CEO onayı (7d), tek CEO'da kurtarma kişileri M-of-N (7e-f), WebAuthn (10); [ÖNERİ] etiketleri kalktı, yalnızca sayılar öneri | N/M, kişiler [AÇIK] |
| K20 | `auto` owner erişim vermez (1d), owner history (1e); kanıt ADR-008 | Uyum |
| K14/K18/K19 | Aydınlatma önkoşulu (9c), filtre/gizleme (9d), `lead.triage` (9b) | Hukuk, görünürlük [AÇIK] |
| Codex T-28 a,d,e | `izgi_app` daraltma (5c), kanal izinleri (8), widget MFA şartı (11e) | Tasarım |
| security K-1..K-4, Y-1, Y-2 | Kapanışlar korundu; kurtarma tenant/operatöre göre yeniden yazıldı | Yeniden inceleme |

## Bağlam
Ürün çok kiracılı SaaS'tır (K17): her şirket (tenant) ayrı alandır, kullanıcılar davetle girer, roller şirket içinde atanır. Giden mesaj, içerik görme ve owner yetkiye bağlıdır (K15); yetkiyi yalnızca CEO ve Admin verir/alır, kimse devredemez. Sürekli riskler: CEO hesabının kaybı/ele geçirilmesi, yetkinin dolaylı yollarla (owner, Zoho, grant) delinmesi, tenantlar arası sızıntı, operatörün içeriğe ulaşması, davetle hesap kaçırma.

## Karar

### 1. Yetki hesabı: erişim = izin ∩ kapsam ∩ tenant
a. **Yetki = rol + kapsam + isteğe bağlı bitiş.** İzinler: `chat.view`, `chat.send`, `chat.send_new` (13), `chat.assign_owner`, `content.view`, `content.view_restricted` (9d), `grant.manage`, `system.manage`, `member.invite` (4), `channel.link/manage/revoke` (8), `lead.triage` (9b), `audit.view`. "Gönder" "gör"ü kapsamaz. Kapsam: tenant (zorunlu, en dış sınır), birim, ekip, hat, tek sohbet.
b. **Erişim şunların hepsiyle hesaplanır:** (i) rolün izni, (ii) kapsam tavanı içinde sohbet, (iii) "yalnızca sahibi olduklarım" kapsamında güncel owner, (iv) sohbet ve kullanıcı aynı tenantta. **Owner olmak izin vermez**; yalnızca yetkili kullanıcının görüş alanını daraltır/yönlendirir. Hiçbir izin yalnızca `chat_owners`, Zoho veya `chat_grants` dışı yoldan doğmaz. `packages/access` her istekte sunucuda hesaplar. Testler: "rolsüz kullanıcı owner yapılsa da erişemez", "tavan dışı sohbete owner atansa da erişemez", "başka tenant'ın sohbeti hiçbir rolle açılmaz".
c. **El ile owner atama:** `chat.assign_owner` sahibi kendi kapsamında, yalnızca alıcı o sohbet için zaten `chat.view` izni ve kapsamına sahipse atayabilir; aksi hâlde ihtiyaç "erişim talebi"dir ve yalnızca `grant.manage` (CEO/Admin) karşılar. Atama erişim devri olmaz.
d. **Otomatik atama (K20, `auto`):** Zoho owner değişince sohbet owner'ı otomatik atanır. Bu, Zoho'daki **olgunun kaydıdır, yetki değildir**: erişim yine 1b'den hesaplanır; yeni owner'ın izni yoksa erişimi yoktur ve sohbet "erişimsiz owner" uyarısıyla CEO/Admin görünümüne düşer. `assigned_by NULL` yalnızca `reason IN ('auto','user_left','escalation','zoho_sync')` ve audit'te `actor_type=system` ile geçerlidir; insan atamasında `assigned_by` zorunlu (CHECK taslağı). Erişimin artmadığının kanıtı ADR-008'dedir. **Kalan risk:** "yalnızca sahibi olduklarım" kapsamındaki kullanıcının görüş alanı, Zoho'da owner değiştirebilen biri tarafından kaydırılabilir (tavan ve tenant içinde kalır); önlem: toplu owner değişimi alarmı, owner history.
e. **Owner history (K20):** her owner değişimi (kim/ne, ne zaman, kaynak `user|auto|zoho_sync|escalation`, neden) INSERT-only tutulur; güncel owner son satırdır.

### 2. Tenant sınırı
a. Her kullanıcı, rol, grant, hat, sohbet ve audit satırı tek tenanta aittir; rol ataması tenant dışına çıkamaz; hiçbir rol, CEO dahil, tenant sınırını aşamaz.
b. Bir kişi birden fazla şirkette çalışabilir. **[ÖNERİ]** tenant başına ayrı hesap (e-posta tenant içinde tekil, WebAuthn anahtarı hesap bazlı, giriş tenant belirtir): global kimlik daha rahat ama sızıntı ve ele geçirme etkisini büyütür. Seçim [AÇIK] (S1).
c. Tenant içi rol ve gruplar şirket CEO/Admin'i tarafından atanır/değiştirilir (K17); operatör tenant rolü atayamaz.

### 3. Platform operatörü ve operatör erişimi
a. **İki ayrı dünya:** tenant rolleri (CEO, Admin, agent...) ve operatör rolleri (`platform.admin`, `platform.support`, `platform.security`, `platform.recovery`). Operatör hesapları ayrı kimlik havuzunda, tenant üyesi değildir; WebAuthn zorunlu. Operatör rolleri tenant izin tablosuna giremez (CHECK).
b. **Operatör müşteri sohbet içeriğini göremez [KARAR K17].** Operatör rollerinde `content.view`, `chat.view`, `chat.send`, `grant.manage` veya tenant rolü verme yoktur. Teknik karşılık ADR-007 K10: tenant başına KEK, operatör kimliğine unwrap yok, RLS ile tenant bağlamsız sorgu boş. **Dürüst sınır:** uygulamayı dağıtan taraf teorik olarak kodla içeriğe ulaşabilir; tam engel yalnızca tenant-yönetimli anahtarla (BYOK/HYOK) olur [AÇIK, S6]. Sınır, imzalı sürüm, iki kişili dağıtım ve KMS politikasıyla daraltılır.
c. **Operatörün yaptıkları (kapalı liste):** tenant yaşam döngüsü (oluştur; askıya al; kapat yalnızca CEO talebi + 7d), altyapı bakımı, kill switch (hattı yalnızca durdurur; açmak tenant yetkisi), meta veri ve sayaçlar (hacim, hata, sağlık; içerik/telefon/ad yok), bağımsız audit doğrulaması (ADR-007 K6).
d. **Destek erişimi:** operatörün tenant ayarına/meta verisine bakması gerekirse tenant CEO'su süreli (≤ 24 saat [ÖNERİ]) `support_grant` açar (ikinci CEO onayı; tek CEO ise 7e); kapsam yalnızca ayar/meta veri, **içerik asla**; tenant anında iptal edebilir; her erişim tenantın audit zincirinde görünür. Operatör kendi kendine açamaz.
e. **Break-glass (operatör):** yalnızca "tenant CEO hesabını kurtar" (11c) ve altyapı acil durumu için; içerik, sohbet, yetki verme, gönderme, dışa aktarma yok. Kapsam, onaylayan kimlikler, tek kullanımlık kod, anında iptal ADR-007 K10'dadır. **Onaylayan tenantın kurtarma kişileridir (7f); operatör yürütücüdür.** Platformun içerik için acil erişim yolu tasarlanmaz; yasal talepler tenanta yönlendirilir (S6).

### 4. Üyelik, davet, hesap kaçırma
a. `member.invite` sahibi e-posta ile davet eder (Gmail dahil). Davet edilen rol/kapsam, davet edenin **etkin izin kümesinin alt kümesi** olmalıdır; CEO/Admin daveti ikinci CEO onayı ister (7d). Domain ile otomatik katılım yok.
b. **Belirteç:** ≥ 256 bit rastgele, veritabanında yalnızca özeti, tek kullanımlık, tenant ve e-postaya bağlı, ömrü 72 saat [ÖNERİ], iptal edilebilir, bekleyenler listelenir. Kabulde e-posta sahipliği doğrulanır ve WebAuthn kaydı yapılır (CEO/Admin için iki anahtar); o ana kadar hesap yetkisizdir. CEO/Admin davetinde davet eden ikinci bir kanaldan (telefon/yüz yüze) kısa kod iletir, kabulde sorulur [ÖNERİ]. Kabul, davet edene ve tüm CEO'lara bildirilir.
c. **Kaçırma önlemleri:** posta kutusu ele geçse de kod ve WebAuthn ikinci engeldir; parola ile giriş yok; CEO/Admin hesabı yalnızca e-postayla kurtarılmaz; e-posta değişimi step-up + yeni adres doğrulaması + eski adrese bildirim ister; `left` hesap yalnızca e-postayla yeniden açılmaz (yeni davet + onay); davet oranı sınırlı, sıçrama alarmı; `+`/nokta takma adları ayrı adres sayılır ve kopya hesap uyarısı verir. Oturum ayrıntısı ADR-007 K1.
d. **Kişi çıkarma:** hesap `left` (silinmez); oturumlar anında iptal; owner'ları ekibe/kuyruğa döner (owner history); bağladığı hatlar "sahipsiz" işaretlenir ve CEO/Admin'e **yeniden bağlama veya iptal** görevi çıkar (8); verdiği grant ve davetler iptal.

### 5. Tenant izolasyonu (yetki açısından)
a. Her tabloda `organization_id`, bileşik FK; küresel UNIQUE'ler (`email`, `phone_e164`, `zoho_user_id`, `wa_message_id`) tenant kapsamına çekilir (ayrıntı çok kiracılı ADR, T-29a).
b. **RLS:** hiçbir uygulama rolünde `BYPASSRLS` yok, `FORCE ROW LEVEL SECURITY`; tenant bağlamı işlem başına (`SET LOCAL`) erişim katmanından verilir, bağlamsız sorgu boş döner; bağlantı havuzunda bağlam sızması test edilir. Worker, kuyruk işi, önbellek anahtarı, nesne deposu yolu ve log alanı tenant taşır.
c. **`izgi_app` daraltma (Codex T-28a, K-3):** bugünkü geniş UPDATE yetkisi yeni migration ile (kural 3) kaldırılır; `users`, `role_assignments`, `roles`, izin tabloları, `chat_grants`, `channels` ve MFA/yetki alanları yalnızca dar roller ve SECURITY DEFINER fonksiyonlarla değişir (ADR-007 K0). Test: "izgi_app role_assignments'a yazamaz, MFA'yı kapatamaz, tenant bağlamsız okuyamaz".
d. **CI çapraz tenant testleri:** her uç noktada başka tenant kimliğiyle erişim reddi (IDOR), her kuyruk işinde tenant bağlamı, tenant'sız çağrı reddi.

### 6. Devretme yok; handover ve `chat_grants`
a. **Devretme yok [KARAR K15]:** şemada "grant option" yok; `grant.manage` yalnızca CEO/Admin'dedir.
b. `chat_grants` yazımı yalnızca `grant.manage` sahibindedir (`special`, `audit`, `handover`); `granted_by` oturum kullanıcısıdır, step-up gerekir, yazma dar kimlikten geçer (ADR-007 K0). Üst sınır DB CHECK: `special`/`audit` ≤ 30 gün, `handover` ≤ 72 saat [ÖNERİ]; iptal olayı yetki olay tablosuna yazılır.
c. **Handover (K2, VARSAYIM, T-15):** yalnızca önceki owner'a, `read`/`reply`, ≤ 72 saat [ÖNERİ]; üçüncü kişiye `special` grant. Handover'ı kimin oluşturacağı [AÇIK] (S5).

### 7. CEO/Admin ayrımı, ikinci CEO onayı (K21)
a. **Admin tavanı** CEO tarafından daraltılır [KARAR K21]; Admin kendi tavanını genişletemez; **alt küme kuralı** (kimse kendi etkin izin/kapsamı dışında veremez). Admin, CEO hesabına (e-posta, MFA, oturum, durum, rol) dokunamaz ve başka Admin'in tavanını değiştiremez. CEO/Admin rolünü yalnızca CEO verir/alır. Alarm/çapa ayarını yalnızca CEO, ikinci CEO onayıyla değiştirir.
b. **Varsayılan Admin tavanı [ÖNERİ]:** `chat.view`, `chat.assign_owner`, `member.invite`, kendi birim/ekibinde `grant.manage` (yalnızca `agent`/`team_lead`). `content.view`, `system.manage`, `channel.*`, `audit.view`, CEO/Admin rolü verme yok; CEO açıkça ekler. Verilmeyen = yok.
c. **CEO yetkileri listelidir:** izin tablosunda açık; kodda "CEO ise izin ver" kestirmesi yasak. Varsayılan: `chat.view`, `content.view`, `chat.assign_owner`, `grant.manage`, `system.manage`, `member.invite`, `channel.*`. `chat.send`, `chat.send_new`, `lead.triage`, `content.view_restricted` örtük değildir; CEO kendine verirse 7d. CEO `audit.view` ile **kendi şirketinin** audit'ini görür (ADR-007 K6); kendi eylemlerinin kaydını okuması [AÇIK] (S7).
d. **İkinci CEO onayı [KARAR K21].** CEO'nun kendine yeni izin vermesi, başka bir CEO'nun (başlatandan farklı, aktif, WebAuthn'li, dondurulmamış) onayı ve iki tarafta step-up olmadan uygulanmaz. Aynı kural: CEO/Admin rolü verme/alma, `grant.manage`/`system.manage` verme, CEO MFA sıfırlama/ekleme, Admin tavanı genişletme, alarm/çapa ayarı, CEO/Admin daveti, `chat.send_new` açma, tenant kapatma. `approval_requests` istekçi, onaylayan, zaman, gerekçe, işlem kimliğini tutar; onaylayan ≠ istekçi; 24 saatte onaylanmazsa düşer. Rutin işlemler (örn. `chat.view` ataması) yalnızca log + bildirimdir.
e. **Tek CEO (kurulum durumu):** ikinci CEO yoksa 7d işlemleri **kurtarma kişilerinin M-of-N onayı** ile, bekleme süresi (24 saat [ÖNERİ]) ve dış kanal bildirimiyle yapılır; alarm üretir. İkinci aktif CEO pilot/canlı öncesi **kapı koşuludur**.
f. **Kurtarma kişileri (custodian) [KARAR K21: M-of-N]:** tenantın tanımladığı, birbirinden farklı, CEO olmayan kişiler; en az biri CEO hattı dışındadır (hukuk/uyum, BT, yönetim kurulu temsilcisi). Değerler **[ÖNERİ]** N=3, M=2; kişiler [AÇIK] (S2). Her biri kendi WebAuthn'iyle onaylar; onaylayan kimlikler audit'e yazılır. Operatör kurtarma kişisi olamaz [ÖNERİ]: hem onaylayıp hem yürütürse tek taraf iki rolü taşır.

### 8. Hat (kanal) yetkileri (Codex T-28e; mekanizma ADR-007 K4)
a. `channel.link` (bağlama/yeniden bağlama), `channel.manage` (duraklatma, hız/politika), `channel.revoke` (iptal) ayrı izinlerdir; varsayılan yalnızca CEO, Admin'e CEO tavanıyla.
b. **Bağlama:** step-up (WebAuthn, tek işleme özel) + çalışan aydınlatma kaydı (9c) + tek kullanımlık kısa ömürlü eşleştirme (ADR-007 K4); olay tüm CEO'lara bildirilir. İkinci kişi onayı: ana hatta zorunlu, test/pilot hattında isteğe bağlı [ÖNERİ] (S3).
c. **İptal bağımsızdır:** `channel.revoke` sahibi, bağlama onayı gerekmeden hattı anında iptal eder (oturumu sonlandırır, gizli materyali geçersiz kılar); hattı bağlayan kişi kendi hattını da iptal edebilir. **Kill switch:** `channel.revoke`/`channel.manage` sahibi ve platform kill switch'i (3c) hattı durdurur; durduran yeniden başlatamaz (açma ayrı izin + step-up).

### 9. Eşleşmesiz trafik, CRM onayı, filtre/gizleme (K14, K18, K19)
a. **Politika denetim değildir [KARAR K14/K18]:** hat olduğu gibi yansır (gruplar dahil), kalıcı saklanır; "şahsi konuşma yasağı" politikadır, teknik denetim değildir. Eşleşmesiz sohbet de aynı hesaptan geçer: görünürlük `chat.view` ve kapsamdan gelir (şifreli karantina önerisi reddedildi, ADR-007 K4).
b. **`lead.triage` (CRM onay kuyruğu rolü, K19):** "CRM onayı bekleyen" sohbetlerde yeni/mevcutla birleştir/spam kararını verir; `content.view` veya gönderme vermez. Gereken en az görünüm (numara, ilk mesaj önizlemesi) [AÇIK] (S4). Grup sohbetleri kuyruğa girmez. Birleştirmede `chat_id` değişmez, yalnızca `record_id` bağı taşınır.
c. **Aydınlatma önkoşulu (K14):** hatla bağlanan kişinin yazılı aydınlatma/onay kaydı (sürüm, zaman) yoksa `channel.link` reddedilir. Yazılı onay tek başına yeterli dayanak sayılmaz; hukuk teyidi gerekir (ADR-007 K4).
d. **İçeride filtre/gizleme:** sohbet, hat sahibi çalışan veya CEO/Admin tarafından "kısıtlı" (kişisel olabilir) işaretlenir; normal rollere kapanır, `content.view_restricted` sahibine (varsayılan CEO; gerekçe + audit + ikinci CEO bildirimi) açıktır. **Silinmez** (K18); işaretleme/kaldırma audit'e yazılır; işaret sohbetin varlığını ve meta verisini gizlemez; toplu işaretleme alarm üretir. Kim işaretler/kaldırır [AÇIK] (S4).

### 10. MFA ve kimlik doğrulama (K21)
a. **CEO ve Admin için WebAuthn zorunlu [KARAR K21]**; TOTP bu rollerde yedek bile değildir. En az iki anahtar (biri yedek); tek anahtarlı hesap CEO/Admin yetkisi kullanamaz. Diğer rollerde WebAuthn tercih, TOTP kabul.
b. **Kayıp akışı:** yedek anahtarla yeni anahtar kaydı; yoksa CEO için 11b-c, Admin için CEO onayı. Faktör ekleme/sıfırlama yetki olayıdır: step-up + audit + eski kanala bildirim. `users.mfa_enabled` yetmez, faktör tablosu gerekir. WebAuthn kütüphane/tarayıcı desteği ve anahtar tedariki [doğrulanacak].
c. **Oturum iptali:** rol/kapsam/grant değişimi, `left`, askı, MFA sıfırlama, dondurma, break-glass sonrası tüm oturum ve widget belirteçleri anında iptal (`token_version`, her istekte sunucuda). Süreler [ÖNERİ]: CEO/Admin boşta 15 dk, mutlak 8 saat; diğerleri 30 dk / 12 saat; step-up 5 dk tek işleme özel; widget ≤ 15 dk.

### 11. Değişmezler, kurtarma, widget
a. **Değişmez: tenantta aktif, WebAuthn'li, dondurulmamış CEO ≥ 2 (kurulum sonrası).** CHECK ile ifade edilemez (write skew). Üç katman: (i) **uygulama:** CEO sayısını azaltabilecek her işlem (rol bitirme, askı, `left`, dondurma, faktör silme, kişi çıkarma) `organizations` satırını `SELECT … FOR UPDATE` ile kilitler, sayıyı kilit altında okur, SERIALIZABLE çalışır, hatada yeniden dener; (ii) **veritabanı:** `DEFERRABLE INITIALLY DEFERRED` constraint trigger commit'te aynı kilitle sayıyı doğrular (ADR-002 §5 ile çelişmez; ADR-002'ye not); (iii) **gözlem:** bağımsız zamanlanmış sayım, <2 ise alarm. **Son CEO silinmesi:** sayıyı 2'nin altına düşüren her yol reddedilir; operatör ve Admin bu yola sahip değildir. Kurulum durumunda (`ceo_quorum_enforced_at` boş) tek CEO'nun çıkarılması yalnızca kurtarma kişileri M-of-N + bekleme ile; ikinci CEO eklenince değişmez zorunlu ve geri alınamaz olur.
b. **Normal kurtarma (başka CEO'lar var):** faktör kaybında kalan aktif CEO'lardan en az ikisinin (yalnızca iki CEO varsa kalan CEO + bir kurtarma kişisi) onayı + bekleme (72 saat [ÖNERİ]); süre boyunca eski cihaz, e-posta, dış kanala bildirim; tüm CEO'lar ve kurtarılan kişi **veto** edebilir; sonrasında ilk 72 saat `grant.manage`/`system.manage` kısıtlı; eski oturumlar anında iptal.
c. **Acil durum (tüm CEO'lar erişilemez):** kurtarma kişilerinin M-of-N onayı (7f) + operatör yürütmesi (3e). Oturum ≤ 1 saat, yalnızca "CEO hesabını kurtar" işlevleri (faktör sıfırla, hesap aç/dondur, ikinci CEO oluştur, kimlik bilgisi yenile); tüm kanallara alarm; sonunda tüm CEO/Admin kimlik bilgileri ve kurtarma payları yenilenir. Kod/pay depoya ve ajanlara verilmez (kural 7, 8).
d. **Dondurma suistimali:** bir CEO diğerini dondurabilir; (i) tüm CEO'lara ve dondurulana bildirim, (ii) 24 saatte dondurandan farklı bir CEO onaylamazsa düşer, (iii) kaldırma iki CEO (dondurulan hariç), (iv) 30 günde ≤ 2 dondurma, (v) dondurulan CEO sayısına dahil değil. Onay sayısına yalnızca aktif, WebAuthn'li, dondurulmamış, öznesi olmayan ayrı kişi girer.
e. **Widget (Codex T-28d):** `widget` oturumu salt okunur, step-up işlem yapamaz. **`content.view`, yalnızca aynı tenant ve aynı kullanıcı için WebAuthn ile açılmış canlı bir `panel` oturumuna cihaz bağıyla bağlı widget belirtecinde verilir**; panel oturumu yoksa/iptalse widget'ta içerik yoktur (mekanizma ADR-008 B-7). `zoho_user_id` eşlemesini yalnızca CEO (veya `grant.manage` + step-up ile Admin, CEO hariç) yapar, tenant kapsamında tekildir, CEO'lara bildirilir; Zoho ve platform e-postasının eşleşmesi sunucuda doğrulanır [doğrulanacak].

### 12. Yetki kararı ve denetim
Yetki kararı platformda verilir (`packages/access`, kural 4); Zoho yalnızca kimlik eşler, widget beyanına güvenilmez; Zoho owner/rol/kayıt erişimi izin üretmez. Her adım `audit_logs`'a (append-only, kural 2) tenant zincirine yazılır: yetki, onay, davet/kabul, giriş/MFA, içerik görüntüleme, gönderme, owner değişimi (kaynakla), hat bağlama/iptal, operatör/destek/break-glass, reddedilenler. Zincir kuralları ADR-007 K6; tenant CEO'su kendi audit'ini görür.

### 13. Giden mesaj ve TOCTOU
a. `chat.send` yalnızca mevcut sohbete yanıtı kapsar (K16). Yeni numaraya ilk mesaj `chat.send_new` ister; varsayılan hiçbir rolde yok; açma 7d'ye tabi; başlangıçta kapalı önerilir [ÖNERİ] (S8).
b. **İletme anında yetki yeniden hesaplanır** (aktif mi, grant, belirteç sürümü, kapsam, hat durumu); düştüyse `failed(authz_revoked)`. Hız sınırı/kill switch yetkiden bağımsızdır (ADR-007 K4). Widget'tan gönderme T-25 havuzundadır.

## Neden
- Tenant sınırı en dış kapsam ve RLS ile zorlanır: unutulmuş tek `WHERE` sızıntıya dönüşmez. Operatör rollerinin tenant izin tablosuna girmemesi "operatör içerik göremez" ilkesini yapısal yapar.
- Önleyici kontrol (ikinci CEO, kurtarma kişileri) tespit edici kontrolden (bildirim) üstündür.
- Owner'ın izin vermemesi, Zoho/sistem atamasıyla yetki kaymasını kapatır; `auto` atama bu yüzden güvenlidir.
- Operatör yürütücü, tenant kurtarma kişileri onaylayıcı olunca platform tek başına bir şirketin CEO'su olamaz.

## Alternatifler
- Şema/veritabanı-per-tenant: izolasyon güçlü, pilotta işletme ve migration yükü ağır; RLS + tenant başına anahtar seçildi (çok kiracılı ADR'de yeniden değerlendirilebilir).
- Global kimlik + çok üyelik: kullanışlı, ele geçirme etkisi büyük [AÇIK].
- Reddedilenler: operatöre içerik break-glass'ı, CEO'nun kendine verişini yalnızca bildirimle bırakmak, yetkiyi Zoho'dan türetmek, operatörü kurtarma onaylayıcısı yapmak.

## Riskler
- Geniş içerik erişimi, çalışan izleme, kalıcı saklama hukuk teyidi ister (K7, K14, K18); 9d işaretleme delil gizlemede kötüye kullanılabilir.
- İki CEO veya kurtarma kişilerinin iş birliği önlenemez; operatörün dağıtım yetkisi teorik içerik erişimidir (3b).
- Constraint trigger/SERIALIZABLE yalnızca düşük hacimli yetki işlemlerinde; kilit çekişmesi izlenir.
- Süre ve sayılar öneridir; `security` yeniden incelemesi yapılmadı.

## Açık sorular (ürün sahibi; varsayım yapılmaz)
- **S1** Üye modeli: tenant başına hesap (öneri) mı, global kimlik mi? Tenant onboarding: ilk CEO'yu kim doğrular (self-servis mi, operatörle mi)?
- **S2** Kurtarma kişileri: N/M (öneri 3/2), kimler, operatör olabilir mi (öneri hayır); bekleme 72 saat ve kısıtlı mod süresi.
- **S3** `channel.link` ikinci kişi onayı hangi hatlarda zorunlu (öneri ana hat); eşleştirme TTL.
- **S4** Triage görünümü (numara + ilk mesaj mı, yalnızca numara mı); "kısıtlı" işaretini kim koyar/kaldırır; `content.view_restricted` kimde.
- **S5** Handover (K2/T-15): önceki owner'a otomatik mi, yalnızca CEO/Admin mi.
- **S6** Operatör ve içerik: yasal talep için platform içerik yolu istenir mi (öneri yok); BYOK/HYOK hedefi var mı.
- **S7** CEO `audit.view`: kendi eylemlerinin audit'ini okuyabilsin mi.
- **S8** `chat.send_new` başlangıçta tamamen kapalı mı; Admin varsayılan tavanı (7b); CEO/Admin rolünü yalnızca CEO'nun vermesi.
- **Doğrulanacak:** WebAuthn/FIDO2 destek ve tedarik, dış kanal bildirim, kurtarma kişisi kimlik doğrulama, PostgreSQL deferrable constraint trigger + SERIALIZABLE (sürüm ADR-002), RLS + havuz davranışı, hukuk (veri işleyen sözleşmesi, aydınlatma).

## Etkilenen dosyalar ve tablolar (yazılmadı)
Belge: karar-kaydi (K15/K21 not), takip T-26/T-29, ADR-002 (constraint trigger, RLS, ek roller), ADR-007..010; `docs/api/openapi.yaml` (davet, onay, kurtarma, destek erişimi, oturum iptali; ilgili fazda).
Taslak migration (**yazılmadı**, insan onayı sonrası; numaralar öneri; 0005–0011 ADR-008/009, 0015–0017 ADR-007):
- `0012_authz_permissions`: `roles` CHECK'ine `ceo`, `admin`; izin tabloları, `admin_ceilings`; `assigned_by` kuralı; `chat_grants` süre CHECK'leri; `authz_events` (INSERT-only); owner history.
- `0013_mfa_sessions`: `mfa_factors`, `sessions` (`token_version`), `users.status` `frozen`.
- `0014_approvals_breakglass`: `approval_requests`, `breakglass_sessions`, `custodians` (yalnızca metaveri), `organizations.ceo_quorum_enforced_at`, CEO sayısı constraint trigger.
- `0018_tenant_membership`: `invitations`, tenant başına tekillik, RLS politikaları, `platform_operators`, `support_grants`, `employee_notice_acks`, kısıtlı sohbet işareti.
