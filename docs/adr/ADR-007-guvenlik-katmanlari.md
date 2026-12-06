# ADR-007: Güvenlik katmanları (derinlemesine savunma), iç tehdit ve denetim zinciri
Durum: Taslak, revize edildi (2026-12-06; `security` bulguları işlendi). **`security` yeniden incelemesi, hukuk teyidi ve insan onayı gerekli.** Kod ve migration yazılmaz (kural 3, 5). Bağlı kararlar: K12–K16, ADR-002, ADR-006, ADR-008, ADR-009, rapor v2.1 §13.5. İnceleme: `docs/inceleme/2026-12-06-adr-006-007-guvenlik-incelemesi.md`.

Etiketler: **[ÖNERİ, onay bekler]** ürün sahibi onayı gerektirir. **[AÇIK]** olanda varsayım yapılmaz. **doğrulanacak** = resmî kaynakla teyit edilmemiş dış bilgi (kural 9). Sayısal eşikler öneridir, pilotta ölçülerek ayarlanır.

## Revizyon notu (2026-12-06)
| Bulgu | Nasıl kapandı | Durum |
|---|---|---|
| K-3 | K0 (yeni): kolon düzeyi GRANT, dar DB rolleri, INSERT-only `authz_events`, yetki değişimi yalnızca dar kimlikten ve SECURITY DEFINER fonksiyonlarla | Kapandı (tasarım); DB denetimi (pgaudit) doğrulanacak; kalan risk: dar kimliğin kendisinin ele geçirilmesi |
| Y-3 | K6 baştan yazıldı: şema alanları, kanonik serileştirme, sıralama/fork önleme, fail-closed, reddedilenlerin ayrı kaydı | Kapandı (tasarım) |
| Y-4 | K6: HMAC uygulama dışında (KMS/ayrı imzacı), saatlik ve olay-duyarlı asimetrik imzalı çapa, bağımsız doğrulayıcı, anahtar rotasyonu | Kapandı (tasarım); "uyum sorumlusu" kimliği ve hosting/KMS seçimi [AÇIK] |
| Y-5 | K3: zarf şifreleme (KEK + hasta/sohbet başına DEK), çözme çağrısı önce audit'e, `content_hash` HMAC, diğer alanlar | Kapandı (tasarım); kapsam ve alan listesi ADR-009 ve ürün sahibi ile |
| Y-6 | K4: oturum sırları, `channel.link` izni + step-up + ikinci kişi, tek kullanımlık QR, worker'a dar ingest kimliği, telefondan yazılan mesaj `source=device` | Kapandı (tasarım); cihaz listesi denetimi doğrulanacak |
| Y-7 | K4 (yeni): eşleşmesi olmayan trafik için kalıcı saklama yok / şifreli karantina önerisi; K8 ile uyum ürün sahibine onay sorusu | **Açık (ürün sahibi + hukuk)**: teknik taslak var, K8 varsayılanıyla çelişkisi onay bekler; hukuki konular (m.6, aydınlatma, çalışan izleme, m.9) teknikle çözülmez |
| O-1 | K5: giden mesajla sızdırma ve yeni numara ayrı yetkisi (ADR-006 8) ile bağlandı; dışa aktarma kanalları sayıldı | Kısmen |
| O-3 | Oturum iptali ADR-006 7c ile bağlandı | Kapandı |
| O-6, O-7, D-2, D-3, D-4, D-5 | İlgili katmanlarda açık madde olarak not edildi | Kısmen/açık |
Ürün sahibine açık sorular: bkz. "Açık noktalar".

## Bağlam
Ürün, şirket hattındaki hasta sohbetlerini platformda toplar; CEO ve CRM ekibi geniş içerik yetkisine sahiptir. Tek bir katman tüm riski taşıyamaz. Bu ADR, ADR-006'dan açık kalan üç noktayı (iç tehdit/dışa aktarma, audit zinciri, hukuk bağımlılığı) kapatır ve katmanları tanımlar. İnceleme, veri düzlemindeki tek bir SQL enjeksiyonunun yetki tablolarını yeniden yazıp CEO yapabileceğini, audit zincirinin şemada ve imzada eksik olduğunu ve QR kanalının ek sır ve kişisel veri yüzeyi getirdiğini gösterdi.

## Katmanlar

**K0. Veritabanı rolleri ve yetki tablolarının korunması (K-3)**
- ADR-002'deki iki rol (sahip/migration, `izgi_app`) yetersizdir. [ÖNERİ, onay bekler] roller: `izgi_migrator` (sahip; uygulama bağlanmaz), `izgi_app` (veri düzlemi: sohbet, mesaj, kuyruk), `izgi_authz` (yalnızca yetki/kimlik değişimi, sadece grant servisinin bağlantı havuzunda), `izgi_audit_writer` (yalnızca audit INSERT ve zincir başı), `izgi_audit_reader` (audit SELECT), `izgi_verifier` (zincir ve çapa için salt okunur, bağımsız ortam), `izgi_ingest` (QR worker için, bkz. K4). Roller bootstrap ile oluşturulur (ADR-002 §2); kimlik bilgileri ortam bazındadır; ayrı bağlantı havuzları.
- **Kolon düzeyi GRANT:** `izgi_app`, `users` üzerinde yalnızca zararsız kolonları (örn. son görülme) UPDATE edebilir; `status`, `email`, `zoho_user_id`, MFA ile ilgili alanlar ile `role_assignments`, `roles`, izin tabloları, `admin_ceilings`, `chat_grants` ve `channels` (gizli/oturum alanları) üzerinde `izgi_app`'in INSERT/UPDATE/DELETE yetkisi yoktur, yalnızca SELECT. GRANT'lar migration'da açıkça yazılır ve CI'da yetki testiyle doğrulanır ("izgi_app role_assignments'a yazamaz").
- **Yetki olay tablosu (INSERT-only):** `authz_events` her yetki/kimlik değişimini (rol verme/alma, grant, tavan, MFA, askı, dondurma, owner kuralı değişimi) olay olarak tutar; UPDATE/DELETE yok (ADR-002 deseni). Güncel durum tablolarındaki (`role_assignments`, `chat_grants`) değişiklik **yalnızca** `izgi_authz` kimliğinin çağırdığı SECURITY DEFINER fonksiyonlarla yapılır; fonksiyon aynı transaction'da `authz_events` satırını, gerekiyorsa onay kaydını (ADR-006 4b) doğrular ve yazar; olay yazılmadan durum değişmez. Böylece veri düzlemindeki SQL enjeksiyonu yetki yükseltemez.
- **Kalan risk (dürüst not):** `izgi_authz` yolu ele geçirilirse hâlâ yetki yazılabilir. Önlem: fonksiyonların dar ve parametreli olması, onay kaydı olmadan CEO/`grant.manage` değişimini reddetmesi, bu tablolardaki DDL/DML'nin DB düzeyinde ayrıca denetlenmesi (pgaudit veya eşdeğeri, **doğrulanacak**; hosting ve sürüm seçimine bağlı) ve audit/çapa alarmı (K6, K8).
- Audit okuma özyinelemesi (D-4): audit'i okuyan işlem de kayıt üretir; yazma/okuma ayrı roller, okuma kaydı ayrı akışa yazılır, sonsuz döngü oluşmaz.

**K1. Kimlik ve oturum**
- MFA zorunlu; CEO/Admin için WebAuthn zorunlu (ADR-006 7). Parola tek başına yetmez.
- Oturum kısa ömürlü (sayılar ADR-006 7d); cihaza/IP'ye bağlı belirteç; yetki değiştiren veya içerik dışa aktaran işlemde yeniden doğrulama (step-up); rol/grant/MFA değişiminde oturum anında iptal (ADR-006 7c).
- Widget: Zoho kimliği sunucuda OAuth/sunucu API ile doğrulanır, kısa ömürlü (≈15 dk) iptal edilebilir belirteç, `frame-ancestors` yalnızca Zoho alanları (rapor §11.2); oturum sınıfı `widget` step-up işlemi yapamaz (ADR-006 9).
- Paylaşılan hesap yok; her kişi kendi hesabıyla.

**K2. Yetkilendirme** — ADR-006. Her istekte sunucuda hesaplanır (erişim = izin ∩ kapsam), varsayılan ret, IDOR testleri zorunlu.

**K3. Veri koruma (Y-5)**
- `messages.content` ve medya için alan düzeyinde **zarf şifreleme** (ADR-009): ana anahtar **KEK**, KMS/HSM veya gizli yöneticisinde, uygulama ortamı dışında; **DEK hasta/kayıt bazlı, hastası olmayan sohbet için sohbet bazlı** (crypto-shredding granülü; kapsam kararı ADR-009 Açık nokta 2). DEK, KEK ile sarılı saklanır. Şifreleme yalnızca uygulamada, veritabanı düz metin görmez.
- **Çözme çağrısı önce audit'e yazılır:** DEK çözme (unwrap) ve içerik çözme; çağıran kimlik, yetki kararı ve kapsamla birlikte **önce** `access` zincirine yazılır (K6); audit yazılamazsa çözme yapılmaz (fail-closed). Çözme yalnızca `packages/access` onayından sonra, ayrı bir `crypto` modülü üzerinden olur; modül kimlik başına unwrap hız sınırı uygular (toplu çözme alarmı). Çözülmüş içerik loga, kuyruğa, önbelleğe, Zoho'ya gitmez.
- `content_hash` düz özet olmaz: ayrı anahtarlı HMAC veya hiç tutulmaz (ADR-009 A-4, Açık nokta 6); çıplak hash sözlük saldırısına açıktır, yasak.
- Arama: şifreli içerik tam metin aramayı kısıtlar; blind index sızıntı yüzeyi ekler, karar ADR-009 Açık nokta 8'dedir.
- **Diğer alanlar:** telefon (`contacts.phone_e164`), ad ve benzeri kimlik alanları bugün şifresizdir (arama/eşleşme gerektirdiği için). [ÖNERİ, onay bekler] alan şifreleme + eşleşme için ayrı anahtarlı HMAC blind index; sızıntı ve imha etkileriyle birlikte ADR-009'da değerlendirilir. Karar verilene kadar bu alanlar "korumasız" olarak risk kaydında kalır.
- Zoho'ya içerik gitmez (K13). Loglarda içerik, telefon ve token maskelenir.
- Ham webhook payload'ı (T-22) şifreli saklanır (ADR-009 B), kısa TTL ile arındırılır; kalıcı kayıt yalnızca şifreli `messages`'ta. Yedek/WAL'da arındırma izi kalabilir (O-6): imha yalnızca DEK yoluyla güvenilirdir.
- Yedekler şifreli; geri yükleme testi (rapor Faz 4).

**K4. QR kanalı (Y-6, Y-7)**
- **Oturum sırları:** QR bağlı cihaz oturum anahtarları (hat klonlama riski) uygulama veritabanında düz durmaz; ayrı gizli deposunda, hat başına ayrı anahtarla şifreli; okuma yalnızca ilgili worker kimliğine açık; her okuma audit'e yazılır; sızıntı şüphesinde hat oturumu sonlandırılır ve yeniden eşleştirilir.
- **Worker izolasyonu ve dar ingest kimliği:** her hat ayrı izole worker'dadır. Worker'ın veritabanına **geniş bir yolu yoktur** [ÖNERİ, onay bekler]: ya yalnızca `izgi_ingest` rolü ile tek bir ham olay kuyruğu tablosuna INSERT (SELECT/UPDATE yok, yetki tablolarına erişim yok), ya da hat başına kısa ömürlü imzalı belirteçle ayrı bir ingest uç noktası (seçim `security` incelemesinde, Açık nokta 6). İkisinde de worker başka hattın verisini veya kimlik tablolarını göremez.
- **Eşleştirme (hat bağlama) bir yetkidir:** QR kodu, hattı platforma bağlayan **taşıyıcı bir kimlik bilgisi**dir. Yeni `channel.link` izni yalnızca CEO (ve CEO'nun açıkça tavanına koyduğu Admin) taşır; kullanımı **step-up + ikinci kişi onayı** (ikinci bir CEO/Admin, ADR-006 4b mantığı) gerektirir [ÖNERİ, onay bekler]. Hat bağlama/ayırma audit'e (`channel.link`, `channel.unlink`) yazılır ve alarm üretir.
- **Tek kullanımlık QR:** eşleştirme oturumu hat bağlama talebine bağlıdır; QR yalnızca talebi başlatan oturumda gösterilir, kısa TTL (öneri 2 dk; WhatsApp'ın kendi QR yenilemesi **doğrulanacak**), tekrar kullanılamaz; ekran görüntüsü/log/depoya yazılmaz; süre dolunca veya eşleşince geçersiz sayılır; sonuçta oluşan oturum sırrı doğrudan gizli deposuna gider.
- **Telefondan yazılan mesajlar:** bağlı cihaz çok cihazlı çalıştığı için hat sahibi/çalışan telefondan da yazabilir; bu mesajlar platformun yetki ve hız sınırından geçmez. Bu mesajlar `messages`'a **kaynak = `device`** ile yazılır (`messages`'ta bugün `source` kolonu yoktur, yalnızca `sender_user_id` ve `source_ref`; yeni kolon veya değer listesi migration gerektirir, aşağıda), `sender_user_id` NULL kalır (bir platform kullanıcısına atfedilmez), audit'e `actor_type=device` ile düşer, hız sayaçlarına dahil edilir ve arayüzde "cihazdan gönderildi" işaretlenir. Teknik olarak engellenemez; tespit ve görünürlük sağlanır. Hatta tanımsız yeni bir bağlı cihaz eklenmesinin programatik tespiti **doğrulanacak** (T-23).
- **Gönderim:** yetki (ADR-006) + **hız sınırı ve günlük tavan her zaman**, yetkiden bağımsız; yeni hatta ısınma kuralı; toplu/kampanya gönderimi kapalı (K16); yeni numaraya ilk mesaj ayrı izin (ADR-006 8a).
- **Kill switch:** bir yönetici hattı anında durdurabilir; şüpheli davranışta (art arda hata, kopma) otomatik duraklatma.
- QR kütüphaneleri sürüm sabitli, lisans ve güvenlik taramalı, ayrı inceleme olmadan güncellenmez (T-23).
- **Hasta eşleşmesi olmayan trafik (Y-7), ONAY SORUSU, [AÇIK]:** K8 varsayılanı "tam denetim, allowlist opsiyonel (varsayılan tüm trafik)" der. Bağlı hat üzerindeki **hasta olmayan üçüncü kişilerin** (aile, tedarikçi, eski/yanlış numara) sohbetleri de içeri akabilir (K14 kişisel konuşma beklenmediğini söylese de teknik olarak filtre yoktur). Öneri [ÖNERİ, onay bekler]: (i) **hasta eşleşmesi yoksa kalıcı saklama yok**: sohbet `unmatched` olarak yalnızca şifreli karantinada (sohbet kapsamlı DEK, ADR-009 A-3) kısa süre tutulur (süre hukuk kararı, öneri 14 gün), görünürlüğü dar bir eşleştirme rolüyle sınırlıdır, süre dolunca ADR-009 C-7 uyarınca KVKK sorumlusu onayına giden imha kuyruğuna alınır (sessiz otomatik imha yok); (ii) eşleşme olursa karantina bağı normal sohbete dönüşür; (iii) grup sohbeti, durum (status) ve yayın listesi kayıtları varsayılan olarak **hiç alınmaz** (kütüphanenin bunu ayırt edebilmesi **doğrulanacak**). Bu, ADR-008 A-3'ün "eşleşmemiş sohbet de tam sohbettir" ifadesini ve K8'in "varsayılan tüm trafik" ifadesini daraltır; **ürün sahibi onayı olmadan uygulanmaz**. Hukuki sorular (m.6 özel nitelikli veri dayanağı, aydınlatma, çalışan izleme dayanağı, m.9 yurt dışı aktarım, ilgili kişi hakları, saklama): **hukuk teyidi gerekir**, teknik katman bunları çözmez.

**K5. İç tehdit ve dışa aktarma kontrolü** (ADR-006 açık noktası 1)
- Toplu dışa aktarma, kopyalama veya tüm geçmişi indirme varsayılan olarak yoktur. Dışa aktarma ayrı yetki + ikinci kişi onayı + gerekçe + log gerektirir; çıktı imzalı, süreli ve kullanıcıya bağlı. Sayılan sızdırma kanalları: dışa aktarma, kopyala/yapıştır, yazdırma, medya indirme, API yanıtları, giden mesajla (yeni/kendi numarasına) sızdırma (ADR-006 8) ve ekran fotoğrafı; ilk dördü yetki + log + filigran + oran sınırıyla, giden mesaj ADR-006 8 ile, fotoğraf caydırmayla ele alınır.
- İçerik görüntülemeye hız sınırı ve anormallik alarmı: kısa sürede çok sayıda farklı sohbet açma, normal dışı saat, sahibi olmadığı hat. [ÖNERİ: kullanıcı başına saatte N farklı sohbet eşiği, pilotta belirlenir; CEO/Admin için de eşik vardır, muafiyet yok (D-2), yalnızca eşik değeri farklı olabilir]
- **Filigran (ürün sahibi onayı, 2026-12-06):** görünür filigran (kullanıcı kimliği + zaman, sohbet alanı üstünde silik ve çapraz) ve görünmez, kullanıcıya özgü işaret (metinde ve medyada); sızan içeriğin kaynağını bulmaya yarar, tek başına kanıt sayılmaz. Görünmez medya filigranının etkinliği **doğrulanacak**. Yazdırma stilinde içerik gizlenir; kopyalama/dışa aktarma ayrı yetki ve log. Sekme arka plana geçince bulanıklaştırma isteğe bağlı kullanışlılık önlemidir, güvenlik sınırı değildir.
- **Ekran görüntüsü engeli yok (bilinçli):** web panelinde ve Zoho widget'ında tarayıcı işletim sisteminin ekran görüntüsünü engelleyemez; PrintScreen/sağ tık engelleri kolay aşılır ve fiziksel kamera ile fotoğraf engellenemez. Yerel mobil uygulamada kısmen mümkün olabilir (doğrulanmadı). Strateji caydırma + izlenebilirliktir.
- Medya bağlantıları kullanıcıya bağlı ve kısa ömürlü.
- Alarm alıcıları: güvenlik/uyum sorumlusu ve CEO'lar; CEO kendi eylemine alarm gelirse diğer CEO'lara da bildirilir. Alarm ve çapa ayarlarını değiştirme iki CEO gerektirir (ADR-006 3d).
- Sınırı kabul: yetkili biri ekranı fotoğraflayabilir. Caydırıcılık = log + filigran + hukuki taahhüt (çalışan gizlilik sözleşmesi).

**K6. Denetim ve değişmezlik (Y-3, Y-4)** (ADR-006 açık noktası 3; ADR-002'deki "hash zinciri kim hesaplar" sorusunun yanıtı)

*Şema alanları (taslak migration, yazılmadı).* Mevcut `audit_logs` (`id bigserial`, `user_id`, `chat_id`, `patient_id`, `action`, `target_type`, `target_id`, `metadata`, `ip_address`, `user_agent`, `occurred_at`, `prev_hash`, `row_hash`) eksiktir. Eklenecek/değişecek:
- `organization_id` (zorunlu, bileşik FK, ADR-002 §6); `chain_id` (zincir türü) ve `seq` (zincir başına tekil artan sıra; `UNIQUE (organization_id, chain_id, seq)`). Sıralama `seq` ile yapılır, `now()`/`bigserial` ile değil (rollback boşlukları ve saat sapması zincir sırasını belirlemez); `occurred_at` bilgi alanıdır.
- `actor_type` (`user|system|worker|zoho|device|break_glass`), `source` (`ui|api|worker|zoho_sync|device|break_glass|...`), `reason` (gerekçe; yetki ve içerik eylemlerinde zorunlu), `session_id`, `request_id`, `key_id` (hangi HMAC anahtarı), `hash_version` (kanonik biçim sürümü).
- `metadata` içerik/telefon/token taşımaz (kontrol testi; ADR-009 C-6).
- **İki zincir** [ÖNERİ, onay bekler]: `authz` (düşük hacim, yüksek değer: yetki, MFA, break-glass, çapa, imha) ve `access` (yüksek hacim: içerik görüntüleme, gönderme, çözme). Ayrı zincir, `access` hacminin kritik kayıtları kilit çekişmesiyle yavaşlatmasını önler.

*Kanonik serileştirme.* `row_hash = HMAC(key[key_id], hash_version || chain_id || seq || önceki_hash || kanonik_içerik)`. Kanonik içerik: sabit alan sırası, UTF-8, UTC zaman damgası (mikrosaniye, sabit biçim), JSON için tanımlı kanonikleştirme (anahtar sırası ve boşluk kuralı; RFC 8785 JCS benzeri, **doğrulanacak**), alan uzunluk/ayırıcı ön ekleriyle (alan kaydırma/belirsizlik saldırısını önlemek için). Sürüm değişiminde eski kayıtlar eski `hash_version` ile doğrulanır; sürümler sabit referans test vektörleriyle CI'da korunur.

*Fork önleme.* Zincir başı (`audit_chain_heads`: org, chain, son `seq`, son hash) satırı yazma transaction'ında `SELECT … FOR UPDATE` ile kilitlenir; `UNIQUE (organization_id, chain_id, seq)` ve `UNIQUE (organization_id, chain_id, prev_hash)` aynı noktadan iki dal çıkmasını DB'de reddeder. Zincir başı tablosu yalnızca `izgi_audit_writer` ile güncellenir.

*Fail-closed.* Başarılı eylemler için audit kaydı, işlemi yapan transaction'la **aynı transaction'da** yazılır; audit yazılamazsa eylem geri alınır ve kullanıcıya hata döner. İçerik çözme ve görüntüleme için kayıt çözmeden **önce** yazılır (K3). "Önce işle, sonra loglamayı dene" yoktur.

*Reddedilenlerin ayrı kaydı.* Yetki reddi, başarısız step-up, geçersiz belirteç, hız sınırı vb. `audit_denied_logs` (ayrı tablo/ayrı zincir, INSERT-only) tablosuna yazılır; ana zinciri kirletmez ve reddetme saldırısıyla şişirilemez (aynı anahtar için oran sınırlı/özetli yazım). Eylem zaten reddedildiği için yazım başarısızsa işlem durmaz, ama sayaç ve alarm üretilir (yerel dayanıklı yedek kuyruk; biçim doğrulanacak).

*HMAC işlemi uygulama dışında.* HMAC anahtarı uygulama sürecinde veya ortam değişkeninde bulunmaz; HMAC, KMS/HSM işlemi olarak (anahtar dışarı çıkmadan MAC üret/doğrula; sağlayıcı desteği **doğrulanacak**) veya uygulama kimliğinden ayrı, yalnızca imzalama yapan küçük bir **audit imzalama servisi** olarak çalışır. Uygulama yalnızca "şu kanonik içeriği zincire ekle" ister; geçmiş kaydı yeniden üretemez. Uygulama ele geçirilirse sahte yeni kayıt eklenebilir, ama **geçmiş sessizce yeniden yazılamaz**; bu sınır açıkça kabul edilir.

*Çapa (anchor).* Zincir başı (head hash + seq + zaman) **saatlik ve olay-duyarlı** [ÖNERİ, onay bekler] çapalanır: her saat; ayrıca CEO/Admin rolü değişimi, break-glass, MFA sıfırlama, çapa/alarm ayarı değişimi, `legal_erase` ve kurtarma olaylarında anında. Çapa, HMAC anahtarından **farklı bir asimetrik anahtarla** imzalanır (özel anahtar KMS/HSM'de; algoritma **doğrulanacak**) ve yazma-bir-kez (object lock) depoya, uyum sorumlusuna ve bağımsız doğrulayıcıya gönderilir. Güvenilir zaman damgası (RFC 3161 TSA; Türkiye'de kullanılabilir sağlayıcı **doğrulanacak**) isteğe bağlı ek kanıttır.

*Bağımsız doğrulayıcı.* Zinciri ve çapaları tarayan doğrulayıcı **CEO'dan ve uygulama ekibinden bağımsızdır**: ayrı kimlik, ayrı hosting hesabı/ortamı, salt okunur DB rolü (`izgi_verifier`), kendi çapa kopyası. Kopma, atlanan `seq`, çapa uyuşmazlığı veya imza hatasında alarm CEO'ların yanı sıra **uyum sorumlusuna** gider. **"Uyum sorumlusu" kimdir [AÇIK]:** tanımlı kişi/rol (örn. KVKK sorumlusu, hukuk müşaviri veya dış denetçi); CEO'ya raporlayan ve CEO tarafından görevden alınabilen biri bağımsız sayılmaz (Açık nokta 3).

*Anahtar rotasyonu.* Her kayıt `key_id` taşır; rotasyon dönemsel (öneri yıllık) ve olay anında (şüphe) yapılır; yeni anahtarla ilk kayıt, eski anahtarla imzalı bir "rotasyon" kaydını izler; eski anahtarlar yalnızca doğrulama için saklanır; sızıntı şüphesinde yeni anahtara geçilir ve ilgili aralık "güvenilmez" işaretlenir (çapa imzası bu aralığı yine de kapsar).

*Yedek ve geri yükleme:* audit tabloları ve zincir başı yedeklenir; geri yükleme sonrası çapaya karşı doğrulama tatbikatı yapılır (rapor Faz 4).
- Audit okuma da loglanır; yazan ve okuyan ayrı rol (K0).

**K7. Uygulama ve ağ**
- Webhook: imza, tekrar koruması, hız sınırı (mevcut, ADR-003); dış çağrılar host allowlist, yönlendirme yok (K3 sertleştirmeleri). **Geçersiz imzalı gövde saklama (O-6):** imzası doğrulanamayan istek gövdesi kalıcı depoya yazılmaz (yalnızca sayaç/başlık metaverisi, boyut sınırı); DoS ve depolama şişirme riski. İmza başlıkları (Meta/WAHA) **doğrulanacak**.
- CSP, `nosniff`, medya sunumunda güvenli `Content-Disposition`; SSRF ve girdi doğrulama; OWASP ASVS düzeyi test.
- Gizli yönetimi: repo ve ajanlara gizli verilmez (kural 7, 8), CI'da sır taraması (mevcut); gerçek veri desenleri için CI kontrolü ayrı iş (D-3).

**K8. İzleme ve olay müdahale**
- Güvenlik olayları ayrı, değiştirilemez log akışı; alarm: yetki değişikliği, kendine yetki verme, break-glass, MFA sıfırlama, dondurma, hat bağlama/kopması, cihazdan gönderim artışı, zincir bozulması, çapa gecikmesi, anormal içerik erişimi, toplu çözme.
- Olay müdahale planı: sorumlu, iletişim, KVKK ihlal bildirimi süreci (Kurul'a bildirim süresi hukuk danışmanıyla teyit edilir, yaygın bilgi "en kısa sürede ve 72 saat" olarak anılır, **doğrulanacak**); runbook (O-7) pilot öncesi hazırlanır.
- Sızma testi ve yedek-geri yükleme tatbikatı pilot öncesi (rapor Faz 4).

**K9. Geliştirme ve ajan güvenliği**
- Kritik alanlarda (yetki, audit, Zoho, WhatsApp, şema) insan incelemesi; yazan ≠ denetleyen; ajanlara canlı hesap/anahtar yok.

## Neden
- İç tehdit yetki modeliyle çözülmez; izlenebilirlik, hız sınırı ve ikinci kişi kuralı ile azaltılır.
- Veri düzlemi bağlantısının yetki tablolarına yazamaması, tek bir SQL enjeksiyonunun CEO yapmasını engeller; yetki değişimi hem durum hem olay kaydı olarak yalnızca dar kimlikten geçer.
- Hash zincirinin anahtarı uygulama dışında, çapa imzası ayrı anahtarda ve doğrulayıcı CEO'dan bağımsız olduğunda, hem veritabanı hem uygulama ele geçirilse de geçmişin sessizce değiştirilmesi tespit edilir.
- Zarf şifrelemede çözme önce audit'e yazıldığı için "izsiz okuma" mümkün değildir; DEK kapsamı imha (crypto-shredding) granülünü belirler.
- QR hattında en olası kayıp numara kısıtlanmasıdır; yetki bunu çözmez, bu yüzden hız sınırı ve kill switch bağımsızdır. Oturum sırları ve eşleştirme QR'ı hat klonlama yüzeyidir, ayrı izin ve ikinci kişiyle korunur.

## Alternatifler
- Tetikleyici ile satır değişmezliği: K7 imha ihtiyacını (legal_erase) imkânsızlaştırır (ADR-002 §5).
- Yalnızca uygulama içi zincir (anahtar DB/uygulamada): DB veya uygulama yöneticisi sahteleyebilir, reddedildi.
- Çapayı HMAC ile aynı anahtarla imzalamak: anahtar sızarsa hem zincir hem çapa sahtelenir, reddedildi.
- Tek zincir: yüksek hacimli içerik görüntüleme kritik kayıtları yavaşlatır; iki zincir önerildi.
- Tam DLP/ekran engelleme: etkisiz ve kullanılabilirliği bozar, filigran + log tercih edildi.
- QR worker'ına doğrudan geniş DB yetkisi: hat ele geçirilirse yatay yayılım; reddedildi.
- Eşleşmesiz trafiği de tam saklamak: kişisel veri ve m.6 yüzeyi büyür; karantina önerildi (ürün sahibi onayına bağlı).

## Riskler ve açık noktalar
- Hukuk teyidi gerekenler: CEO ve ekibin geniş içerik erişimi, çalışan izleme/aydınlatma, hasta olmayan üçüncü kişilerin verisi, özel nitelikli veri dayanağı, yurt dışı aktarım, saklama süreleri, ihlal bildirim süresi (K7, K14, T-14). Bu bir teknik katmanla çözülemez.
- Eşikler ve süreler öneridir; yanlış alarm (gürültü) riski pilotta ayarlanır.
- QR yolunun WhatsApp şartları ve kısıtlama riski (K16 kabul edilmiş risk) doğrulanmadı (T-23).
- Anahtar yönetimi için seçilecek araç (KMS/HSM veya gizli yöneticisi), hosting (Türkiye, K9) ve zaman damgası sağlayıcısı belirlenmedi: K0, K3, K6 bu seçim yapılmadan uygulanamaz (D-5). KMS erişilemezse fail-closed (içerik çözülemez); yedek ve kurtarma prosedürü şart.
- Zincir serileştirmesi (`FOR UPDATE`) yazma verimini sınırlar; iki zincir ve pilot ölçümü ile ele alınır.
- `izgi_authz` yolu ve audit imzalama servisi yeni yüksek değerli hedeflerdir; ayrı inceleme ve izleme gerekir.
- ADR-002 ve ADR-009'a çapraz notlar gerekir (ek roller, `hash_version`/HMAC anahtar kapsamı, alan şifreleme); bu revizyonda yalnızca ADR-006/007/008 yazıldı.

## Açık noktalar (ürün sahibi; [AÇIK] olanda varsayım yapılmaz)
1. **[AÇIK] ONAY SORUSU (Y-7):** Hasta eşleşmesi olmayan QR trafiği için "kalıcı saklama yok / şifreli karantina (öneri 14 gün) + grup/status kaydı alınmaz" önerisi, K8'in "varsayılan tüm trafik, tam denetim" kararını daraltır. Onaylıyor musunuz? Süre kaç gün olsun?
2. **[AÇIK] `channel.link` ikinci kişi onayı** (CEO/Admin dışında kimse bağlayamaz) ve eşleştirme TTL'i (öneri 2 dk).
3. **[AÇIK] "Uyum sorumlusu" ve bağımsız doğrulayıcının sahibi** (kim, hangi kurum, CEO'dan bağımsız mı).
4. **[AÇIK] Çapa sıklığı** (öneri saatlik + olay anında) ve çapa hedefi (WORM depo sağlayıcısı, Türkiye).
5. **[AÇIK] Telefon/ad gibi kimlik alanlarının şifrelenmesi** (blind index ile) kapsamı.
6. **[AÇIK] Worker ingest yolu:** dar DB rolü mü, ayrı ingest uç noktası mı.
7. **[AÇIK] Anahtar yönetimi aracı ve hosting** (ADR-009 Açık nokta 4 ile aynı).
8. **Doğrulanacak:** KMS/HSM'de MAC ve asimetrik imza desteği, TSA (RFC 3161) Türkiye sağlayıcısı, pgaudit/eşdeğer DB denetimi, JSON kanonikleştirme kütüphanesi, WhatsApp QR yenileme süresi, bağlı cihaz listesinin programatik denetimi, grup/status ayırt etme, medya filigran etkinliği, KVKK Kurul ihlal bildirim süresi, m.6/m.9 rejimi.

## Etkilenen dosyalar ve tablolar (yazılmadı)
Belge: ADR-002 (ek roller, audit zinciri yanıtı), ADR-009 (blind index/alan şifreleme, `hash_version`), ADR-006, ADR-008, `docs/karar-kaydi.md` (K8 daraltma önerisi onay bekler), `docs/takip.md`.
Taslak migration listesi (**yazılmadı**, insan onayı sonrası; numaralar öneridir; 0005–0007 ADR-008, 0008–0011 ADR-009, 0012–0014 ADR-006'ya ayrılı):
- `0015_db_roles_grants_authz_events`: kolon düzeyi GRANT/REVOKE düzeni, `authz_events` (INSERT-only), `izgi_authz` için SECURITY DEFINER fonksiyon iskeleti (roller bootstrap'ta, ADR-002 §2).
- `0016_audit_chain_columns`: `audit_logs`'a `organization_id`, `chain_id`, `seq`, `actor_type`, `source`, `reason`, `session_id`, `request_id`, `key_id`, `hash_version`; `audit_chain_heads`; `audit_denied_logs`; `audit_anchors` (çapa meta ve imza); benzersizlik kısıtları. Mevcut satırlar yalnızca sahte test verisidir (kural 1).
- `0017_qr_secrets_and_ingest`: `channel_secrets` referansı (materyal tabloda değil), `channel_link_sessions` (tek kullanımlık, TTL, onay), `device_ingest_events`, `messages` için kaynak/köken kolonu (`origin`: `platform|inbound|device`, CHECK kararı), `izgi_ingest` yetkileri.
