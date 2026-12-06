# QR / Bağlı Cihaz Kanalı Doğrulaması (T-23)

Erişim tarihi (tüm kaynaklar): 2026-12-06. Yöntem: yalnızca web araştırması (WebSearch/WebFetch); hiçbir WhatsApp/Meta/Zoho hesabına istek atılmadı. Bu belge **hukuki görüş değildir**; hukuk teyidi gerekir.

İşaretler: **[D]** doğrulandı (kaynak belirtilmiş), **[İ]** yalnızca ikincil/üçüncü taraf kaynakta, resmî teyit yok, **[?]** doğrulanamadı.

Sınırlama: WebFetch bir özetleme modeliyle çalışır; tırnak içi alıntılar sayfa özetinden gelir. Kod/ADR kararı öncesi kritik alıntılar (özellikle 1.2, 1.4) resmî sayfadan insan gözüyle yeniden kontrol edilmelidir.

## 1. WhatsApp/Meta şartları ve politikalar

| # | İddia | Durum | Kaynak |
|---|---|---|---|
| 1.1 | Hizmet Koşulları "bulk messaging, auto-messaging, auto-dialing" gibi izinsiz iletişimi, otomatik/yetkisiz yolla hesap açmayı, "yetkisiz erişimi" ve WhatsApp ile esasen aynı işi yapan yazılım/API oluşturmayı yasaklar; WhatsApp hizmete erişimi "herhangi bir zamanda, herhangi bir nedenle" askıya alabilir/sonlandırabilir. Sürüm: "Effective Date: 4 Ocak 2021" olarak görünüyor | [D] | https://www.whatsapp.com/legal/terms-of-service |
| 1.2 | Resmî olmayan uygulamalara (GB WhatsApp, FM WhatsApp, TeleMessage, TM WhatsApp örnek) hesabı bağlamak Hizmet Koşullarını ihlal eder; geçici/kalıcı ban veya "bağlı cihaz özelliğini kaybetme" gibi kısıtlama olabilir. Sayfa, "Temsilciler (Companions)" özelliğiyle bağlanan temsilciler için ayrı bir ayrım yapar ve bu ayrımın üçüncü taraf/resmî olmayan yöntemlere uzanmadığını belirtir | [D] | https://faq.whatsapp.com/1217634902127718 |
| 1.3 | Geçici ban mesajı, resmî olmayan sürüm veya veri kazıma (scraping) ile ilişkilendirilir; devam edilirse kalıcı ban olabilir. Kullanıcı bilgisinin kazıma ile elde edilmesi koşulları ihlal eder | [D] | https://faq.whatsapp.com/1848531392146538 |
| 1.4 | İşletme araçları (Business app ve Platform) toplu/otomatik mesaj için tasarlanmamıştır; bu kullanım Hizmet Koşullarını ihlal eder; WhatsApp makine öğrenmesiyle engeller, milyonlarca hesabı yasaklamış ve hukuki işlem yapabileceğini belirtir | [D] | https://faq.whatsapp.com/general/security-and-privacy/unauthorized-use-of-automated-or-bulk-messaging-on-whatsapp (sayfa Türkçe sunuldu) |
| 1.5 | Hesap banını yalnızca WhatsApp kaldırabilir; üçüncü taraf hizmetler ban kaldıramaz | [D] (arama özeti) | https://faq.whatsapp.com/465883178708358 |
| 1.6 | WhatsApp Business Messaging Policy (son güncelleme 23 Eylül 2026): yalnızca opt-in veren kişiye yazılır; 24 saatlik pencerede otomasyon serbest ama net insan yönlendirmesi şart; pencere dışında onaylı şablon; "yetkisiz ölçekte mesajlaşma" yaptırım konusu; ihlalde erişim sınırlanır/kaldırılır | [D] | https://whatsappbusiness.com/policy/ |
| 1.7 | Aynı politika özetinde, düzenlemelerin yüksek koruma gerektirdiği hâllerde WhatsApp'ın telemedicine veya sağlıkla ilgili bilgi göndermek/istemek için kullanılmaması yönünde bir hüküm var. Tam metin ve kapsamı özetten çıkarıldı | [D] kısmen; **tam hüküm metni yeniden okunmalı** (hasta mesajlaşması için kritik) | https://whatsappbusiness.com/policy/ |
| 1.8 | WhatsApp Business Terms (App/Platform) sayfaları ayrı belgelere yönlendirir; bu belgelerin metni çekilemedi | [?] | https://www.whatsapp.com/legal/business-terms |
| 1.9 | Üçüncü taraf QR istemcisinin (Baileys/whatsapp-web.js/WAHA/Evolution/TimelinesAI) "resmî olmayan istemci" sayılıp sayılmayacağı: WhatsApp'ın metninde bu ürünler adıyla anılmıyor; açık örnekler değişik (GB WhatsApp vb.) ve genel ifade "bu uygulamalara/resmî olmayan sürümlere bağlamak" ihlal. Yorum: QR ile bağlanan üçüncü taraf yazılım pratikte bu çerçeveye girme riski taşır; kesin yorum WhatsApp/hukuk işi | [?] (yorum) | 1.1, 1.2 |

Sonuç: Üçüncü taraf bir platformu QR ile şirket hattına bağlamak WhatsApp'ın yayımlanmış metinlerinde açıkça "izinli" olarak geçmez; resmî olmayan uygulama ve otomasyon hükümleri kapsamında hesap kısıtlama/ban riski vardır. Risk, toplu/otomatik/yeni kişiye mesajla artar (1.3, 1.4, TimelinesAI kendi yardım sayfası, bkz. 3.4).

## 2. Açık kaynak QR kütüphaneleri

GitHub API ve README, 2026-12-06. "Son sürüm" GitHub Releases `published_at` tarihidir.

| Proje | Lisans | Son sürümler | Bakım göstergesi | Çoklu cihaz | Bilinen güvenlik/kırılma |
|---|---|---|---|---|---|
| Baileys (WhiskeySockets) | MIT [D] https://github.com/WhiskeySockets/Baileys | v7.1.0 (2026-12-05), v7.0.2 (12-04), v7.0.1 (12-03) [D] https://api.github.com/repos/WhiskeySockets/Baileys/releases | "Active development'a döndü"; 248 açık issue, 62 açık PR; 7.0.1 altı sürümler için "hemen yükselt" uyarısı [D] | Sayfa belirtmedi; WhatsApp Web socket API'si [?] | 2026-12-04 tarihli 6 advisory: 3 yüksek (sunucu sertifikası doğrulama, "retry receipt" ile hesabın aldığı mesajları kendi mesajı gibi yeniden göndermesi, uzaktan tetiklenen çökme), 2 orta (SSRF, medya host/MAC), 1 düşük; ayrıca CVE-2026-48063 (kritik, hist sync/mesaj sahteciliği, 2026-05-20) [D] https://api.github.com/repos/WhiskeySockets/Baileys/security-advisories. Çok yeni major sürüm (7.x) ve aynı hafta 3 sürüm: kırılma/değişim hızı yüksek. README: ToS ihlali kullanımını onaylamaz |
| whatsapp-web.js | Apache-2.0 [D] https://github.com/pedroslopez/whatsapp-web.js | v1.34.8 (2026-11-12), v1.34.7 (2026-04-24), v1.34.6 (2026-01-30) [D] | 60 açık issue; sürüm aralığı aylar; Puppeteer/Chromium gerektirir (Node 18+) [D] | Özellik tablosunda "Multi Device" destekli [D] | README: WhatsApp bot/resmî olmayan istemciye izin vermez, engellenmeme garantisi yok, "tamamen güvenli sayılmamalı" [D]. Advisory listesi çekilmedi [?] |
| WAHA (devlikepro) | "Tamamen ücretsiz ve açık kaynak" deniyor; lisans metni (SPDX) doğrulanmadı [?] https://waha.devlike.pro/ | 2026.11.1 (2026-12-02), 2026.10.1 (2026-10-28), 2026.9.2 (2026-10-02) [D] https://api.github.com/repos/devlikeapro/waha/releases | Düzenli aylık sürüm; motorlar WEBJS, WPP (tarayıcı), NOWEB, GOWS (tarayıcısız) [D] https://waha.devlike.pro/docs/how-to/engines/. Motor değişiminde API/webhook payload farklılaşabilir [D] | "Tek oturumdan 500 oturuma ölçek" iddiası [D, üretici iddiası]; eski "Core vs Plus" ayrımı ve fiyatı sayfada doğrulanamadı; site şimdi "ücretsiz, $5/ay topluluk desteği" diyor [D] | Gerçek WhatsApp Web çalıştırır; sitede "bot/resmî olmayan istemciye izin yok, tamamen güvenli sayılmamalı" uyarısı [D]. Advisory [?] |
| Evolution API | Apache-2.0 + ek "marka koruma" koşulları (logo/telif koruma, kullanım bildirimi) [D] https://github.com/EvolutionAPI/evolution-api. Ticari kullanım etkisi için LICENSE okunup hukuk teyidi gerekir | 2.3.8 (2026-11-23), 2.4.0-rc2 (2026-05-17) [D] https://api.github.com/repos/EvolutionAPI/evolution-api/releases | 174 açık issue, 111 açık PR; anonim telemetri var (rota/sürüm; "hassas veri yok" beyanı) [D] | Baileys üzerine kurulu + resmî Cloud API entegrasyonu [D] | Baileys'in kısıtlarını devralır ("resmî API'lere göre kısıtlar olabilir") [D]. Baileys advisory'lerinin Evolution'a etkisi [?] |

Yorum (doğrulanmış verilerden): Baileys tabanlı yığınlar (Evolution, WAHA-NOWEB) Baileys'teki kritik/yüksek advisory'lerden etkilenebilir; 3-4 Aralık 2026 advisory'leri çok yeni olduğundan üst katman projelerin yamaları [?]. Hiçbir proje WhatsApp tarafından desteklenmez; protokol değişince sessiz kırılma beklenir.

## 3. Build vs Buy: TimelinesAI ve benzerleri

| Konu | Bulgu | Durum | Kaynak |
|---|---|---|---|
| Bağlantı yöntemi | QR kodu ("Generate QR Code") ile mevcut WhatsApp hesabı bağlanır; WhatsApp "scam/suspicious device/unusual login" uyarısı verebilir, TimelinesAI sunucuları ABD/Avrupa olabilir, bunun risk göstergesi olmadığını söyler | [D] (satıcı beyanı) | https://help.timelines.ai/en/articles/12952308-whatsapp-safety-warning |
| Ban riski | Satıcının kendi yardım içeriği hesabın banlanabileceğini kabul eder (ban kararı WhatsApp'ındır; toplu mesaj ve yeni kişilere mesajın ban tetikleyebildiği) | [D] (arama özeti; sayfa metni yeniden okunmalı) | https://help.timelines.ai/en/article/whatsapp-bans-what-to-do-if-my-number-was-banned-yvemsf |
| Fiyat | Starter $35/ay ($28 yıllık), Pro $49/ay ($39 yıllık), Enterprise teklif; **koltuk başı** (1 koltuk = 1 bağlı numara); 10 gün deneme (10 koltuğa kadar) | [D] | https://timelines.ai/pricing/ |
| Sınırlar | Birebir mesaj tüm planlarda sınırsız; otomasyon kotası koltuk başı 50/500/2000 mesaj; API çağrısı 10k/20k/50k aylık, hız limiti 50 istek/dk; ek dosya 10 MB (Enterprise 50 MB); aynı numara hem QR hem API ile bağlanırsa iki koltuk | [D] | https://timelines.ai/pricing/ |
| Zoho | Zoho entegrasyonu tüm planlarda dahil denir; Zoho'ya özgü ayrıntı/limit sayfada yok, entegrasyon sayfası (timelines.ai/zoho-crm-integration/) 404 verdi | [D] (varlık), ayrıntı [?] | https://timelines.ai/pricing/ |
| Veri yeri/KVKK | Mesajların işleneceği bölge, alt işleyen, saklama süresi sayfalardan doğrulanmadı | [?] | - |
| Benzerleri | Diğer ürünler (Wati, respond.io, Z-API, Green-API vb.) bu çalışmada tek tek incelenmedi | [?] | - |

Build vs buy notu: Build, açık kaynak QR kütüphanelerinin yukarıdaki güvenlik/kırılma yükünü ve 7/24 oturum işletimini üstlenmek demektir; buy, aynı hesap-ban riskini satıcıya aktarmaz (ban riski hesap sahibindedir) ama bakım ve oturum işletimini devreder. Mesaj içeriği üçüncü tarafta (yurt dışı olabilir) işlenir; bu, KVKK aktarım meselesidir (bkz. 6).

## 4. WhatsApp Business uygulaması + Cloud API "coexistence"

| İddia | Durum | Kaynak |
|---|---|---|
| Türkiye, 15 Mayıs 2024 itibarıyla Cloud API iş mesajlaşması için kısıtlı değil | [D] | https://developers.facebook.com/documentation/business-messaging/whatsapp/support |
| Coexistence: Business app sürümü 2.24.17 veya üstü; Embedded Signup ve Solution Partner/Tech Provider olma şartı; Cloud API bilgisi; webhook'lar | [D] | https://developers.facebook.com/documentation/business-messaging/whatsapp/embedded-signup/onboarding-business-app-users |
| Geçmiş senkronu: onboarding öncesi son 180 gün (gün 0-1, 1-90, 90-180 aşamaları); medya kimliği yalnızca son 14 gün; grup sohbetleri dahil değil; onboarding sonrası 24 saat içinde senkron yapılmazsa yeniden onboarding gerekir | [D] | aynı sayfa |
| Sınırlar: Business app + Cloud API'li numarada sabit 20 mps; grup senkronu yok; kaybolan mesaj, tek seferlik görüntüleme, canlı konum, yayın listesi, aramalar Cloud API'de desteklenmiyor | [D] | aynı sayfa |
| Kopma: birincil cihaz ~14 gün etkin değilse `PRIMARY_INACTIVITY`, eşlik eden cihaz ~30 gün ise `COMPANION_INACTIVITY` | [D] | aynı sayfa |
| **Türkiye +90 numarası için coexistence uygunluğu** | **[?]** Resmî ülke listesi bulunamadı. Üçüncü taraflar çelişiyor: YCloud ve Woztell Türkiye'yi desteklenmeyen listesine koyuyor (eski, [İ]), Chakra "tam destek" diyor ([İ]), yeni tarihli bazı kaynaklar yalnızca Nijerya ve Güney Afrika'yı sayıyor ([İ]). Karar için Embedded Signup'ta +90 numarayla (sandbox/test, insan eliyle) deneme veya Meta teyidi gerekir | birden çok üçüncü taraf kaynak |
| Coexistence, şirket hattının QR ile üçüncü taraf sunucuya bağlanması DEĞİL, resmî onboarding akışıdır; hasta mesaj içeriği Meta Business Messaging Policy kapsamına girer (1.6, 1.7) | [D] (mantık: resmî akış) | yukarıdaki Meta sayfası |

## 5. Bağlı cihaz mekaniği

| İddia | Durum | Kaynak |
|---|---|---|
| En fazla 4 bağlı cihaz (+ birincil telefon) | [D] | https://faq.whatsapp.com/378279804439436, https://faq.whatsapp.com/1317564962315842 |
| Birincil telefonda 14 günde bir WhatsApp'a girilmelidir, aksi hâlde bağlı cihazlar kopabilir | [D] (1317564962315842); not: 378279804439436 sayfası özeti bunu vermedi, 30 gün etkinsizlik kopması dedi. İki sayfa farklı eşiklere atıf yapıyor; birincil için 14 gün, bağlı cihaz etkinsizliği için 30 gün olarak okunabilir | iki sayfa |
| Telefonun sürekli çevrimiçi olması gerekmez (multi-device), ama 14 gün kuralı vardır | [D] (yukarıdaki iki sayfa; "sürekli çevrimiçi gerekmez" ifadesi sayfada açıkça aranmadı, bu kısım [?]) | - |
| Bağlı cihazlar, bir yıla kadar sohbet geçmişini görmeyebilir (bilinen sorun); tam geçmiş birincil telefondadır | [D] | https://faq.whatsapp.com/1317564962315842 |
| Bağlı cihazlarda canlı konum ve yayın listesi desteklenmez | [D] | https://faq.whatsapp.com/378279804439436 |
| Geçmiş senkronu için kesin gün/mesaj sınırı (resmî) | [?] | - |
| Oturum kopması, yeniden QR gerektirir; açık kaynak istemcilerde çoğu kez sessiz kopma ve yeniden eşleme gerekir | [?] (resmî kaynak yok; kütüphane sorunlarına bakılmadı) | - |

Ürün çıkarımı (doğrulanmış veriden): Bağlı cihaz kanalı, hattın kullanıldığı telefonun 14 günde bir etkin kullanımına ve 4 cihaz sınırına bağımlıdır; tarihsel geçmiş tam gelmeyebilir; yayın listesi/canlı konum yok.

## 6. KVKK / Türkiye (genel kamu kaynakları; hukuki görüş değildir, HUKUK TEYİDİ GEREKİR)

| Konu | Bulgu | Durum | Kaynak |
|---|---|---|---|
| Çalışan iletişim izleme | Kurulun 16/09/2026 tarih ve 2026/2035 sayılı ilke kararı bildiriliyor: önceden aydınlatma, ölçülülük, içerik incelemesinin yalnızca somut şüphe ve zorunlulukta yapılması, gizli/sürekli kayıt ve genel ifadeyle aydınlatmanın yetersizliği, çalışan açık rızasının kural olarak dayanak olmaması | [İ] (resmî metin kvkk.gov.tr'den doğrulanmalı) | https://www.alomaliye.com/2026/10/08/isverenin-e-posta-denetimine-sinir/ |
| Önceki kararlar | 2023/86 ve 2021/1187 sayılı Kurul karar özetleri kvkk.gov.tr'de var; içerik bu çalışmada okunamadı (sertifika hatası) | [?] | https://www.kvkk.gov.tr/Icerik/7593/2023-86, https://www.kvkk.gov.tr/Icerik/7269/2021-1187 |
| Sağlık verisi | 2024 değişikliği (7499 sayılı Kanun) sonrası tüm özel nitelikli veriler ortak ve genişletilmiş işleme şartlarına bağlı; eski sağlık istisnası artık geçerli değil; Kurum "Özel Nitelikli Kişisel Verilerin İşlenmesine İlişkin Rehber" yayımlamış (rehber tarihi kaynaklarda çelişiyor) | [İ] | https://www.kvkk.gov.tr/Icerik/8184/Ozel-Nitelikli-Kisisel-Verilerin-Islenmesine-Iliskin-Rehber, https://www.kvkk.gov.tr/Icerik/8364/Ozel-Nitelikli-Kisisel-Verilerin-Islenme-Sartlari (ikisi okunamadı, yalnızca arama sonucu) |
| Hasta aydınlatması | Sağlık hizmeti sunucuları için kanal/aktarım bazlı aydınlatma ayrıntısı bu aramada bulunamadı | [?] | - |
| Yurt dışı aktarım | Yurt dışındaki satıcı sunucusunda (örn. TimelinesAI) mesaj işlenmesinin KVKK m.9 kapsamı ve güncel şartları incelenmedi | [?] | - |

Hukuk teyidi gereken konular: (1) çalışanların şirket hattındaki yazışmalarının platformda izlenmesinin aydınlatma ve dayanağı, (2) hastaların WhatsApp üzerinden yazışmasının aydınlatma metni ve açık rıza, (3) yurt dışı aktarım, (4) ünite içi yazışma izleme politikası (çalışanlara önceden, açık ve ölçülü bildirim).

## 7. Karar için özet tablo

| Seçenek | Ana risk | Doğrulanma durumu |
|---|---|---|
| A. QR + kendi barındırdığımız açık kaynak (Baileys/WAHA/Evolution/wweb.js) | WhatsApp ihlal/ban riski (1.2-1.4); Baileys'te 12/2026 yüksek+kritik advisory'ler, hızlı sürüm değişimi; oturum işletimi ve yamalama bize ait; Evolution'da ek lisans koşulları; ücretsiz ama bakım maliyeti | Risk metinleri [D]; kütüphane durumu [D]; WAHA lisansı [?], advisory'lerin üst katmana etkisi [?] |
| B. QR + hazır ürün (TimelinesAI vb.) | Ban riski hesapta kalır (satıcı kendi sayfasında kabul eder); veri yurt dışında olabilir; koltuk başı maliyet; satıcıya bağımlılık | Fiyat/limit [D]; Zoho ayrıntısı, veri yeri [?] |
| C. Coexistence (Business app + Cloud API, resmî) | Türkiye +90 uygunluğu belirsiz; Solution Partner/Tech Provider şartı; 20 mps, geçmiş 180 gün, yayın listesi/grup yok; Business Policy sağlık verisi hükmü | Mekanik [D]; Türkiye [?]; Policy sağlık hükmü tam metin [?] |
| D. Yalnızca Cloud API (ayrı numara, resmî) | Hastanın bilinen hatta devam etmemesi; şablon/24 saat kuralı; politika sağlık hükmü | TR kısıtı kalktı [D] (2024-05-15); politika sağlık hükmü kısmen [D] |
| E. QR kanalı + kısıtlar (yalnızca birebir, toplu/otomatik yok, ayrılmış numara, 14 gün kuralı süreci) | Kural dışı tespit, ban; kısıt aşımı denetimi | Risk azaltımı varsayım [?] |

Tüm QR seçenekleri (A, B, E) için: resmî izin yok [D], "izinli" iddiası doğrulanamadı.

## 8. Ürün sahibine açık sorular

1. Şirket hattı kaybı (ban) iş sürekliliği için kabul edilebilir mi? Yedek/ikinci numara politikası var mı? Kalıcı banın yasal/sözleşmesel sonucu (hasta iletişim kaybı) kim tarafından üstlenilir?
2. Hat sahibi kim: şirket (kurumsal SIM) mı, çalışanın kişisel telefonu mu? QR ile bağlanan telefonda çalışanın kişisel yazışmaları da platforma yansır mı?
3. Toplu/otomatik/yeni kişiye mesaj yapılacak mı? (Evet ise QR ban riski çarpar; bu kapsam dışı bırakılabilir mi?)
4. Hasta mesajları sağlık verisi içeriyor mu (randevu, tetkik, teşhis)? Meta Business Policy'nin sağlık hükmü bu akış için yorumlanmalı.
5. Yurt dışındaki satıcıda (buy) veya yurt içi/yurt dışı sunucuda (build) veri işlenmesine izin var mı?
6. Çalışan izleme için iç politika, çalışan aydınlatma metni ve hasta aydınlatma metni hazır mı; hukuk danışmanı kim?
7. Coexistence için Solution Partner/Tech Provider yolu (veya satıcı) kabul edilebilir mi? +90 numarayla test (insan eliyle, sandbox) izni verilir mi?
8. Build mi buy mı: 7/24 oturum işletimi ve güvenlik yamalama kapasitesi (Baileys örneği) ekipte var mı? Koltuk sayısı ve bütçe (koltuk başı ~$28-49/ay) nedir?
9. Hukuk teyidi gelmeden QR kodu yazılmayacağı (AGENTS.md K12) kuralı korunuyor mu; hangi kanal "birincil" kalacak?

## 9. Kapanmayan doğrulama listesi

- Meta Business Terms/Business Messaging Policy sağlık maddesi tam metni.
- Coexistence ülke listesi (Meta resmî); +90 testi.
- WAHA ve Baileys alt sürümlerinde 2026-12-04 advisory yamaları, whatsapp-web.js ve WAHA advisory listeleri.
- TimelinesAI Zoho entegrasyonu, veri yeri, DPA.
- KVKK 2026/2035 kararının resmî metni; 2023/86 ve 2021/1187; özel nitelikli veri rehberi; yurt dışı aktarım güncel şartları.
