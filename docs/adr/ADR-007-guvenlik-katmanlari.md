# ADR-007: Güvenlik katmanları (derinlemesine savunma), iç tehdit ve denetim zinciri
Durum: Taslak (2026-12-06). **`security` incelemesi ve insan onayı gerekli.** Kod yazılmaz (kural 5). Bağlı kararlar: K12–K15, ADR-002, ADR-006, rapor v2.1 §13.5. Sayısal eşikler [ÖNERİ]'dir, pilotta ölçülerek ayarlanır.

## Bağlam
Ürün, şirket hattındaki hasta sohbetlerini platformda toplar; CEO ve CRM ekibi geniş içerik yetkisine sahiptir. Tek bir katman tüm riski taşıyamaz. Bu ADR, ADR-006'dan açık kalan üç noktayı (iç tehdit/dışa aktarma, audit zinciri, hukuk bağımlılığı) kapatır ve katmanları tanımlar.

## Katmanlar

**K1. Kimlik ve oturum**
- MFA zorunlu (WebAuthn tercih, TOTP yedek). Parola tek başına yetmez.
- Oturum kısa ömürlü; cihaza/IP'ye bağlı belirteç; yetki değiştiren veya içerik dışa aktaran işlemde yeniden doğrulama (step-up).
- Widget: Zoho kimliği sunucuda OAuth/sunucu API ile doğrulanır, kısa ömürlü (≈15 dk) iptal edilebilir belirteç, `frame-ancestors` yalnızca Zoho alanları (rapor §11.2).
- Hesap sayımı: paylaşılan hesap yok; her kişi kendi hesabıyla.

**K2. Yetkilendirme** — ADR-006. Her istekte sunucuda hesaplanır, varsayılan ret, IDOR testleri zorunlu.

**K3. Veri koruma**
- `messages.content` ve medya için alan düzeyinde şifreleme (T-16 ile ADR-004 revizyonu); anahtarlar uygulama ortamı dışında gizli yöneticide, dönemsel döndürme.
- Zoho'ya içerik gitmez (K13). Loglarda içerik, telefon ve token maskelenir.
- Ham webhook payload'ı (T-22) şifreli saklanır, kısa TTL ile içerikten arındırılır; kalıcı kayıt yalnızca şifreli `messages`'ta.
- Yedekler şifreli; geri yükleme testi (rapor Faz 4).

**K4. QR kanalı**
- QR oturum sırları (kimlik anahtarları) şifreli, ayrı gizli deposunda; her hat ayrı izole worker'da, veritabanına yalnızca olay yazar.
- Gönderim: yetki (ADR-006) + **hız sınırı ve günlük tavan her zaman**, yetkiden bağımsız; yeni hatta ısınma kuralı; toplu/kampanya gönderimi kapalı.
- **Kill switch:** bir yönetici hattı anında durdurabilir; şüpheli davranışta (art arda hata, kopma) otomatik duraklatma.
- QR kütüphaneleri sürüm sabitli, lisans ve güvenlik taramalı, ayrı inceleme olmadan güncellenmez (T-23).

**K5. İç tehdit ve dışa aktarma kontrolü** (ADR-006 açık noktası 1)
- Toplu dışa aktarma, kopyalama veya tüm geçmişi indirme varsayılan olarak yoktur. Dışa aktarma ayrı yetki + ikinci kişi onayı + gerekçe + log gerektirir; çıktı imzalı, süreli ve kullanıcıya bağlı.
- İçerik görüntülemeye hız sınırı ve anormallik alarmı: kısa sürede çok sayıda farklı sohbet açma, normal dışı saat, sahibi olmadığı hat. [ÖNERİ: kullanıcı başına saatte N farklı sohbet eşiği, pilotta belirlenir]
- **Filigran (ürün sahibi onayı, 2026-12-06):** görünür filigran (kullanıcı kimliği + zaman, sohbet alanı üstünde silik ve çapraz) ve görünmez, kullanıcıya özgü işaret (metinde ve medyada); sızan içeriğin kaynağını bulmaya yarar, tek başına kanıt sayılmaz. Yazdırma stilinde içerik gizlenir; kopyalama/dışa aktarma ayrı yetki ve log. Sekme arka plana geçince bulanıklaştırma isteğe bağlı kullanışlılık önlemidir, güvenlik sınırı değildir.
- **Ekran görüntüsü engeli yok (bilinçli):** web panelinde ve Zoho widget'ında tarayıcı işletim sisteminin ekran görüntüsünü engelleyemez; PrintScreen/sağ tık engelleri kolay aşılır ve fiziksel kamera ile fotoğraf engellenemez. Yerel mobil uygulamada kısmen mümkün olabilir (doğrulanmadı); web ürünü için geçerli değil. Bu nedenle strateji caydırma + izlenebilirliktir.
- Medya bağlantıları kullanıcıya bağlı ve kısa ömürlü.
- Alarm alıcıları: güvenlik/uyum sorumlusu ve CEO'lar; CEO kendi eylemine alarm gelirse diğer CEO'lara da bildirilir.
- Sınırı kabul: yetkili biri ekranı fotoğraflayabilir. Bunu teknik olarak engelleyemeyiz; caydırıcılık = log + filigran + hukuki taahhüt (çalışan gizlilik sözleşmesi).

**K6. Denetim ve değişmezlik** (ADR-006 açık noktası 3; ADR-002'deki "hash zinciri kim hesaplar" sorusu)
- `audit_logs` append-only (REVOKE, ADR-002). Ek olarak **zincir:** her kayıt `row_hash = HMAC(anahtar, önceki_hash || kanonik_içerik)`; HMAC anahtarı veritabanında değil, gizli yöneticide durur, bu yüzden veritabanı yöneticisi geçmişi yeniden yazıp zinciri sahteleyemez. Hesaplayan: uygulama, aynı transaction'da, kuruluş başına sıralı (advisory lock).
- **Dış çapa:** günlük zincir başı (head hash) imzalı olarak, yazma-bir-kez (object lock) depoya ve uyum sorumlusuna e-posta ile gönderilir. Doğrulama işi zinciri periyodik tarar ve kopmayı alarmlar.
- Audit okuma da loglanır; audit tablosuna yazan servis ile okuyan servis ayrı rol.

**K7. Uygulama ve ağ**
- Webhook: imza, tekrar koruması, hız sınırı (mevcut, ADR-003); dış çağrılar host allowlist, yönlendirme yok (K3 sertleştirmeleri).
- CSP, `nosniff`, medya sunumunda güvenli `Content-Disposition`; SSRF ve girdi doğrulama; OWASP ASVS düzeyi test.
- Gizli yönetimi: repo ve ajanlara gizli verilmez (kural 7, 8), CI'da sır taraması (mevcut).

**K8. İzleme ve olay müdahale**
- Güvenlik olayları ayrı, değiştirilemez log akışı; alarm: yetki değişikliği, kendine yetki verme, break-glass, MFA sıfırlama, hat kopması, zincir bozulması, anormal içerik erişimi.
- Olay müdahale planı: sorumlu, iletişim, KVKK ihlal bildirimi süreci (Kurul'a bildirim süresi hukuk danışmanıyla teyit edilir, yaygın bilgi "en kısa sürede ve 72 saat" olarak anılır, **doğrulanacak**).
- Sızma testi ve yedek-geri yükleme tatbikatı pilot öncesi (rapor Faz 4).

**K9. Geliştirme ve ajan güvenliği**
- Kritik alanlarda (yetki, audit, Zoho, WhatsApp, şema) insan incelemesi; yazan ≠ denetleyen; ajanlara canlı hesap/anahtar yok.

## Neden
- İç tehdit yetki modeliyle çözülmez; izlenebilirlik, hız sınırı ve ikinci kişi kuralı ile azaltılır.
- Hash zincirinin anahtarı veritabanı dışında olduğunda, veritabanı ele geçirilse de geçmişin sessizce değiştirilmesi tespit edilir.
- QR hattında en olası kayıp numara kısıtlanmasıdır; yetki bunu çözmez, bu yüzden hız sınırı ve kill switch bağımsızdır.

## Alternatifler
- Tetikleyici ile satır değişmezliği: K7 imha ihtiyacını (legal_erase) imkânsızlaştırır (ADR-002 §5).
- Yalnızca uygulama içi zincir (anahtar DB'de): DB yöneticisi sahteleyebilir, reddedildi.
- Tam DLP/ekran engelleme: etkisiz ve kullanılabilirliği bozar, filigran + log tercih edildi.

## Riskler ve açık noktalar
- Hukuk teyidi gerekenler: CEO ve ekibin geniş içerik erişimi, çalışan izleme/aydınlatma, saklama süreleri, ihlal bildirim süresi (K7, K14, T-14). Bu bir teknik katmanla çözülemez.
- Eşikler ve süreler öneridir; yanlış alarm (gürültü) riski pilotta ayarlanır.
- QR yolunun WhatsApp şartları ve kısıtlama riski doğrulanmadı (T-23).
- Anahtar yönetimi için seçilecek araç (KMS/HSM veya gizli yöneticisi) ve hosting (Türkiye, K9) belirlenmedi.
