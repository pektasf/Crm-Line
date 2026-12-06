# ADR-006: Yetki modeli, CEO/Admin yetkilendirmesi ve kurtarma (break-glass)
Durum: Taslak, revize edildi (2026-12-06; `security` bulguları işlendi). **`security` yeniden incelemesi ve insan onayı gerekli** (kritik alan). Kod ve migration yazılmaz (kural 3, 5). Kaynak kararlar: `docs/karar-kaydi.md` K2, K13, K15, K16; takip T-26. Rapor v2.1 §13. İnceleme: `docs/inceleme/2026-12-06-adr-006-007-guvenlik-incelemesi.md`.

Etiketler: **[ÖNERİ, onay bekler]** ürün sahibi onayı gerektiren tercihtir, onaylanana kadar bağlayıcı değildir. **[AÇIK]** olanda varsayım yapılmaz. **doğrulanacak** = resmî kaynakla teyit edilmemiş dış bilgi (kural 9). Sayısal değerler öneridir, pilotta ayarlanır.

## Revizyon notu (2026-12-06)
| Bulgu | Nasıl kapandı | Durum |
|---|---|---|
| K-1 | Karar 1a-1b: erişim = izin ∩ kapsam; owner izin vermez, yalnızca "kendi sohbetleri" kapsamını daraltır/yönlendirir; owner atamasında alıcı zaten yetkili olmalı | Kapandı (tasarım); ADR-008 ile uyumlu |
| K-2 | Karar 2a-2c: owner atama/handover sınırı, `chat_grants` yazma yetkisi yalnızca `grant.manage`, handover yalnızca önceki yetkili owner'a, DB'de rol ayrımıyla zorlama | Kapandı (tasarım); DB zorlaması ADR-007 K-3'e bağlı |
| K-4 | Kurtarma bölümü baştan yazıldı: kapsam yalnızca "CEO hesabını kurtar", M-of-N, onaylayan kimlikler, dondurulanlar sayıya dahil değil, değişmez için org kilidi + SERIALIZABLE + constraint trigger | Kapandı (tasarım); sayılar ve emanetçi kişiler ürün sahibi kararı |
| Y-1 | Karar 4: ikinci CEO onayı (rol/`grant.manage`/`system.manage` verme, MFA sıfırlama, kendine verme); CEO örtük yetkileri listelendi | Kapandı (tasarım); ürün sahibi onayı bekler (K15-3 ile gerilim) |
| Y-2 | Karar 3: alt küme kuralı, Admin CEO hesabına dokunamaz, alarm/çapa ayarı iki kişi, varsayılan tavan | Kapandı (tasarım); varsayılan tavan onay bekler |
| O-1 | Karar 8: yeni numaraya gönderim ayrı yetki; gönderimde yetki yeniden değerlendirilir (TOCTOU) | Kısmen: dışa aktarma kanalları ADR-007 K5'te |
| O-2 | Karar 9: oturum sınıfları, widget sınıfı, `zoho_user_id` eşleme koruması | Kısmen: widget MFA bağı ADR-008 B-7 / Açık nokta 1 (ürün sahibi) |
| O-3 | Karar 7, 9: WebAuthn CEO/Admin için zorunlu, MFA kayıt/sıfırlama, oturum iptali | Kapandı (tasarım); WebAuthn zorunluluğu onay bekler |
| O-4 | Taslak migration listesi (roller CHECK'i, izin tabloları, `assigned_by`) yazıldı, kod/migration yazılmadı | Taslak |
| D-1 | Oturum süreleri sayısal öneri olarak yazıldı | Öneri |
Ürün sahibine açık sorular: bkz. "Açık noktalar".

## Bağlam
Giden mesaj, içerik görme ve owner atama yetkiye bağlıdır. Hiyerarşi vardır (Zoho CRM profil/rol mantığı gibi). Yetkiyi yalnızca CEO ve Admin verip alır, kimse devredemez. CEO her şeyi görür ve yönetir. Tüm adımlar loglanır, MFA zorunludur. İki sürekli risk: CEO hesabının kaybı/ele geçirilmesi ve yetkinin dolaylı yollardan (owner, Zoho, grant) delinmesi.

## Karar

### 1. Yetki hesabı: erişim = izin ∩ kapsam (K-1)
a. **Yetki = rol + kapsam + isteğe bağlı bitiş.** Ayrı izinler: `chat.view`, `chat.send`, `chat.send_new` (bkz. 8), `chat.assign_owner`, `content.view`, `grant.manage`, `system.manage`, `channel.link` (bkz. ADR-007 K4), `audit.view`. "Gönder" "gör"ü kapsamaz. Kapsam: kurum, birim, ekip, hat (kanal) veya tek sohbet.
b. **Owner olmak izin vermez.** Bir sohbette erişim şu üç koşulun birlikte sağlanmasıyla hesaplanır: (i) kullanıcının rolünden gelen **izin** (örn. `chat.view`), (ii) rolün **kapsam tavanı** (sohbetin hattı/birimi/ekibi bu kapsamın içinde), (iii) rolün kapsam türü "yalnızca sahibi olduklarım" ise sohbetin güncel owner'ı olması. Yani owner, yetki **vermez**; yetkisi olan kullanıcının görüş alanını yalnızca daraltır veya yönlendirir. Hiçbir izin yalnızca `chat_owners` satırından, `chat_grants` dışı bir yoldan veya Zoho'dan doğmaz. Erişim servisi (`packages/access`) bunu her istekte sunucuda hesaplar; testi: "rolsüz kullanıcı owner yapılsa da erişemez", "kapsam tavanı dışındaki sohbete owner atansa da erişemez".
c. **Owner atama kuralı:** `chat.assign_owner` sahibi, yalnızca kendi kapsamındaki sohbetlerde ve **yalnızca alıcı o sohbet için zaten `chat.view` izni ve kapsamı olan** bir kullanıcıya (veya ekibe) owner atayabilir. Alıcı yetkili değilse atama reddedilir; bu durumda ihtiyaç bir "erişim talebi"dir ve yalnızca `grant.manage` sahibi (CEO/Admin) karşılar. Bu, owner atamasını fiilen erişim devri olmaktan çıkarır. Uygulama katmanında zorlanır; DB'de yedek olarak [ÖNERİ, onay bekler] `chat_owners` insert'ine bağlı bir kontrol fonksiyonu (SECURITY DEFINER) değerlendirilir (ADR-007 K-3 ile birlikte).
d. **Sistem atamaları** (`assigned_by NULL`: ilk kurulum, otomatik atama, Zoho senkronu) aynı kurala tabidir: sistem de yetkisiz kullanıcıya owner atayamaz. `assigned_by NULL` geçerli yalnızca `reason IN ('auto','user_left','escalation','zoho_sync')` ile ve audit'te `actor_type=system` ile; insan atamasında `assigned_by` zorunlu olmalıdır (CHECK taslağı).

### 2. Devretme yok; handover ve `chat_grants` sınırı (K-2)
a. **Devretme yok** (K15-1): yetki sahibi yetkiyi başkasına aktaramaz; "grant option" alanı şemada olmaz. `grant.manage` yalnızca CEO ve Admin rollerindedir.
b. **`chat_grants` yazma yetkisi yalnızca `grant.manage` sahibindedir** (`special`, `audit`, `handover` dahil). `granted_by` zorunlu olarak işlemi yapan oturumdaki kullanıcıdır ve `grant.manage` sahibi olmalıdır; step-up gerekir. Yazma yolu veri düzlemi bağlantısından (`izgi_app`) değil, dar yetkili ayrı bir kimlikten geçer (ADR-007 K-3). Süre üst sınırı DB CHECK ile [ÖNERİ, onay bekler]: `special`/`audit` en çok 30 gün, `handover` en çok 72 saat; sona erme zorunlu (mevcut `expires_at NOT NULL`).
c. **Handover (K2, hâlâ VARSAYIM, T-15):** süreli handover grant yalnızca **önceki owner'a** (erişimi zaten olan, görüş alanını owner değişimi nedeniyle kaybeden kişiye) verilebilir, `read`/`reply` kapsamıyla, en çok 72 saat [ÖNERİ, onay bekler]. Üçüncü kişiye handover olmaz; üçüncü kişiye erişim gerekiyorsa `special` grant ve `grant.manage` yolu kullanılır. Owner devrini yapan `chat.assign_owner` sahibi, handover'ı **kendisi yazamaz**; owner devri işlemi, koşulları sağlıyorsa handover'ı sistem eylemi olarak oluşturur (`source=system`, devreden kullanıcı audit'te) veya CEO/Admin açar. Hangi seçenek: ürün sahibi kararı (Açık nokta 6).
d. İptal (`revoked_at`) güncellemesi, yetki olay tablosuna (ADR-007 K-3, INSERT-only) olay yazılarak yapılır.

### 3. CEO/Admin ayrımı ve Admin tavanı (Y-2)
a. Admin'in yetki tavanı CEO tarafından daraltılabilir. Admin kendi tavanını genişletemez.
b. **Alt küme kuralı:** hiçbir verici, kendi **etkin** izin ve kapsam kümesinin (CEO'nun koyduğu tavan dahil) alt kümesi dışında bir şey veremez. Admin, kendisinde olmayan izni (örn. tavanla kısıtlanmış `content.view`) başkasına veremez; kendi kapsamı dışına rol atayamaz.
c. **Admin CEO hesabına dokunamaz:** CEO'nun e-postası, MFA faktörleri, oturumları, durumu (askı/dondurma), rolü ve kapsamı üzerinde Admin hiçbir işlem yapamaz; Admin başka bir Admin'in tavanını da değiştiremez (yalnızca CEO). CEO ve Admin rollerini yalnızca CEO verir/alır [ÖNERİ, onay bekler].
d. **Alarm ve denetim çapası ayarları** (eşikler, alıcılar, çapa sıklığı/hedefi, bildirim kanalları): yalnızca CEO değiştirebilir ve **iki CEO** (biri başlatır, diğeri onaylar; step-up) gerekir; Admin değiştiremez. Değişiklik olayı çapa/alarm kanalına ayrıca bildirilir. Hesap tek CEO'luysa (kurulum durumu, bkz. 5g) değişiklik bekleme süresi + dış kanal bildirimi ile uygulanır.
e. **Varsayılan Admin tavanı** [ÖNERİ, onay bekler]: yeni Admin en az yetkiyle başlar: `chat.view`, `chat.assign_owner` ve `grant.manage` (yalnızca `agent`/`team_lead` rolleri, kendi birim/ekip kapsamında). `content.view`, `system.manage`, `channel.link`, `audit.view` ve CEO/Admin rolü verme **yoktur**; CEO açıkça ekler. Tavan varsayılanı "açıkça verilmeyen = yok".

### 4. CEO örtük yetkileri ve ikinci CEO onayı (Y-1)
a. **CEO'nun yetkileri listelenir, örtük değildir.** CEO rolünün izin satırları izin tablosunda açıkça durur (O-4: izin tabloları taslağı). Öneri [ÖNERİ, onay bekler]: CEO varsayılan olarak `chat.view`, `content.view`, `chat.assign_owner`, `grant.manage`, `system.manage`, `channel.link` taşır (K15-4); `chat.send` ve `chat.send_new` **örtük değildir**, K15-3 uyarınca CEO kendine verir ve bu kayıt audit'e girer; `audit.view` CEO'da [AÇIK] (Açık nokta 7: kendi eylemlerinin audit'ini CEO okuyabilsin mi). Koddaki "CEO ise izin ver" kestirmesi yasaktır; her şey izin tablosundan okunur.
b. **İkinci CEO onayı (önleyici kontrol).** Şu işlemler **ikinci bir CEO'nun** (işlemi başlatandan farklı, aktif MFA'lı, dondurulmamış) onayı ve her iki tarafta step-up olmadan uygulanmaz: (i) CEO veya Admin rolünün verilmesi/alınması, (ii) `grant.manage` ve `system.manage` izinlerinin verilmesi (bir role veya kişiye), (iii) bir CEO'nun MFA faktörünün sıfırlanması/eklenmesi (5. bölüm), (iv) CEO'nun **kendine** herhangi bir yeni izin vermesi, (v) Admin tavanının genişletilmesi, (vi) alarm/çapa ayarı (3d). Onay kaydı (`approval_requests`) isteyen, onaylayan, zaman, gerekçe ve ilgili işlem kimliğini taşır; onaylayan = isteyen olamaz. K15-3 "CEO kendine yetki verebilir" ifadesinin **önleyici kontrole bağlanması** ürün sahibi onayı gerektirir [ÖNERİ, onay bekler]: önceki taslaktaki "yalnızca bildirim" tespit edicidir, önleyici değildir. Onay verilmezse işlem 24 saat sonra düşer.
c. **Tek CEO durumu:** kurulum veya kayıp anında ikinci CEO yoksa (5g) bu işlemler bekleme süresi (öneri 24 saat) + tüm dış kanallara bildirim + emanetçi (5c) onayı ile yapılır; bu durum alarm üretir.
d. Alt işlemler (örn. rutin `chat.view` rol ataması) ikinci onay gerektirmez; yalnızca log + bildirim.

### 5. Kurtarma ve ele geçirme (break-glass) — [ÖNERİ, onay bekler]
**Kapsam: yalnızca "CEO hesabını kurtar".** Break-glass hiçbir koşulda içerik görme, sohbet erişimi, yetki verme (CEO hesabını kurtarmak dışında), gönderme veya dışa aktarma yetkisi vermez.
a. **İzin verilen kurtarma işlevleri (kapalı liste):** bir CEO hesabının MFA faktörünü sıfırlayıp yeniden kaydetmek; dondurulmuş CEO hesabını açmak veya dondurmak; yeni bir CEO hesabı oluşturup aktif CEO sayısını ≥ 2'ye tamamlamak; kurtarma sonrası zorunlu kimlik bilgisi yenileme. Başka işlev oturumda **yoktur** (izin tablosunda `breakglass.*` izin kümesi; diğer izinler oturuma hiç eklenmez).
b. **Normal kurtarma (başka CEO'lar erişilebilir):** CEO'nun MFA cihazı kaybında kalan aktif CEO'lardan **en az ikisinin** (toplam aktif CEO ≥ 3 ise iki; yalnızca iki CEO varsa kalan bir CEO + emanetçi, 5c) onayı + bekleme süresi [ÖNERİ: 72 saat; 24 saat zayıf bulundu]. Bekleme süresince: kurtarılan hesabın eski cihazına, kayıtlı e-postaya ve ayrıca dış kanala (kurum güvenlik adresi/telefon, doğrulanacak mekanizma) bildirim gider; **tüm CEO'lar ve kurtarılan kişi işlemi tek tuşla durdurabilir (veto)**. Bekleme bitince yeni faktör kaydı yapılır; hesap kurtarma sonrası ilk 72 saat [ÖNERİ] `grant.manage`/`system.manage` kullanamaz (kısıtlı mod). Eski oturumlar ve token'lar anında iptal edilir.
c. **Acil durum (tüm CEO'lar erişilemez):** çevrimdışı, mühürlü kurtarma materyali **M-of-N** emanetçiye bölünür: [ÖNERİ, onay bekler] N=3, M=2. Emanetçiler **birbirinden farklı kişilerdir**, hiçbiri CEO değildir ve en az biri CEO hattının dışındadır (örn. hukuk/uyum, IT yöneticisi, yönetim kurulu temsilcisi; kişiler Açık nokta 2). Aynı kişi iki payı tutamaz. Kullanım sırasında her emanetçi **kendi kimliğiyle** (ayrı MFA/WebAuthn veya kimlik doğrulaması, doğrulanacak) onay verir; onaylayan kimlikler (kim, ne zaman, hangi pay) audit'e yazılır. Oturum kısa ömürlü (en çok 1 saat), yalnızca 5a işlevleri, anında alarm (tüm kanallar), tam audit. İş bitince tüm CEO/Admin kimlik bilgileri, MFA ve kurtarma payları yenilenir. Kodlar/paylar depoya veya ajanlara verilmez (kural 7, 8).
d. **Dondurma (freeze) suistimali koruması:** herhangi bir CEO başka bir CEO'nun oturumlarını sonlandırıp hesabı dondurabilir, ancak (i) dondurma anında **diğer tüm CEO'lara ve dondurulana** bildirim gider, (ii) dondurulan CEO 24 saat içinde kalan CEO'lardan en az biri (dondurandan farklı) onaylamazsa dondurma kendiliğinden düşer [ÖNERİ, onay bekler], (iii) dondurmayı kaldırma iki CEO onayı (dondurulan hariç), (iv) bir CEO, 30 günde en çok iki kez dondurma başlatabilir, aşırı kullanım alarm üretir, (v) dondurulan hesap "aktif CEO" sayısına **dahil değildir**.
e. **Onaylayan sayısı kuralı:** bir kurtarma/dondurma onayında sayılabilen onaylayan; aktif, MFA'lı, dondurulmamış, işlemin öznesi olmayan, farklı kişi olmalıdır. Dondurulan, askıdaki, `left` durumdaki veya kendi kurtarması istenen hesap onay sayısına katılmaz.
f. **Değişmez: "organizasyonda aktif, MFA'lı, dondurulmamış CEO ≥ 2" (kurulum sonrası)**. CHECK ile ifade edilemez (başka satırları sayar, write skew: iki işlem eşzamanlı birer CEO'yu düşürüp ikisi de "bir tane kalıyor" görür). Zorlama yolu, üç katman birlikte [ÖNERİ, onay bekler]: (i) **uygulama:** CEO sayısını azaltabilecek her işlem (rol bitirme, askı, `left`, dondurma, MFA faktörü silme) aynı transaction'da `organizations` satırını `SELECT … FOR UPDATE` ile (veya `pg_advisory_xact_lock(org)`) kilitler, sayıyı kilit altında okur ve işlemi **SERIALIZABLE** çalıştırır, serileştirme hatasında yeniden dener; (ii) **veritabanı:** `role_assignments`, `users` ve MFA faktör tablosu üzerinde `DEFERRABLE INITIALLY DEFERRED` **constraint trigger**, commit'te aynı org kilidini alıp sayıyı doğrular ve ihlalde işlemi geri alır (bu, ADR-002 §5'teki "satır değişmezliği tetikleyicisi yok" kararıyla çelişmez; konu satır değişmezliği değil sayısal değişmezdir; ADR-002'ye not düşülmesi gerekir); (iii) **gözlem:** zamanlanmış kontrol sayıyı çapa/alarm hattından bağımsız doğrular, <2 ise alarm.
g. **Kurulum durumu:** sistem ilk CEO ile açılır; ikinci aktif CEO tamamlanana kadar değişmez uygulanamaz. Bu "kurulum durumu" organizasyon üzerinde işaretlenir (`ceo_quorum_enforced_at`), ikinci CEO eklendiği anda değişmez zorunlu olur ve geri alınamaz. Kurulum durumunda yapılan her CEO eylemi alarm üretir; pilot/canlı öncesi ikinci CEO tamamlanması **kapı koşuludur** (ürün sahibi onayı).
h. **Anormallik alarmı:** kendine yetki verme, toplu yetki verme, normal dışı saatte içerik görüntüleme, kısa sürede çok sohbet açma, dondurma/kurtarma başlatma, kısıtlı modda yetki denemesi. Alarm alıcıları ve ayarı 3d kuralına tabidir.

### 6. Yetki kararı ve denetim
a. **Yetki kararı platformda verilir** (`packages/access`), Zoho profilinden değil (kural 4); Zoho yalnızca kullanıcı kimliğini eşler. Her API çağrısında sunucuda hesaplanır, widget beyanına güvenilmez. Zoho'da owner değişikliği, Zoho rolü veya kayıt erişimi hiçbir izin üretmez (1b).
b. **Her adım loglanır** (`audit_logs`, append-only, kural 2): yetki verme/alma/değiştirme, tavan değişikliği, onay istekleri ve onaylar, giriş ve MFA olayları, içerik görüntüleme, gönderme, owner değişikliği, kurtarma kullanımı, reddedilen denemeler. Alanlar ve zincir kuralları ADR-007 K6'dadır (şema, fail-closed, reddedilenlerin ayrı kaydı).

### 7. MFA ve kimlik doğrulama (O-3)
a. MFA zorunludur. **CEO ve Admin için WebAuthn (donanım/platform anahtarı) zorunlu**, TOTP bu iki rolde yedek olarak da kabul edilmez [ÖNERİ, onay bekler]; diğer roller için WebAuthn tercih, TOTP kabul. En az iki faktör kaydı (biri yedek anahtar) CEO/Admin için şart; tek faktörlü hesap CEO/Admin yetkisi kullanamaz.
b. **MFA kaydı ve sıfırlama** yetki olayıdır: yeni faktör ekleme mevcut bir faktörle step-up ister; sıfırlama (faktör kaybı) 5b akışından geçer (CEO için) veya CEO/Admin onayıyla (diğer kullanıcılar için, Admin yalnızca kendi tavanındaki kullanıcılar için); her olay audit + kullanıcıya bildirim. `users.mfa_enabled` boolean yeterli değildir; faktör tablosu gerekir (taslak migration).
c. **Oturum iptali:** rol/kapsam/`grant` değişimi, kullanıcı askısı/`left`, MFA sıfırlama, dondurma ve break-glass sonrası kullanıcının tüm oturum ve widget belirteçleri **anında** iptal edilir. İptal, oturum kayıtlarındaki sürüm sayacı (token_version) üzerinden her istekte sunucuda denetlenir; "belirteç süresi dolana kadar çalışır" kabul edilmez. CEO her kullanıcının, Admin yalnızca kendi tavanındaki kullanıcıların oturumlarını sonlandırabilir; CEO oturumlarını yalnızca CEO sonlandırır.
d. **Oturum süreleri** (D-1) [ÖNERİ, onay bekler]: CEO/Admin boşta 15 dk, mutlak 8 saat; diğer roller boşta 30 dk, mutlak 12 saat; step-up geçerliliği 5 dk ve tek işleme özel; widget belirteci ≤ 15 dk (ADR-007 K1).

### 8. Giden mesaj: yeni numara ve TOCTOU (O-1)
a. `chat.send` **yalnızca mevcut bir sohbete yanıtı** kapsar (K16: yalnızca mevcut sohbetlere yanıt). **Yeni bir numaraya ilk mesaj** (daha önce sohbeti olmayan numara) ayrı izin `chat.send_new` ister; varsayılan **hiçbir rolde yoktur**, açılması CEO onayı + ikinci kişi (4b) + audit; K16 gereği başlangıçta kapalı kalması önerilir [ÖNERİ, onay bekler]. Bu, giden mesajla veri sızdırma yolunu (kendi numarasına/dış numaraya gönderim) daraltır; kalan risk ADR-007 K5'te.
b. **TOCTOU:** gönderim iki aşamadadır (kuyruğa alma ve kanal sağlayıcıya iletme); **iletme anında yetki yeniden hesaplanır** (kullanıcı hâlâ aktif mi, grant iptal edilmedi mi, oturum/belirteç sürümü geçerli mi, kapsam değişmedi mi). Yetki düşmüşse mesaj gönderilmez, `failed(authz_revoked)` olarak kaydedilir. Hız sınırı/kill switch zaten yetkiden bağımsızdır (ADR-007 K4).
c. İçerik görüntüleme ve gönderme aynı yetki servisinden geçer; widget'tan gönderme T-25 havuzundadır, açılırsa aynı kurallar uygulanır (ADR-008 B-5).

### 9. Oturum sınıfları, widget ve Zoho kimlik eşlemesi (O-2)
a. **İki oturum sınıfı:** `panel` (platformda MFA ile açılmış) ve `widget` (Zoho iframe'inde, Zoho kimliğine dayalı kısa ömürlü belirteç). `widget` sınıfı: salt okunur varsayılan; step-up gerektiren işlem (grant, rol, MFA, ayar, dışa aktarma, break-glass) **yapılamaz**; `content.view` yalnızca belirteç önceden MFA ile açılmış bir `panel` oturumuna/cihaz bağına bağlıysa verilir (ADR-008 B-7). Bu bağın ürün kararı (Açık nokta 1, ADR-008) verilene kadar widget'ta `content.view` verilmez [ÖNERİ, onay bekler].
b. **`zoho_user_id` eşlemesi** bir kimliğe bürünme yüzeyidir: eşleme yalnızca CEO (veya `grant.manage` + step-up ile Admin, CEO hesapları hariç) tarafından yapılır/değiştirilir, ikinci bir CEO bildirimi alır, audit'e yazılır; bir kullanıcıya Zoho kimliği bağlanırken Zoho'da hesabın e-postası ile platform e-postasının eşleştiği sunucuda doğrulanır (yöntem doğrulanacak). Aynı `zoho_user_id` iki kullanıcıya bağlanamaz (mevcut UNIQUE); organizasyon kapsamı için ADR-008 riskine bakınız.

## Neden
- Tek hesaba bağlı sınırsız yetki, ele geçirilirse en yüksek hasarı verir; step-up, ikinci kişi onayı ve bildirim bu yüzden vardır. Yalnızca bildirim tespit edicidir; kritik işlemlerde önleyici kontrol (ikinci CEO) gerekir.
- Owner'ın izin vermemesi, Zoho veya sistem atamasının yetki kaydırmasını yapısal olarak engeller; "yetkiyi yalnızca CEO/Admin verir" kuralını delen yolları (owner, handover, Zoho senkronu) tek ilkeyle kapatır.
- Break-glass'ın kapsamını daraltmak, en güçlü yolun kendisinin hedef olmasını engeller.
- Devretmeyi şemada hiç ifade etmemek, devretme hatasını engellemenin en basit yoludur.
- İçerik erişimi geniş olduğu için (CEO ve CRM ekibi) tek koruma izlenebilirlik ve önleyici kontrollerdir.

## Alternatifler
- İçerik görmeyi sistem yönetiminden ayırmak (rapor §13.2): ürün sahibi CEO için kabul etmedi (K15).
- Tek CEO + yalnızca e-posta ile kurtarma: ele geçirmeye açık, reddedildi.
- Yetkiyi Zoho profilinden/owner'ından türetmek: kural 4'e aykırı, reddedildi.
- Owner'a örtük okuma hakkı vermek (eski model): Zoho/sistem atamasıyla yetki kayması, reddedildi.
- CEO'nun kendine verişini yalnızca bildirimle bırakmak: tespit edicidir, önleyici değildir; ikinci CEO onayı önerilir (ürün sahibi kararı).
- "≥ 2 CEO" değişmezini yalnızca uygulamada tutmak: yarış koşulunda delinir; org kilidi + SERIALIZABLE + constraint trigger önerilir.
- Break-glass'ı tüm yetkilerle açmak: tek hedef, reddedildi.

## Riskler ve açık noktalar
- CEO'nun geniş içerik erişimi KVKK açısından hukuk teyidi ister (K7, K14).
- İç tehdit: yetkili kişi içeriği dışarı çıkarabilir; caydırıcılar log, alarm, filigran (ADR-007 K5). İki CEO'nun iş birliği (collusion) bu modelle önlenmez.
- Constraint trigger ve SERIALIZABLE yeniden denemeleri karmaşıklık ve kilit çekişmesi getirir; yalnızca düşük hacimli yetki işlemlerinde kullanılır.
- Emanetçi kişilerin seçimi, saklama yöntemi ve hukuki konumu belirlenmedi (Açık nokta 2).
- Bekleme/onay süreleri, M-of-N ve oturum süreleri öneridir.
- `security` yeniden incelemesi yapılmadı; yazan ve denetleyen aynı olmaz.

## Açık noktalar (ürün sahibi; [AÇIK] olanda varsayım yapılmaz)
1. **[AÇIK] Önleyici ikinci CEO onayı (4b):** CEO'nun kendine yetki vermesi (K15-3) ve rol/`grant.manage` verme ikinci CEO onayına bağlansın mı? Onay verilmezse yalnızca bildirim kalır (zayıf).
2. **[AÇIK] Emanetçiler (5c):** N ve M değerleri (öneri 3/2) ve kimler (CEO dışı, farklı kişiler; ör. hukuk/uyum, IT yöneticisi, yönetim kurulu temsilcisi).
3. **[AÇIK] Bekleme süresi (5b):** 72 saat önerisi kabul mü; kurtarma sonrası kısıtlı mod süresi.
4. **[AÇIK] Admin varsayılan tavanı (3e)** ve CEO/Admin rolünü yalnızca CEO'nun vermesi (3c).
5. **[AÇIK] WebAuthn zorunluluğu** CEO/Admin için (7a); donanım anahtarı tedariki.
6. **[AÇIK] Handover (2c):** önceki owner'a otomatik/sistem eylemi mi, yalnızca CEO/Admin mi? K2 hâlâ VARSAYIM (T-15).
7. **[AÇIK] CEO `audit.view` ve `chat.send` örtüklüğü (4a).**
8. **[AÇIK] Yeni numaraya gönderim (`chat.send_new`)** başlangıçta tamamen kapalı mı (K16 ile uyumlu öneri)?
9. **Doğrulanacak:** WebAuthn/FIDO2 kütüphane ve tarayıcı desteği, dış kanal bildirim mekanizması, emanetçi kimlik doğrulama yöntemi, PostgreSQL deferrable constraint trigger + SERIALIZABLE davranışı (sürüm ADR-002'de doğrulanacak).

## Etkilenen dosyalar ve tablolar (yazılmadı)
Belge: `docs/karar-kaydi.md` (K15 netleşenler için not önerisi), `docs/takip.md` (T-26), ADR-002 (constraint trigger notu), ADR-007, ADR-008. API sözleşmesi (`docs/api/openapi.yaml`): onay isteği, kurtarma, oturum iptali, izin kümesi uç noktaları (ilgili fazda).
Taslak migration listesi (**yazılmadı**, insan onayı sonrası; numaralar öneridir; 0005–0011 ADR-008/009'a ayrılı):
- `0012_authz_permissions`: `roles` CHECK'ine `ceo`, `admin` eklenmesi (CHECK düşürüp yeniden kurma); `permissions`, `role_permissions`, `admin_ceilings`; `role_assignments.assigned_by` kuralı (CHECK/insan atamada zorunlu); `chat_grants` süre CHECK'leri; `authz_events` (INSERT-only, ADR-007 K-3).
- `0013_mfa_sessions`: `mfa_factors` (tür, kayıt zamanı, `revoked_at`), `sessions` (`session_class`, `token_version`, `revoked_at`), `users.status` değer listesine `frozen` (kısıt kararı).
- `0014_approvals_breakglass`: `approval_requests`, `breakglass_sessions`, `custodians` (kimlik/pay metaverisi; materyal tabloda tutulmaz), `organizations.ceo_quorum_enforced_at`; CEO sayısı için deferrable constraint trigger.
