# ADR-007: Güvenlik katmanları (çok kiracılı), iç tehdit, operatör erişimi ve denetim zinciri
Durum: Taslak, **ikinci revizyon (2026-12-06; K17–K21 ve Codex bulguları işlendi)**. `security` yeniden incelemesi, hukuk teyidi ve insan onayı gerekli. Kod ve migration yazılmaz (kural 3, 5). Bağlı: K12–K21, ADR-002, ADR-006 (kim neyi yapar), ADR-008, ADR-009, ADR-010 (QR mimarisi, yazılacak), rapor v2.1 §13.5; `docs/inceleme/2026-12-06-adr-006-007-guvenlik-incelemesi.md`; takip T-27, T-28, T-29.

Etiketler: **[KARAR Kn]** ürün sahibi kararı. **[ÖNERİ]** onay bekler (sayılar pilotta ayarlanır). **[AÇIK]** varsayım yapılmaz ("Açık sorular"). **[doğrulanacak]** resmî kaynakla teyit edilmemiş dış bilgi (kural 9).

## Revizyon notu
| Kaynak | Değişiklik | Durum |
|---|---|---|
| K17 | K0 tenant rolleri/RLS, K3 tenant başına KEK, K6 tenant başına zincir, yeni K10 operatör erişimi | Tasarım; hosting/KMS [AÇIK] |
| K18 (Y-7) | K4: şifreli karantina önerisi **reddedildi**; tüm trafik + grup + kalıcı saklama; telafi kontrolleri; saklama/status/üçüncü kişi açık | Hukuk + T-29b bekler |
| K19 | K4: hat başına Lead hız sınırı (değer [AÇIK]) | Açık |
| Codex T-28 | K0 `izgi_app` daraltma; K4 bağlama/iptal/kill switch; K6 bağımsız doğrulayıcı, tenant zinciri; K10 break-glass; K1 widget MFA şartı | Tasarım |
| K-3, Y-3..Y-6 (önceki) | Kapanışlar korundu, tenant ile genişletildi | Yeniden inceleme |

## Bağlam
Şirket hatlarındaki sohbetler (hasta/sağlık verisi, gruplar dahil, kalıcı) çok kiracılı platformda toplanır; CEO ve CRM ekibinin içerik yetkisi geniştir. Tek katman riski taşıyamaz. İnceleme: veri düzlemindeki tek SQL enjeksiyonu yetki tablolarını yeniden yazabilir; audit zinciri şemada ve imzada eksikti; QR kanalı ek sır ve kişisel veri yüzeyi getirir; SaaS bunlara tenantlar arası sızıntı ve operatör erişimini ekler.

## Katmanlar

**K0. Veritabanı rolleri, RLS ve yetki tablolarının korunması**
- Roller [ÖNERİ]: `izgi_migrator` (sahip, uygulama bağlanmaz), `izgi_app` (veri düzlemi), `izgi_authz` (yalnızca yetki/kimlik değişimi, ayrı havuz), `izgi_audit_writer`, `izgi_audit_reader`, `izgi_verifier` (zincir/çapa, bağımsız ortam, salt okunur), `izgi_ingest` (QR worker, K4). Hiçbirinde `BYPASSRLS`/superuser yok. Roller bootstrap ile oluşur (ADR-002 §2).
- **Tenant izolasyonu:** tüm tablolarda `organization_id`, `FORCE ROW LEVEL SECURITY`; tenant bağlamı işlem başına `SET LOCAL` ile erişim katmanından verilir, bağlamsız sorgu boş döner; havuz modunda (işlem/oturum) bağlam sızması testi; arka plan işi tenant bağlamı olmadan başlamaz. Ayrıntı: çok kiracılı ADR (T-29a).
- **`izgi_app` daraltma (Codex T-28a, K-3):** bugünkü geniş UPDATE yetkisi yeni migration ile kaldırılır. `izgi_app`, `users` üzerinde yalnızca zararsız kolonları (örn. son görülme) UPDATE edebilir; `status`, `email`, `zoho_user_id`, MFA/faktör alanları, `role_assignments`, `roles`, izin tabloları, `admin_ceilings`, `chat_grants`, `channels` (gizli/oturum alanları) üzerinde yalnızca SELECT. Yetki/MFA alanları yalnızca **sınırlı işlemlerle** (davet kabul, faktör ekleme, rol verme/alma, askı, dondurma) ve yalnızca `izgi_authz`'ın çağırdığı SECURITY DEFINER fonksiyonlarla değişir; her fonksiyon aynı transaction'da `authz_events` (INSERT-only) satırını ve gerekiyorsa onay kaydını (ADR-006 7d) doğrulayıp yazar. Mevcut GRANT'lar migration'larda kodla doğrulanır; CI yetki testi: "izgi_app role_assignments'a yazamaz, MFA'yı kapatamaz, bağlamsız okuyamaz".
- **Kalan risk:** `izgi_authz` yolu ele geçerse yetki yazılabilir. Önlem: dar, parametreli fonksiyonlar; onay kaydı olmadan CEO/`grant.manage` değişimini reddetme; bu tablolarda DB düzeyinde DDL/DML denetimi (pgaudit veya eşdeğeri **doğrulanacak**); audit/çapa alarmı.
- Audit okuma kaydı ayrı akışa yazılır, özyineleme oluşmaz (D-4).

**K1. Kimlik ve oturum**
- MFA zorunlu; CEO/Admin için WebAuthn [KARAR K21] (ADR-006 10). Parola tek başına yetmez; oturum süreleri ADR-006 10c; cihaza bağlı belirteç; step-up; rol/grant/MFA değişiminde anında iptal.
- **Davet güvenliği:** belirteç özeti saklanır, tek kullanımlık, tenant+e-postaya bağlı, 72 saat [ÖNERİ]; ayrıntı ADR-006 4. Davet gönderimine oran sınırı ve sıçrama alarmı.
- **Widget (Codex T-28d):** Zoho kimliği sunucuda doğrulanır, belirteç ≤ 15 dk ve iptal edilebilir, `frame-ancestors` yalnızca Zoho alanları (rapor §11.2). **`content.view` yalnızca aynı tenant/kullanıcıdaki, WebAuthn ile açık canlı platform oturumuna cihaz bağıyla bağlı belirteçte** verilir; platform oturumu kapanınca widget belirteci düşer (ADR-006 11e, ADR-008 B-7). Diğer widget işlemleri salt okunur.
- Paylaşılan hesap yok.

**K2. Yetkilendirme:** ADR-006. Her istekte sunucuda (izin ∩ kapsam ∩ tenant), varsayılan ret, IDOR ve çapraz tenant testleri zorunlu.

**K3. Veri koruma**
- `messages.content` ve medya için alan düzeyinde **zarf şifreleme** (ADR-009): **tenant başına ayrı KEK** (KMS/HSM veya gizli yöneticisi, uygulama ortamı dışında), DEK hasta/kayıt bazlı, hastasız sohbette sohbet bazlı (crypto-shredding granülü, ADR-009). Tenant KEK'i başka tenant'ın verisini açmaz; tenant silinince KEK imhası içeriği okunamaz kılar. Şifreleme uygulamada; veritabanı düz metin görmez.
- **Çözme önce audit'e yazılır:** unwrap ve içerik çözme, çağıran kimlik/karar/kapsamla **önce** `access` zincirine yazılır; yazılamazsa çözülmez (fail-closed). Çözme yalnızca `packages/access` onayından sonra ayrı `crypto` modülünden; kimlik başına unwrap hız sınırı ve toplu çözme alarmı. Çözülmüş içerik loga/kuyruğa/önbelleğe/Zoho'ya gitmez.
- `content_hash` düz özet olmaz: ayrı anahtarlı HMAC veya hiç tutulmaz (ADR-009). Arama sızıntı yüzeyi ADR-009'da.
- Telefon/ad gibi kimlik alanları bugün şifresizdir; [ÖNERİ] alan şifreleme + ayrı anahtarlı HMAC blind index; karar verilene kadar "korumasız" riski kayıtlıdır (S5).
- Zoho'ya içerik gitmez (K13). Loglarda içerik/telefon/token maskeli. Ham webhook payload'ı şifreli ve kısa TTL (ADR-009; WAL'da iz kalabilir, imha yalnızca DEK ile güvenilir). Yedekler şifreli, geri yükleme testi (rapor Faz 4). Nesne deposu yolları tenant önekli.

**K4. QR kanalı (K12–K14, K16, K18, K19)**
- **Tüm trafik yansır [KARAR K18]:** hasta eşleşmesi olmayan sohbetler ve **gruplar dahil** her şey alınır, kalıcı saklanır; önceki "şifreli karantina 14 gün, grup/status alınmaz" önerisi reddedildi. Şahsi konuşma yasağı politikadır, teknik denetim değildir (K14). **Telafi kontrolleri:** (i) hat bağlamadan önce çalışan aydınlatma/yazılı onay kaydı zorunlu (ADR-006 9c); (ii) içeride "kısıtlı" işaretiyle filtre/gizleme, silinmez (ADR-006 9d); (iii) gruplar arayüzde işaretli, Zoho'ya/Lead'e gitmez (K19); (iv) erişim yine izin ∩ kapsam ∩ tenant; (v) eşleşmesiz/kısıtlı içerik erişimi loglanır. **Hukuk teyidi gerekir:** m.6 özel nitelikli veri dayanağı, çalışan izleme dayanağı (yazılı onay zayıf), grup üyesi üçüncü kişiler, aydınlatma, m.9 yurt dışı aktarım, ilgili kişi hakları, saklama süreleri/imha (T-29b). Teknik katman bunları çözmez.
- **Oturum sırları:** bağlı cihaz anahtarları (hat klonlama riski) uygulama veritabanında düz durmaz; ayrı gizli deposunda, hat ve tenant başına ayrı anahtarla şifreli; okuma yalnızca ilgili worker kimliğine; her okuma audit; şüphede oturum sonlandırılıp yeniden eşleştirilir.
- **Worker izolasyonu:** hat başına izole worker; DB'ye geniş yol yok. Ya `izgi_ingest` ile tek ham olay tablosuna INSERT (SELECT/UPDATE yok), ya da hat başına kısa ömürlü imzalı belirteçle ayrı ingest uç noktası; seçim [AÇIK] (S6). Worker başka hattın/tenant'ın verisini göremez.
- **Bağlama/yeniden bağlama/iptal (Codex T-28e):** eşleştirme QR'ı taşıyıcı kimlik bilgisidir. `channel.link` step-up (WebAuthn, tek işlem) + aydınlatma kaydı ister; ana hatta ikinci kişi onayı [ÖNERİ, ADR-006 S3]. **Kısa ömürlü, tek kullanımlık bağlama:** eşleştirme oturumu bağlama talebine bağlı, QR yalnızca talebi başlatan oturumda gösterilir, TTL kısa (öneri 2 dk; WhatsApp QR yenilemesi **doğrulanacak**), tekrar kullanılmaz, ekran görüntüsü/log/depoya yazılmaz, oluşan oturum sırrı doğrudan gizli deposuna gider. **Bağımsız iptal:** `channel.revoke` bağlama onayından bağımsız, anında; oturumu sonlandırır ve materyali geçersiz kılar. Bağlama/iptal/yeniden bağlama audit'e yazılır ve tenant CEO'larına bildirilir.
- **Kill switch:** `channel.revoke`/`channel.manage` sahibi, platform kill switch'i (K10) ve otomatik duraklatma (art arda hata, kopma, hız aşımı) hattı durdurur; durduran yeniden başlatamaz.
- **Telefondan yazılan mesajlar:** platformun yetki/hız sınırından geçmez; `messages`'a **kaynak = `device`**, `sender_user_id` NULL, audit `actor_type=device`, hız sayaçlarına dahil, arayüzde "cihazdan gönderildi". Engellenemez; görünürlük sağlanır. Tanımsız yeni bağlı cihazın programatik tespiti **doğrulanacak** (T-23).
- **Gönderim:** yetki (ADR-006) + hız sınırı ve günlük tavan her zaman, yetkiden bağımsız; yeni hatta ısınma; toplu/kampanya yok (K16); yeni numaraya ilk mesaj ayrı izin.
- **Spam seli (K19):** hat başına günlük otomatik Lead sınırı; aşılınca yeni numaralar yalnızca izgi'de "CRM onayı bekleyen" kalır, Zoho'da Lead açılmaz, alarm; değer [AÇIK] (S4). Mükerrer koruma: önce Zoho'da arama/upsert [doğrulanacak].
- QR kütüphaneleri sürüm sabitli, lisans/güvenlik taramalı, ayrı inceleme olmadan güncellenmez (T-23).

**K5. İç tehdit ve dışa aktarma**
- Toplu dışa aktarma/kopyalama/tüm geçmişi indirme varsayılan yok; ayrı yetki + ikinci kişi onayı + gerekçe + log; çıktı imzalı, süreli, kullanıcıya bağlı. Sızdırma kanalları: dışa aktarma, kopyala/yapıştır, yazdırma, medya indirme, API yanıtı, giden mesaj (ADR-006 13), ekran fotoğrafı; ilk dördü yetki + log + filigran + oran sınırı, giden mesaj ADR-006 13, fotoğraf caydırmayla ele alınır.
- İçerik görüntülemeye hız sınırı ve anormallik alarmı (çok sohbet, normal dışı saat, sahibi olmadığı hat); CEO/Admin için de eşik vardır, muafiyet yok [ÖNERİ, değer pilotta].
- **Filigran (onaylı, 2026-12-06):** görünür (kullanıcı + zaman, silik çapraz) ve görünmez kullanıcıya özgü işaret; tek başına kanıt değil; medya filigranı etkinliği **doğrulanacak**. Yazdırma stilinde içerik gizli. Ekran görüntüsü engeli yok (bilinçli): strateji caydırma + izlenebilirlik. Medya bağlantıları kullanıcıya bağlı ve kısa ömürlü.
- Alarm alıcıları: tenant CEO'ları ve tenantın uyum iletişim kişisi (S3); CEO kendi eylemine alarm gelirse diğer CEO'lara bildirilir; alarm/çapa ayarı iki CEO (ADR-006 7).

**K6. Denetim ve değişmezlik** (ADR-002 "hash zincirini kim hesaplar" sorusunun yanıtı)

*Şema (taslak).* `audit_logs`'a: `organization_id` (zorunlu, bileşik FK), `chain_id`, `seq` (`UNIQUE (organization_id, chain_id, seq)`; sıralama `seq` ile, `now()`/`bigserial` ile değil), `actor_type` (`user|system|worker|zoho|device|operator|break_glass`), `source`, `reason` (yetki/içerik eylemlerinde zorunlu), `session_id`, `request_id`, `key_id`, `hash_version`. `metadata` içerik/telefon/token taşımaz (kontrol testi).
- **Tenant başına zincir [KARAR yönü K17, ÖNERİ ayrıntı]:** her tenantın kendi zincirleri vardır: `authz` (düşük hacim: yetki, MFA, break-glass, çapa, imha, operatör/destek erişimi) ve `access` (yüksek hacim: içerik görüntüleme, gönderme, çözme). Tenantlar arası zincir paylaşılmaz; bir tenantın kilit çekişmesi ötekini etkilemez. Ayrıca `platform` zinciri operatör eylemlerini taşır; tenant'a dokunan her operatör eylemi tenantın `authz` zincirine de yazılır (tenant CEO'su görür).
- **Kanonik serileştirme:** `row_hash = HMAC(key[key_id], hash_version ‖ organization_id ‖ chain_id ‖ seq ‖ önceki_hash ‖ kanonik_içerik)`; sabit alan sırası, UTF-8, UTC mikrosaniye, JSON kanonikleştirme (RFC 8785 JCS benzeri, **doğrulanacak**), alan uzunluk/ayırıcı ön ekleri; sürümler referans test vektörleriyle CI'da korunur.
- **Fork önleme:** `audit_chain_heads` (tenant, zincir, son `seq`, son hash) yazmada `FOR UPDATE`; `UNIQUE (…, prev_hash)`; yalnızca `izgi_audit_writer` günceller.
- **Fail-closed:** başarılı eylemin audit'i aynı transaction'da; yazılamazsa eylem geri alınır. İçerik çözmede çözmeden önce yazılır.
- **Reddedilenler:** `audit_denied_logs` (ayrı, INSERT-only, oran sınırlı/özetli); yazım hatası işlemi durdurmaz ama alarm üretir.
- **HMAC uygulama dışında:** anahtar uygulama sürecinde/ortam değişkeninde yok; KMS/HSM MAC işlemi veya yalnızca imzalama yapan ayrı **audit imzalama servisi** [doğrulanacak]. Anahtar tenant başına türetilir (`key_id`). Uygulama ele geçse sahte yeni kayıt ekleyebilir ama **geçmişi sessizce yeniden yazamaz**; sınır kabul edilir.
- **Çapa:** zincir başları (tenant, seq, hash, zaman) saatlik ve olay anında (CEO/Admin rolü, break-glass, MFA sıfırlama, çapa/alarm ayarı, imha, kurtarma, hat bağlama/iptal) **HMAC'ten farklı asimetrik anahtarla** imzalanır (özel anahtar KMS/HSM; algoritma doğrulanacak), yazma-bir-kez (object lock) depoya ve doğrulayıcıya gider; **tenantın uyum kişisine kendi tenantının çapası da iletilir**. RFC 3161 zaman damgası (Türkiye sağlayıcısı doğrulanacak) isteğe bağlı.
- **Bağımsız doğrulayıcı (Codex T-28):** doğrulayıcı, **uygulamadan ve onu işleten ekipten bağımsız çalışan ayrı bir süreçtir**: ayrı kimlik, ayrı hosting hesabı/ortamı, salt okunur `izgi_verifier`, kendi çapa kopyası; kodu ve dağıtımı uygulama dağıtım hattından ayrı; yalnızca `platform.security` rolü yönetir. SaaS'ta bu, **platform operatörünün ayrı bir doğrulama sürecidir**; kopma, atlanan `seq`, çapa uyuşmazlığı, imza hatasında hem platform güvenliğine hem ilgili tenantın CEO'larına/uyum kişisine alarm gider. **Tenant CEO'su kendi şirketinin audit'ini** (zincir, çapa, doğrulama sonucu) görür ve genel doğrulama anahtarıyla kendisi de doğrulayabilir; başka tenant'ın audit'ini göremez. Kalan risk: doğrulayıcı ile uygulama aynı kurumun işletmesinde kalırsa bağımsızlık kurumsaldır, teknik değildir; dış doğrulayıcı seçeneği S2.
- **Anahtar rotasyonu:** yıllık ve şüphe anında; rotasyon kaydı eski anahtarla imzalı; eski anahtarlar yalnızca doğrulama; sızıntıda aralık "güvenilmez" işaretlenir (çapa yine kapsar).
- Audit tabloları yedeklenir; geri yüklemede çapaya karşı doğrulama tatbikatı (rapor Faz 4).

**K7. Uygulama ve ağ**
- Webhook: imza, tekrar koruması, hız sınırı (ADR-003); dış çağrılar host allowlist, yönlendirme yok. İmzası doğrulanamayan gövde kalıcı yazılmaz (yalnızca sayaç/başlık, boyut sınırı; O-6). Meta/WAHA imza başlıkları **doğrulanacak**.
- CSP, `nosniff`, güvenli `Content-Disposition`, SSRF/girdi doğrulama, OWASP ASVS testi. Gizli yönetimi: repo ve ajanlara gizli verilmez (kural 7, 8), CI sır taraması; gerçek veri deseni kontrolü ayrı iş (D-3).

**K8. İzleme ve olay müdahale**
- Ayrı, değiştirilemez güvenlik olayı akışı; alarm: yetki değişikliği, kendine yetki verme, break-glass/destek erişimi, MFA sıfırlama, dondurma, hat bağlama/kopma/iptal, cihazdan gönderim artışı, zincir bozulması, çapa gecikmesi, anormal içerik erişimi, toplu çözme, tenantlar arası erişim reddi sıçraması, toplu owner değişimi.
- Olay müdahale: sorumlu, iletişim; KVKK ihlal bildirimi (Kurul süresi hukukla teyit; yaygın bilgi "en kısa sürede, 72 saat", **doğrulanacak**); SaaS'ta ihlal bildirimini tenant (veri sorumlusu) yapar, platform (veri işleyen) tenanta süresiz gecikmeden bildirir (sözleşme, hukuk). Runbook ve sızma/yedek tatbikatı pilot öncesi.

**K9. Geliştirme ve ajan güvenliği:** kritik alanlarda insan incelemesi, yazan ≠ denetleyen, ajanlara canlı hesap/anahtar yok.

**K10. Operatör erişimi ve break-glass (K17, K21; yetki tarafı ADR-006 3)**
- **İlke:** operatör müşteri sohbet içeriğini göremez [KARAR K17]. Teknik karşılık: (i) tenant KEK'i yalnızca uygulama iş yükü kimliğine unwrap izni verir, operatör kimliklerine yok (KMS politikası); (ii) RLS ile operatör DB kimliği tenant bağlamsız satır görmez; (iii) üretim veritabanına doğrudan operatör oturumu yok, yalnızca break-glass; (iv) imzalı sürüm, iki kişili dağıtım onayı, değişmez imaj; (v) operatör arayüzü meta veri ve sayaçla sınırlı, içerik alanı yok. **Dürüst sınır:** dağıtım yetkisi teorik olarak içeriğe giden kod yolu yazabilir; tam engel yalnızca tenant-yönetimli anahtarla (BYOK/HYOK) olur [AÇIK, ADR-006 S6]. (iv) bu sınırı daraltır, kapatmaz.
- **Break-glass kapsamı (kapalı liste):** (a) onaylı bir tenant CEO hesabı kurtarma işlemini yürütme (ADR-006 11c); (b) altyapı acil durumu (hat toplu durdurma, anahtar rotasyonu, hizmet kurtarma). İçerik görme, sohbet erişimi, yetki verme (CEO kurtarma dışı), gönderme, dışa aktarma, KEK unwrap **yoktur**; oturumda yalnızca `breakglass.*` izinleri bulunur.
- **Onaylayan kimlikler:** (a) için tenantın kurtarma kişilerinden M-of-N (ADR-006 7f), her biri kendi WebAuthn'iyle; ek olarak platform tarafında istekçi ve onaylayan **iki farklı operatör** (farklı rol; kendi kendini onaylayamaz). (b) için iki farklı `platform.*` kimliği ve tenantlara bildirim. Her onaylayanın kimliği, zamanı ve payı iki tarafın zincirine yazılır.
- **Tek kullanımlık kod:** onaylar tamamlanınca sistem, tenant, işlev kümesi ve istekçi kimliğine bağlı, ≥ 128 bit **tek kullanımlık kod** üretir; yalnızca özeti saklanır; istekçiye bant dışı iletilir; ömrü ≤ 15 dk, kullanımda tüketilir; ikinci kullanım denemesi alarm ve iptaldir. Oturum ≤ 1 saat [ÖNERİ], yeniden açma yeni onay ister.
- **Anında iptal:** herhangi bir onaylayan, herhangi bir tenant CEO'su ve `platform.security` oturumu tek işlemle iptal edebilir; iptal, `token_version` ve KMS izninin kaldırılmasıyla her istekte denetlenir (önbellek ≤ 5 sn). Tüm kanallara anında alarm, tenant CEO'larına ve uyum kişisine bildirim; süre dolunca kendiliğinden kapanır.
- **Sonrası:** break-glass kullanımı çapayı tetikler (K6); kullanımdan sonra kurtarılan hesabın faktörleri ve kurtarma payları yenilenir; tenant rapor alır.
- **Destek erişimi (ADR-006 3d):** tenantın açtığı süreli, içeriksiz kapsam; `support_grant` tenant tarafından anında iptal edilir; kullanım tenantın zincirinde.

## Neden
- Veri düzlemi bağlantısının yetki tablolarına yazamaması, tek SQL enjeksiyonunun CEO yapmasını engeller.
- Tenant başına KEK ve zincir, bir tenantın ele geçirilmesinin ötekine yayılmasını sınırlar ve tenant silinmesini (crypto-shredding) mümkün kılar.
- Doğrulayıcının uygulamadan bağımsız olması, hem veritabanı hem uygulama ele geçse de geçmiş değişikliğin tespit edilmesini sağlar.
- Operatör break-glass'ının kapsamı, iki ayrı onay tarafı, tek kullanımlık kod ve anında iptal; en güçlü yolun kendisinin hedef olmasını azaltır.
- QR'da en olası kayıp numara kısıtlamasıdır; yetki bunu çözmez, hız sınırı ve kill switch bağımsızdır.

## Alternatifler
- Satır değişmezliği tetikleyicisi: imhayı (`legal_erase`) imkânsızlaştırır (ADR-002 §5).
- Anahtarı DB/uygulamada tutan zincir, çapayı HMAC ile aynı anahtarla imzalamak: reddedildi.
- Tek paylaşımlı zincir: tenantlar arası kilit çekişmesi ve sızıntı; tenant başına zincir önerildi.
- Operatöre içerik break-glass'ı: reddedildi (K17); eşleşmesiz trafiğe şifreli karantina: reddedildi (K18).
- QR worker'ına geniş DB yetkisi: yatay yayılım; reddedildi.

## Riskler
- Hukuk teyidi (K7, K14, K18, T-29b): tüm trafik ve grup saklama, çalışan izleme, üçüncü kişiler, m.6/m.9, saklama süreleri; veri işleyen sözleşmesi.
- Anahtar aracı, hosting (Türkiye, K9) ve zaman damgası sağlayıcısı seçilmeden K0/K3/K6/K10 uygulanamaz; KMS erişilemezse içerik çözülemez (fail-closed), kurtarma prosedürü şart.
- Tenant başına KEK/zincir işletme karmaşıklığı getirir; `FOR UPDATE` yazma verimini sınırlar (pilot ölçümü).
- `izgi_authz`, audit imzalama servisi, break-glass yolu yüksek değerli hedeflerdir; ayrı inceleme gerekir.
- Eşikler öneridir; yanlış alarm gürültüsü pilotta ayarlanır. ADR-002/009'a çapraz not gerekir (roller, RLS, `hash_version`, alan şifreleme).

## Açık sorular (ürün sahibi; varsayım yapılmaz)
- **S1** Hosting ve anahtar yönetimi aracı (KMS/HSM, WORM depo, TSA); tenant-yönetimli anahtar (BYOK/HYOK) hedefi (ADR-006 S6 ile).
- **S2** Bağımsız doğrulayıcı kimin işletmesinde: platform içi ayrı ekip mi, dış denetçi mi; tenantın "uyum kişisi" kim (CEO'ya raporlayan bağımsız sayılmaz).
- **S3** Çapa sıklığı (öneri saatlik + olay anında) ve alarm alıcıları; `channel.link` ikinci kişi onayı kapsamı (ADR-006 S3).
- **S4** Hat başına günlük otomatik Lead sınırı değeri; WhatsApp Status alınıp alınmayacağı (K18/T-29); saklama süreleri/imha ve grup üyesi üçüncü kişiler politikası (hukuk).
- **S5** Telefon/ad gibi kimlik alanlarının şifrelenmesi (blind index) kapsamı.
- **S6** Worker ingest yolu: dar DB rolü mü, ayrı ingest uç noktası mı.
- **Doğrulanacak:** KMS/HSM MAC ve asimetrik imza, TSA Türkiye sağlayıcısı, pgaudit/eşdeğeri, JSON kanonikleştirme kütüphanesi, WhatsApp QR yenileme süresi, bağlı cihaz listesinin programatik denetimi, grup/status ayırt etme, medya filigran etkinliği, KVKK ihlal bildirim süresi ve m.6/m.9 rejimi, veri işleyen sözleşme şartları.

## Etkilenen dosyalar ve tablolar (yazılmadı)
Belge: ADR-002 (ek roller, RLS, zincir yanıtı), ADR-006, ADR-008, ADR-009, ADR-010; `docs/karar-kaydi.md` K8 notu (K18 ile güncellenmeli); `docs/takip.md` T-27/T-28/T-29.
Taslak migration (**yazılmadı**, insan onayı sonrası; numaralar öneri; 0005–0007 ADR-008, 0008–0011 ADR-009, 0012–0014 ve 0018 ADR-006):
- `0015_db_roles_grants_authz_events`: kolon düzeyi GRANT/REVOKE (`izgi_app` daraltma), `BYPASSRLS`'siz roller, `FORCE RLS`, `authz_events` (INSERT-only), SECURITY DEFINER iskeleti.
- `0016_audit_chain_columns`: `audit_logs` yeni alanlar (`organization_id`, `chain_id`, `seq`, `actor_type`, `source`, `reason`, `session_id`, `request_id`, `key_id`, `hash_version`), `audit_chain_heads`, `audit_denied_logs`, `audit_anchors`, benzersizlik kısıtları (mevcut satırlar yalnızca sahte test verisi, kural 1).
- `0017_qr_secrets_and_ingest`: `channel_secrets` referansı (materyal tabloda değil), `channel_link_sessions` (tek kullanımlık, TTL, onay), `device_ingest_events`, `messages.origin` (`platform|inbound|device`), `izgi_ingest` yetkileri.
- `0019_operator_breakglass_keys`: `breakglass_codes` (özet, TTL, tüketim), tenant KEK referansları, `operator_events`.
