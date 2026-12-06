# QR / Bağlı Cihaz Ürünlerinin Kamuya Açık Yöntemleri (ADR-010 girdisi)

Erişim tarihi (tüm kaynaklar): 2026-12-06. Yöntem: yalnızca web araştırması (WebSearch/WebFetch, GitHub API okuma). Hiçbir WhatsApp/Meta/Zoho hesabına istek atılmadı; hiçbir depo klonlanmadı, kod çalıştırılmadı, bağımlılık kurulmadı. Bu belge hukuki görüş değildir. Üst belge: `docs/dogrulama/qr-kanal-dogrulama.md` (T-23).

İşaretler: **[D]** doğrulandı (kaynak sayfada okundu), **[İ]** ikincil/üçüncü taraf ya da arama özeti, **[?]** bilinmiyor/doğrulanamadı.

Sınırlama: WebFetch bir özetleme modeliyle çalışır; alıntılar özetten gelir, kritik olanlar karar öncesi insan gözüyle kaynaktan yeniden okunmalıdır. Satıcı yardım sayfaları satıcının kendi beyanıdır; bağımsız doğrulama değildir.

Kapsam kuralı: iç mimari tahmin edilmedi. Hesap kısıtlama/ban tespitini aşmaya yönelik teknikler (ör. rastgele gecikmeyle insan taklidi, proxy/IP döndürme, metin çeşitlemesiyle filtre atlatma, WhatsApp destek başvurusunda üçüncü taraf kullanımını gizleme) kaynaklarda geçse de BİLEREK yazılmadı ve bu projede uygulanmamalıdır. Yalnızca resmî dokümanda anlatılan meşru risk azaltma (hız sınırı, rıza, yalnızca mevcut sohbete yanıt) yer alır.

---

## 1. Ürünlerin bağlantı ve işletim yöntemleri

### 1.1 TimelinesAI (kamuya açık yardım/API dokümanları)

| Konu | Bulgu | Durum | Kaynak |
|---|---|---|---|
| Bağlantı akışı | Çalışma alanında "Generate QR Code" ile mevcut hesap bağlanır; QR yalnızca kullanıcı bağlanma/yeniden bağlanma istediğinde üretilir. QR'ın okunamadığı durumlar için "Link by Phone" (telefon numarasıyla eşleme kodu: WhatsApp > Bağlı Cihazlar > "Telefon numarasıyla bağla") seçeneği var | [D] | https://help.timelines.ai/en/articles/12952308-whatsapp-safety-warning ; https://help.timelines.ai/en/articles/12383086-whatsapp-account-disconnected-from-timelinesai |
| WhatsApp uyarıları | Bağlanırken WhatsApp "scam / suspicious device / unusual login" uyarısı gösterebilir; satıcı bunun hesabın riskte olduğunu göstermediğini söyler. Sunucular ABD veya Avrupa'da olabilir (satıcı beyanı) | [D] satıcı beyanı | ilk sayfa |
| Çoklu hat | Fiyat modeli koltuk başı: 1 koltuk = 1 numara; aynı numara hem QR hem API ile bağlanırsa 2 koltuk | [D] | https://timelines.ai/pricing/ (qr-kanal-dogrulama 3. bölüm) |
| Geçmiş senkronu | Bağlanınca sohbet listesi senkronlanır ve her sohbetten en fazla 50 mesaj yüklenir; ekip üyesi sohbeti kaydırdıkça talep üzerine daha fazlası gelebilir. Grup sohbetlerinde bağlanma öncesi mesajlar senkronlanmaz, yalnızca yeni mesajlar görünür | [İ] arama özeti (getting-started ve grup yardım sayfaları; sayfa metni tek tek okunmadı) | https://timelines.ai/knowledge-base/getting-started-with-timelinesai/ ; https://help.timelines.ai/en/article/chats-manage-group-chats-uf3k0 |
| Medya | Alınan 100 MB üstü ek dosya sessizce atlanır (dosya saklanmaz, yer tutucu eklenmez); metin varsa görünür. Gönderimde Starter/Pro 10 MB, Enterprise 50 MB | [D] | https://help.timelines.ai/en/articles/12353541-whatsapp-chats-and-messages-are-not-syncing ; fiyat sayfası |
| Telefon çevrimiçi olma | Yardım sayfası: telefonun şarjlı ve internete bağlı olması, uygulamanın güncel olması gerekir. Neden "telefon çevrimdışı" bağımlılığı olduğu açıklanmıyor | [İ]/[?] (arama özeti; resmî WhatsApp tarafı: 14 gün kuralı, qr-kanal-dogrulama 5) | https://help.timelines.ai/en/article/uhgd6b |
| Oturum kopması nedenleri | WhatsApp sunucu sorunları; ağ kesintisi veya telefon ayarı değişikliği; hareketsizlikten oturum süresinin dolması | [D] | https://help.timelines.ai/en/articles/12383086-whatsapp-account-disconnected-from-timelinesai |
| Yeniden bağlanma | Eski bağlantıyı kaldır, QR'ı yeniden okut; sohbetler "bir iki dakika içinde" geri gelir. Kopukken gelen/giden mesajlara ne olduğu ve geçmişin ne kadarının geri yüklendiği sayfada yok | [D] / boşluk [?] | aynı sayfa |
| Birebir telefondan yanıt | Bazı sohbetlerde WhatsApp kişinin numarasını gizler; "You can't send messages in this chat" çıkar, yanıt telefondan verilmelidir (mesajlar yine senkronlanır) | [D] | https://help.timelines.ai/en/articles/12353541-whatsapp-chats-and-messages-are-not-syncing |
| Teslim durumu | Public API: gönderim durumu "kuyruk"tan "okundu"ya izlenir (`GET /messages/{uid}/status_history`); webhook'larda `message:delivered`, `message:read` var | [D] (webhook sayfası) / [İ] arama özetinde ayrı listelerde bu olaylar görünmemişti; olay listeleri sayfalar arasında tutarsız, canlı Swagger'a bakılmalı | https://timelines.ai/docs/webhook-reference/overview ; https://timelines.ai/docs/public-api-reference/overview |
| Gruplar | Grup sohbetleri destekli (grup API sayfası var); `is_group` alanı webhook yükünde | [D] kısmen | https://timelines.ai/whatsapp-group-api ; webhook sayfası |
| Coexistence | Business app + Cloud API numaraları, Business app ~14 gün açılmazsa kopar; geçmiş içe aktarılmaz, gruplar telefonda kalır (satıcı beyanı) | [D]/[İ] | yardım sayfası 12383086 ; https://timelines.ai/whatsapp-business-api |

Webhook olay modeli (TimelinesAI) [D, https://timelines.ai/docs/webhook-reference/overview]:
- Mesaj: `message:new`, `message:received:new`, `message:sent:new`, `message:reaction`, `message:delivered`, `message:read`, `message:edited`, `message:deleted`.
- Sohbet: `chat:new`, `chat:incoming:new`, `chat:outgoing:new`, `chat:responsible:assigned/unassigned`, `chat:renamed`.
- Arama: `call:*`.
- Hesap: bağlandı/koptu/senkron durdu/senkron sürdü; `whatsapp:account:reachout_timelock:active/cleared` (yeni kişiye ulaşma kısıtı sinyali).
- Yük alanları: `event_type`, `chat{chat_id,is_group,phone,responsible_*}`, `whatsapp_account{phone,...}`, `message{text,direction,origin,timestamp,message_uid,reply_to_uid,sender,recipient,attachments[]}`. Ekler 15 dakika geçerli ön-imzalı URL'dir.
- Teslimat: 2xx beklenir, 5 sn zaman aşımı, toplam 3 deneme, sonra `errors_counter` artar ve sahibe e-posta gider. HTTPS zorunlu.
- **İmza/HMAC bu sayfada tanımlı değil** [D: sayfada yok; varlığı [?]]. Bizim tasarımda alıcı tarafı doğrulama (gizli yol/token, kaynak IP) ayrıca düşünülmeli.

Public API [D, https://timelines.ai/docs/public-api-reference/overview]: Bearer token; mesaj başına kredi (metin 1, ekli 2, hatalı olan iade); "WhatsApp yönergelerine uymak için mesajlar arasında ~2 sn gecikmeyle gönderilir"; `POST /messages`, `POST /chats/{id}/messages`; dosya yükleme; `GET /chats`, `PATCH /chats/{id}` (atama dahil), `GET /chats/{id}/messages`, `GET /whatsapp_accounts`, `POST /whatsapp_accounts/phone_pairing`, `DELETE /whatsapp_accounts/{id}`; hata kodları sayfada yok [?]. Hız sınırı fiyat sayfasında 50 istek/dk, aylık API çağrısı 10k/20k/50k [D, qr-kanal-dogrulama 3].

### 1.2 Diğer ürünler (kısmi)

| Ürün | Bulgu | Durum | Kaynak |
|---|---|---|---|
| Wazzup | QR/kod ile bağlanır; yeni numarayı hemen bağlamak ban riski taşır, önce uygulamada 24 saat ve 10-15 aktif sohbet önerilir; kanal, telefonda WhatsApp ~2 haftada bir açılmazsa Wazzup ve diğer cihazlardan çıkış yapılır, yeniden bağlanmak gerekir; çok sayıda numara bağlanabilir; 3 gün deneme | [İ] arama özeti, sayfa metni okunmadı | https://wazzup24.com/help/how-to-set-up/how-to-connect-whatsapp-personal/ |
| respond.io | QR kanalı ürün olarak sunmaz (resmî API). Kendi SSS'si: API'ye geçiş yalnızca resmî olmayan araç kullananlar için ban riskini azaltır; Meta politikası Business app ve API için aynıdır; kısıtlamayı Meta kaldırır | [İ] arama özeti | https://respond.io/faqs/does-switching-to-whatsapp-api-reduce-ban-risk |
| WATI | Kendi QR özelliği için yardım sayfası bulunamadı; blog "whatsapp-web-qr-code" yalnızca genel QR bilgisi. WATI QR/Web seçeneği | [?] | https://www.wati.io/en/blog/whatsapp-web-qr-code/ |
| Reach, Omnichat, Asksuite | QR bağlantısını "resmî olmayan, Meta tarafından yetkilendirilmemiş, kararsız, ban riskli" olarak anlatan satıcı/blog içeriği | [İ] | https://help.reach.tools/en/docs/whatsappqr/considerations ; https://blog.omnichat.ai/unofficial-whatsapp-business-api/amp/ |
| Whapi.Cloud | Hesap kısıtlanınca mesaj durumu `failed` olur; `reachout_timelock` durumunu sorgulayan uç noktası var | [İ] | https://support.whapi.cloud/help-desk/blocking/account-on-linked-devices-is-restricted-and-the-message-status-is-failed |
| Chat-API tarzı (Z-API, Green-API vb.) | İncelenmedi | [?] | - |

## 2. Ban/kısıtlama riskinin ürünlerce yönetimi (yalnızca resmî yardım/doküman)

TimelinesAI (satıcı yardım sayfaları, [D] satıcı beyanı):
- Ban kararı yalnızca WhatsApp'ındır, satıcı garanti vermez (https://help.timelines.ai/en/article/whatsapp-mass-messaging-best-practices-185u61o/).
- Yasak davranışlar: istenmeyen mesaj, spam, kişileri izinsiz gruba ekleme (https://help.timelines.ai/en/article/whatsapp-bans-what-to-do-if-my-number-was-banned-yvemsf).
- Rıza belgelemesi, kişilerin önce yazması (ör. web sitesinde WhatsApp düğmesi) "ban olasılığını belirgin azaltır".
- Toplu mesaj: sayısal günlük/saatlik üst sınır yayımlanmamış; yeni sohbetlere aynı içeriği kısa sürede çok kişiye göndermekten, ilk mesajda teklif/ek/bağlantıdan, cevapsız yüksek hacimden kaçınma; engelleyen alıcıya yeniden yazmama; kişilerden önce "ileride teklif almak ister misiniz?" diye izin sorma.
- Isınma/numara sağlığı: yeni hesabı önce telefon uygulamasında düzenli kullanma (ilk 20-30 kişiyle uygulamadan yazma, 200+ mesajlık gerçek konuşma), kendi SIM'i olan mobil numara; sanal/sabit numara ve Business app'te yeni kişilere toplu yazmak daha riskli; web oturumu bağlamak ve web'den yeni kişiye yazmak "daha sıkı denetim".
- Ban sonrası: telefon uygulamasında birkaç gün gerçek karşılıklı konuşma, sonra kademeli geri dönüş.
- NOT (alınmadı): sayfalar bazı adımları (farklı ağ/cihaz önerileri; destek başvurusunda üçüncü taraf kullanımından bahsetmeme) tespiti atlatma/gizleme niteliğinde tarif ediyor. Bunlar bu projeye ALINMAZ; WhatsApp'a gerçeğe aykırı beyan hukuki ve itibar riski doğurur.

WAHA (https://waha.devlike.pro/docs/overview/how-to-avoid-blocking/ [D]):
- "Bot asla konuşma başlatmamalı, yalnızca gelen mesaja yanıt vermeli"; kullanıcının bota önce yazması için `wa.me` bağlantısı; ardışık yüksek hacim yerine saatlik partiler ve ara; kısa mesaj; rıza dışı çoklu mesaj yok; numarayı kaydetmeyen alıcıların spam işaretlemesi ban riski; şikayet edilen bağlantılardan kaçınma.
- Yeni kişilere çok yazan hesaplarda WhatsApp "reachout timelock" uygulayabilir: yeni kişiye gönderim `463` hatasıyla düşer, oturum bağlı kalır; "mesaj sınırı (capping)": döngü başına yeni kişi kotası, dolunca `475`, `FIRST_WARNING`/`SECOND_WARNING` uyarıları görülünce yavaşlanmalı; oturumu yeniden başlatmak/eşlemek kotayı SIFIRLAMAZ, kısıt kendiliğinden kalkar [D].
- WAHA 2026.7: timelock durumu `session.status` olayında (`reachoutTimelock.isActive`, `timeEnforcementEnds`) ve `me` uç noktasında; "kampanyaları duraklat" önerisi [D] https://waha.devlike.pro/blog/waha-2026-7/.
- Bu sayfada ayrıca tespit atlatma niteliğinde taktikler var; alınmadı.

whatsapp-web.js ve Baileys README: "botlara/resmî olmayan istemcilere izin verilmez, engellenmeme garantisi yok"; Baileys: ToS ihlalini, spam, toplu/otomatik mesajı onaylamaz [D] (https://github.com/pedroslopez/whatsapp-web.js ; https://github.com/WhiskeySockets/Baileys).

Çıkarım (ADR-010 için, kaynaklardan türetilmiştir): sinyal olarak (a) reachout timelock/capping hata kodu ve olayı, (b) gönderim başarısızlığı oranı, (c) oturum kopmaları sistemde yüzeye çıkarılmalı; timelock sırasında yeniden eşleme YAPILMAMALI (aksi etkisiz).

## 3. Oturum kimliği saklama ve güvenlik (dokümanda yazanlar)

| Proje | Bulgu | Durum | Kaynak |
|---|---|---|---|
| Baileys | `creds.update` olayında kimlik bilgileri HEMEN kalıcılaştırılmalı, aksi hâlde oturum kaybolur. `useMultiFileAuthState` "üretim için önerilmez; auth hatalarına yol açabilir". Özel depo yazarken `keys.set` dönmeden önce kalıcı yazmalı, `null` = silme. Signal anahtarları her mesajda güncellenebilir; kaydedilmezse gönderim/şifre çözme bozulur. Auth verisi "SSH özel anahtarı gibi" korunmalı, sürüm kontrolüne konmaz | [D] | https://baileys.wiki/authentication/session-management.md |
| whatsapp-web.js | `NoAuth` (kayıt yok), `LocalAuth` (kalıcı disk gerekir; geçici diskte çalışmaz), `RemoteAuth` (MongoDB/S3 eklentileri, periyodik yedek; ilk kayıt ~1 dk sürer, `remote_session_saved` beklenmeli) | [D] | https://wwebjs.dev/guide/creating-your-bot/authentication.html |
| WAHA | Oturum verisi yerel dosya (kalıcı birim), PostgreSQL veya MongoDB (MongoDB kullanımdan kalkıyor); medya yerel (varsayılan 180 sn ömür), PostgreSQL veya S3 uyumlu; `X-Api-Key` (SHA-512 özeti olarak saklanabilir), kapsamlı anahtarlar (yalnızca medya / yalnızca QR-kontrol), API'yi kamuya açma, HTTPS ters vekilde; webhook HMAC: `X-Webhook-Hmac` (ham gövde, SHA-512) | [D] | https://waha.devlike.pro/docs/how-to/storages/ ; /security/ ; /events/ |
| WAHA | Şifreleme durumu (diskte/DB'de oturum verisi şifreli mi) dokümanda yok | [?] | - |
| TimelinesAI | Frankfurt (AB) VPC beyanı, aktarımda TLS, diskte AES-256, DPA (md. 28) ToS'a dahil, alt işleyenler DPA Ek-I'de; 3. taraf denetim (SOC2/ISO 27001) bulunamadı. Oturum kimliğinin (şifreleme anahtarları) nasıl saklandığı yazılı değil | [İ] arama özeti | https://timelines.ai/security-standards-v2 |

Çıkarım: oturum kimlik materyali (Signal anahtarları) fiilen hattın tam erişim anahtarıdır; kaybı = hat ele geçirilmesi riski. Şifreli (envelope/KMS) saklama, erişim kısıtı, loga yazmama gereklidir (kaynaklar benzetmeyi doğrular; şifreleme önerisi bizim çıkarımımız).

## 4. İşlevsel kısıtlar

- Şablon yok: QR hatlarında Meta şablon/24 saat penceresi mekanizması yoktur; pencere kuralı yalnızca resmî API numaralarında geçerli (TimelinesAI yardım sayfası ayrımı gösterir) [D].
- Hat başına kanal: Bağlı cihaz sınırı 4 + birincil telefon; 14 gün kuralı (qr-kanal-dogrulama 5) [D].
- Geçmiş: sınırlı (TimelinesAI ~50 mesaj/sohbet [İ]; Baileys varsayılan profilde kısıtlı, `syncFullHistory` bellek/açılış süresini artırır [D, https://baileys.wiki/advanced/history-sync.md]; resmî eşik [?]).
- Gruplar: TimelinesAI bağlanma öncesi grup geçmişini almaz [İ].
- Gizli numara (LID): bazı sohbetlerde numara görünmez, panelden yanıt yazılamayabilir [D]. Baileys 7.x'te LID geçişi kırıcı değişiklik olarak anılır [D, baileys.wiki/migration/v7.md].
- Medya: WAHA'da yerel varsayılan ömür 180 sn (kalıcılık için ayrı depo şart) [D]; TimelinesAI 100 MB alma / 10-50 MB gönderme sınırı [D].
- Ücretli/kota: TimelinesAI koltuk başı + otomasyon kotası + API çağrı kotası [D]; WAHA ücretsiz/topluluk desteği, Core-Plus ayrımı doğrulanamadı [?]; Evolution ek lisans koşulları (bkz. 6).
- Güvenilirlik: satıcılar da (TimelinesAI "WhatsApp büyük güncellemeleri altyapıyı etkileyebilir") sessiz kırılmayı kabul eder [D]; WAHA motor değişiminde API/webhook yükü önemli farklılaşabilir [D].

## 5. Hazır ürün API'si ile kendi bağlayıcıyı yazmanın karşılaştırması

| Boyut | Hazır ürün (TimelinesAI vb.) | Kendi bağlayıcı (Baileys/WAHA/Evolution/wweb.js) |
|---|---|---|
| Bakım yükü | Satıcı protokol değişimini ve oturum işletimini üstlenir (ama kopma sizde görünür) | Protokol değişimi, 7/24 oturum işletimi, yamalama bizde; Baileys'te aynı hafta 3 sürüm ve çok sayıda advisory [D, qr-kanal-dogrulama 2] |
| Maliyet | Koltuk başı ~$28-49/ay + API kotası; ölçekte doğrusal artar [D] | Lisans ücretsiz (Evolution hariç koşullar); işletim ve mühendislik maliyeti |
| Veri yeri / DPA | AB (Frankfurt) beyanı + DPA var, ama ABD şirketi; alt işleyen listesi doğrulanmadı; KVKK yurt dışı aktarım hukuk teyidi gerekir [İ]/[?] | Türkiye'de barındırılabilir (K9 ile uyumlu); DPA gereksiz ama güvenlik yükü bizde |
| Kilitlenme | Webhook/API şeması ve koltuk modeli satıcıya bağlı; veri dışa aktarım koşulu belirsiz (30 gün dışa aktarım beyanı, [İ]) | Çıkış serbest; kendi veri modelimiz |
| Ban riski | Hesapta kalır (satıcı garanti vermez) | Hesapta kalır; ayrıca "toplu davranış" yanlış yapılandırması bizim sorumluluğumuz |
| Hız | Hızlı başlangıç; Zoho entegrasyonu hazır (ayrıntı [?]) | Daha yavaş; ama K13 (sohbetler platformda yaşar, kendi yetki modeli K15) için hazır ürün zaten yetersiz kalabilir |
| Yetki modeli (K15) | Ürünün kendi rol/atama modeli (örn. `chat:responsible:*`); CEO/Admin hiyerarşisi, audit append-only bizim tarafımızda yeniden kurulmalı | Tam kontrol |

Öneri (girdi, karar ürün sahibinde): ilk pilotta kanal-bağımsız çekirdek + tek bir bağlayıcı arkasında ince "adaptör" sınırı; kendi bağlayıcı için açık kaynak ağ geçidi (WAHA/Evolution gibi) bir süreç olarak izole edilip yalnızca webhook/HTTP üzerinden konuşulur. Hazır ürün, doğrulanana kadar veri sınıflandırması (sağlık verisi) nedeniyle öncelikli aday değildir [?].

## 6. Açık kaynak depo incelemesi

Tüm veriler GitHub API/README/raw dosya okumasıdır (erişim 2026-12-06). "Açık sorun" sayısı GitHub'ın `open_issues_count` değeridir ve PR'ları da içerir (önceki belgedeki ayrı issue/PR sayılarıyla uyuşmayabilir).

| Depo | Lisans (SPDX) | Son push / sürüm | Güvenlik uyarıları (GitHub advisories) | Not |
|---|---|---|---|---|
| devlikeapro/waha | Apache-2.0 [D, api.github.com/repos/devlikeapro/waha] (önceki belgede [?] idi; WAHA Plus ayrımı yine doğrulanamadı) | push 2026-12-02; sürüm 2026.11.1 (2026-12-02) [D]; ~499 açık | Yayımlanmış advisory yok (boş liste) [D]; "yok" ≠ güvenli, çünkü Baileys/NOWEB tabanı etkilenebilir [?] | Çoklu motor (WEBJS, WPP, NOWEB, GOWS); olay ve HMAC modeli iyi belgelenmiş; `FAILED` durumu yeniden eşleme gerektirir |
| EvolutionAPI/evolution-api | NOASSERTION (GitHub tanıyamadı) [D]; LICENSE dosyası: Apache-2.0 + ek koşullar: ön yüzde logo/telif kaldırılamaz; başka projeye dahil edilirse sistemde "Evolution API kullanılıyor" bildirimi gösterilmeli; belirli koşullarda üreticiden ticari lisans gerekebilir [D, raw LICENSE] | push 2026-12-02; 2.3.8 (2026-11-23) [D]; ~285 açık | Yayımlanmış advisory yok [D] | **Ticari kısıt: ayrı işaret.** Kod kopyalama yok; kullanırsak hukuk teyidi + üreticiyle ticari lisans sorusu. Baileys tabanlıdır |
| WhiskeySockets/Baileys | GitHub `license: null` (SPDX yok) [D]; README MIT'i anar [D] | push 2026-12-06; v7.1.0 (2026-12-05) [D]; ~310 açık | 2026-12-04 tarihli 6 advisory (3 yüksek, 2 orta, 1 düşük) + CVE-2026-48063 (kritik, hist sync/sahtecilik) [D, qr-kanal-dogrulama 2]; bu turda yeniden çekilmedi | **Güvenlik uyarılı; çok yeni major, hızlı kırılma.** Resmî olmayan; lisans metni dosyadan teyit edilmeli |
| pedroslopez/whatsapp-web.js | Apache-2.0 [D] | push 2026-12-06; v1.34.8 (2026-11-12) [D]; ~123 açık | Yayımlanmış advisory yok (boş liste) [D] | Puppeteer/Chromium tabanlı: ağır, tarayıcı sürümüne bağımlı; sürümler arası aylar |
| chatwoot/chatwoot | NOASSERTION (MIT çekirdek + `enterprise/` ticari dizin; bu turda LICENSE okunmadı) [İ] | push 2026-12-06; ~1701 açık [D] | İncelenmedi [?] | Resmî WhatsApp Cloud/360dialog kanalları var [İ]; **QR/Baileys kanalı için resmî doküman veya PR bulunamadı [?]**; topluluk çözümleri (WAHA, Evolution) Chatwoot'a webhook ile bağlanır (WAHA 2026.11.1 notları "ChatWoot" ayarı içerir [D]) |
| ribato22/MultiWA | MIT [D] | push 2026-12-03; 41 yıldız; oluşturma 2026-06-14 [D] | İncelenmedi | Whatsapp-web.js + Baileys, panel + ekip gelen kutusu iddiası; **genç, düşük benimsenme: şüpheli/olgunlaşmamış sayılmalı**, yalnızca fikir kaynağı |
| rmyndharis/openwa | MIT [D] | push 2026-12-06; 17.7k yıldız; oluşturma 2026-02-02 [D] | İncelenmedi | Kısa sürede çok yıldız: organik büyüme doğrulanamaz; **şüpheli**, kod incelemesi olmadan kullanılamaz [?] |
| aldinokemal/go-whatsapp-web-multidevice | doğrulanmadı | v9.1.0 notlarında Chatwoot yönlendirmesi var [İ] | [?] | whatsmeow (Go) tabanlı alternatif; yalnızca not |

Lisans uyumu (kopyalanabilir mi?):
- Apache-2.0 (WAHA, whatsapp-web.js): kopyalanabilir ama NOTICE/atıf zorunlu; bu projede kod kopyalanmaz, yalnızca fikir.
- MIT (MultiWA/OpenWA): izinli ama güven sorunu nedeniyle kopyalama önerilmez.
- Evolution: Apache + ek koşullar; ticari kısıt riski, kopyalama yok, kullanım için hukuk teyidi.
- Baileys: lisans metadatası belirsiz; kullanım öncesi LICENSE dosyası doğrulanmalı.
- GPL/AGPL: incelenen depolarda bulunmadı [D için bu depolar kapsamında]. Başka depo eklenirse ayrıca işaretlenecek.

### 6.1 Mimari desenler (dokümandan)

Baileys (https://baileys.wiki/concepts/events.md, /advanced/history-sync.md [D]):
- Olaylar: `connection.update` (QR, bağlanma, kopma), `creds.update`, `messages.upsert` (`notify` gerçek zamanlı / `append` geçmiş-doldurma), `messages.update` (teslim/okundu), `messaging-history.set` (geçmiş parçaları; `isLatest`, `progress`, `syncType`), `groups.*`.
- Kopma: `DisconnectReason.loggedOut` dışında soket yeniden başlatılır; loggedOut ise yeniden kimlik doğrulama (QR).
- Geçmiş ters kronolojik parçalarla gelir; `receivedPendingNotifications` çevrimdışı birikenlerin yetişildiğini gösterir; talep üzerine `fetchMessageHistory`.
- Mesajı yeniden şifrelemek/yeniden denemek için `getMessage` geri çağrısı mesajı saklayan bir depodan dönmeli.

WAHA (https://waha.devlike.pro/docs/how-to/sessions/ [D]):
- Durum makinesi: STOPPED, STARTING, SCAN_QR_CODE, WORKING, FAILED (+ PASSKEY_REQUIRED, 2026.7). QR 60 sn, sonra 20 sn aralıklı, en çok 6 kod; sonra FAILED ve yeniden başlatma.
- Önce Restart, olmazsa Logout + Start. Stop çıkış yapmaz; Logout kimliği siler; Delete yapılandırmayı da siler.
- Olaylar: `session.status`, `message`, `message.any`, `message.ack` (ERROR -1, PENDING 0, SERVER 1, DEVICE 2, READ 3, PLAYED 4), `message.edited`, `message.revoked`, `group.v2.*`; webhook yeniden deneme politikaları (constant/linear/exponential+jitter) ve HMAC.
- Çoklu oturum bir kapsayıcıda; aynı işçi yeniden başlayınca oturumlar otomatik yeniden başlar.

TimelinesAI webhook şeması (bölüm 1.1): bizim `chat_id`/`message_uid` ayrımı için iyi bir örnek: sohbet ve mesaj kimliği ayrı, `origin`/`direction` alanları var.

### 6.2 ADR-010 için kullanılabilecek tasarım kalıpları

1. Kanal-bağımsız çekirdek + adaptör: çekirdek yalnızca normalize olay ve komut bilir (bkz. bölüm 7); WAHA/Baileys/Cloud API farkı adaptörde kalır (WAHA motor değişimi bile yükü bozabiliyor).
2. Oturum durum makinesi açık: `bağlanıyor / qr_bekliyor / çalışıyor / koptu / kısıtlı(timelock) / çıkış_yapıldı / geçmiş_senkron`; durum geçişleri audit'e yazılır.
3. Kopma türü ayırımı: `loggedOut` (insan müdahalesi, QR) ile geçici kopma (otomatik yeniden bağlan, geri çekilmeli) ayrı ele alınır.
4. Geçmiş senkronu ayrı bir akış: `append`/geçmiş mesajlar "yeni mesaj" bildirimi üretmez; ilerleme (`progress`, `isLatest`) izlenir; idempotent `message_uid` ile kayıt (append-only kural 2 ile uyumlu).
5. Teslim durumu: tek yönlü ilerleyen sıra (bekliyor -> sunucu -> cihaz -> okundu -> oynatıldı; hata ayrı); geri düşen olaylar yok sayılır.
6. Webhook alımı: imza/HMAC doğrula -> ham kaydet -> 200 -> kuyruk (AGENTS.md mimari ilkesi). Not: TimelinesAI imza belgelemiyor; WAHA HMAC (SHA-512) belgeliyor. 5 sn zaman aşımı sınırı yanıtın hızlı olmasını gerektirir.
7. Gönderim kapısı kanal öncesinde: yetki (K15) -> hız sınırı -> yalnızca mevcut sohbet kuralı -> kill switch -> adaptör. Timelock/capping sinyali kapıyı otomatik kapatır; yeniden eşleme yapılmaz.
8. Oturum sırrı ayrı kasada: şifreli, erişimi kısıtlı, loglanmaz; her `creds.update` kalıcılaştırılmadan onaylanmış sayılmaz (Baileys uyarısı).
9. Medya: harici nesne deposuna hemen kaydet (WAHA 180 sn varsayılan ömür, TimelinesAI ön-imzalı 15 dk URL); boyut sınırları ve "indirilemedi" durumu açık modellenir.
10. Yönlendirme verisi: `chat_id` bizim UUID'miz; dış kimlik (jid/LID/telefon) ayrı eşleme tablosunda (LID geçişi ve gizli numara).
11. İşletim görünürlüğü: hat başına sağlık paneli (son mesaj zamanı, son kopma, 14 gün kuralı sayacı, yeniden QR gereksinimi uyarısı).

### 6.3 Kaçınılacak tuzaklar

- Dosya tabanlı oturum deposunu (`useMultiFileAuthState` tarzı) üretimde kullanmak (Baileys uyarısı [D]).
- Oturum kopunca otomatik yeniden eşleme/QR döngüsü ve timelock sırasında yeniden başlatma (etkisiz; kısıtı kötüleştirme riski kaynaklarda uyarılmış [D]).
- Resmî olmayan kütüphane sürümüne kilitlenmeden yükseltme; Baileys'te `<7.0.1` için "hemen yükselt" uyarısı [D]: sürüm sabitleme + güvenlik izleme + test hattında doğrulama.
- Tarayıcı tabanlı motorlar (WEBJS/WPP) için kaynak yükü hesaba katılmadan çoklu hat planlamak [D].
- Tek bir motora/satıcıya şemayla kilitlenmek (WAHA motorları arası yük farkı [D]).
- Tespit atlatma tekniklerine (proxy döndürme, insan taklidi gecikmeleri, destekte gerçeği gizleme) yönelmek: kapsam dışı, hukuki ve itibar riski; önerilmez.
- Evolution lisans koşullarını okumadan ürüne gömmek [D].
- Yıldız sayısı yüksek ama genç, tek yazarlı projeleri (ör. OpenWA) incelemesiz benimsemek.
- Mesaj içeriğini (hasta verisi) satıcı alt işleyen listesi ve yurt dışı aktarım teyidi olmadan yurt dışı hizmete akıtmak (K9, K7).
- Telefon çevrimiçi olma gereğini görmezden gelmek: 14 gün kuralı sayacı ve uyarısı olmadan hat sessizce kopar (qr-kanal-dogrulama 5).

## 7. ADR-010 için "kanal-bağımsız çekirdek" arayüz önerisi

Çekirdek yalnızca aşağıdaki normalize olaylar ve komutlarla konuşur. Alan adları öneridir; kod değildir. Kimlikler bizimdir (`chat_id` UUID, `hat_id`); dış kimlikler `kanal_ref` altında opak taşınır.

Olaylar (adaptör -> çekirdek), her biri zarf alanlarıyla: `olay_id` (idempotency), `hat_id`, `kanal_turu` (qr | cloud_api), `alindi_ts`, `kaynak_ts`.

| Olay | Anlam | Ana alanlar |
|---|---|---|
| `mesaj_geldi` | Gelen mesaj (gerçek zamanlı) | `chat_ref`, `kanal_mesaj_id`, `gonderen_ref`, `tur`, `metin?`, `medya[]?` (depolama anahtarı, mime, boyut, durum), `yanit_kimligi?`, `grup_mu` |
| `mesaj_gitti` | Giden mesaj gönderildi (platformdan veya telefondan; kaynağı ayırt et) | `chat_ref`, `kanal_mesaj_id`, `komut_id?` (platformdan ise), `kaynak` (platform | telefon | bilinmiyor), içerik alanları |
| `teslim_durumu` | Giden mesajın durumu | `kanal_mesaj_id`, `durum` (bekliyor | sunucu | cihaz | okundu | oynatıldı | hata), `hata_kodu?` |
| `oturum_durumu` | Hat bağlantı durumu | `durum` (bağlanıyor | qr_bekliyor | çalışıyor | koptu | çıkış_yapıldı | kısıtlı | senkron_askıda), `neden?`, `kisit_bitis?`, `qr_gerekli` (bool) |
| `gecmis_senkron` | Geçmiş doldurma parçası ve ilerleme | `parca_no`, `ilerleme_yuzde?`, `son_parca` (bool), `mesajlar[]` (aynı mesaj şeması, "geçmiş" bayrağıyla; bildirim üretmez) |

Ek (isteğe bağlı) olaylar: `mesaj_duzenlendi`, `mesaj_silindi` (silme append-only gereği yeni satır), `grup_degisti`, `kisit_uyarisi` (reachout timelock/capping sinyali).

Komutlar (çekirdek -> adaptör): `mesaj_gonder(chat_ref, icerik, komut_id)` (adaptör öncesi yetki, hız sınırı, mevcut sohbet kuralı, kill switch çekirdekte), `hat_baslat/durdur`, `qr_iste`, `gecmis_iste(chat_ref, adet)`, `medya_getir`.

Adaptör sözleşmesi: olay at-least-once ve sırasız gelebilir; çekirdek `olay_id` ve `kanal_mesaj_id` ile tekilleştirir; `teslim_durumu` yalnızca ileri geçerlidir; `oturum_durumu` son geçerli durumdur.

## 8. Ürün sahibine açık sorular (bu araştırmadan doğanlar)

1. Pilot için hazır ürün (TimelinesAI, WAHA'yı kendi barındırmak, Evolution) hangisi? Sağlık verisinin yurt dışındaki satıcıdan geçmesine izin var mı (K9)?
2. Gönderim kapsamı: yalnızca mevcut sohbetlere yanıt kuralı (K16) kalıcı mı? Yeni kişiye ilk mesaj (örn. randevu hatırlatma) isteniyor mu? Bu, timelock/capping riskini doğrudan artırır.
3. Hat kaybı olursa iş sürekliliği: yedek hat ve geri dönüş planı var mı?
4. Geçmiş beklentisi: bağlanma anında ne kadar geçmiş gerekli? Kaynaklar sınırlı geçmiş (örn. sohbet başına ~50 mesaj, grup yok) gösteriyor; bu yeterli mi?
5. Gruplar kapsamda mı (hasta/personel grupları)?
6. Çalışanların telefonu 14 günde bir WhatsApp'ı açmayı üstlenir mi; hat telefonu kimde ve şirket SIM'i mi?
7. Evolution gibi ek lisans koşullu bileşenlerin kullanımına hukuk bakışı istenir mi; açık kaynak ağ geçidini kendimiz barındırıp güvenlik yamalama sorumluluğunu (Baileys örneği) kabul ediyor muyuz?
8. QR hatlarının timelock/capping sinyali gelince gönderim otomatik durdurulsun mu (öneri: evet)?
9. Oturum anahtarı kasası için kabul edilebilir yöntem (KMS/HSM, yerel anahtar yönetimi)?

## 9. Kapanmayan doğrulamalar

- TimelinesAI: Zoho entegrasyon ayrıntısı, DPA Ek-I alt işleyenler, webhook imzası, olay listesi tutarsızlığı (canlı Swagger), 50 mesaj/sohbet sınırının resmî sayfadan teyidi, "Mass Messaging Best Practices" sayılarının güncelliği.
- WAHA: Core/Plus ayrımı ve lisans kapsamı, oturum verisi şifreleme, `Reachout Timelock` dokümanının tam sayfası.
- Baileys: LICENSE dosyası, 2026-12-04 advisory yamalarının Evolution/WAHA'ya etkisi, `fetchMessageHistory` sınırları.
- whatsapp-web.js: ack/durum olayları ve sürüm bağımlılığı ayrıntısı (README'de bulunamadı).
- Chatwoot: LICENSE ve QR kanalı durumu; Wati/Respond.io/Wazzup QR resmî yardım sayfaları; Z-API/Green-API.
- Önceki belgedeki açık kalemler (Meta sağlık hükmü, KVKK kararları) bu belgede ele alınmadı.
