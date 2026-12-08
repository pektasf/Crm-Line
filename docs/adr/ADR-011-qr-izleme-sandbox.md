# ADR-011: QR izleme sandbox'ı (tek test hattı, yerel)

Durum: KABUL (2026-12-08, ürün sahibi, K30). Yalnızca sandbox içindir; ADR-010'u onaylamaz ve üretim tasarımı değildir.

## Karar
- Adaptör: **WAHA 2026.11.1, NOWEB**, imaj özeti sabit (`apps/sandbox/docker-compose.yml`). Nihai adaptör seçimi değildir (ADR-010).
- Ayrı uygulama `apps/sandbox`: ingest + tek sayfalık HTML panel. Mevcut Meta/Zoho kodu ve worker kullanılmaz (worker her kaynaktan olay alır ve Zoho işi açar).
- Ayrı, atılabilir PostgreSQL (`izgi_sandbox`, 0001–0004). Yeni migration yok. Uygulama `izgi_app` ile bağlanır (append-only, ADR-002).
- `messages.content` **AES-256-GCM ile şifreli** yazılır. ADR-004'ün "content yazılmaz" kuralı worker için aynen geçerlidir; bu istisna yalnızca sandbox DB'sidir. Anahtar `apps/sandbox/.env.local` içindedir (anahtar yönetimi değildir, ADR-009 yerine geçmez).
- Ham webhook yükü **saklanmaz** (düz metin taşır). "Ham kaydet → kuyruk" yerine eşzamanlı yazılır; hata olursa 500 döner, WAHA sınırlı sayıda yeniden dener.
- Ingest: ham gövde üzerinden HMAC-SHA512 (hat başına tek sır). Kuruluş ve kanal sunucuda sabittir, gövdeden alınmaz. K28'deki kısa ömürlü belirteç **uygulanmadı** (tek program, yerel).
- Tüm portlar 127.0.0.1. WAHA dashboard ve Swagger kapalı, API anahtarı kapta yalnızca SHA-512 özeti. Panel tek parolayla (HTTP Basic) ve `Host`/`Origin` denetimiyle korunur; Docker kapları `host.docker.internal` üzerinden panele ulaşabildiği için parola şarttır. Bu, kullanıcı yetkisi değildir (ADR-006 yerine geçmez).
- Panele ve DB'ye alınmayanlar: grup, Status, kanal, yayın, medya, geçmiş. Gönderim yalnız aşağıdaki yanıt kapısındandır.
- **Yanıt (K32):** `sender.ts` → `POST /api/sendText`. Kapalı başlar; yalnız gelen mesajı olan sohbet; 3 sn aralık, saatte 30, günde 100 (bellekte); hata veya belirsiz sonuçta tekrar yok ve gönderim kapanır. Giden mesaj `message.any` yankısıyla kaydedilir. "Yazıyor" taklidi ve rastgele gecikme bilerek yoktur (ADR-010 §6).
- **Arayüz (K33):** React + Vite (`apps/sandbox/web`), aynı sunucudan; veri `/api/*` JSON. Next.js/NestJS (ADR-001) sandbox için ertelendi. CSP `'self'`, satır içi betik/stil yok.
- Profil fotoğrafı: sunucu WAHA'dan adresi alır, yalnız `https://*.whatsapp.net` görselini (≤1 MB, jpeg/png/webp) tarayıcıya aktarır; diske yazılmaz.
- **Medya (K33):** WAHA indirir (`WAHA_EVENTS_DOWNLOAD_MEDIA`), sunucu yalnız `/api/files/` yolundan, izinli MIME ve ≤25 MB alır; `apps/sandbox/media/` altında AES-256-GCM. Belge `attachment`, `nosniff`. Alınamayan medya mesajı düşürmez ve **sonradan yeniden denenmez**. WAHA kendi kabında dosyayı 180 sn şifresiz tutar.
  Klasör sınırı 1 GB. `down -v` medyayı **silmez**; `apps/sandbox/media/` ayrıca silinir. İndirme adının uzantısı türden zorlanır; dosya içeriği taranmaz.
- **Teslim durumu:** `message.ack` → `message_delivery_events`; yalnız en ileri durum gösterilir.
- Okunmamış sayacı `chats.unread_count`; yalnız panel içindir, WhatsApp'ta okundu işaretlemez.
- **Zoho (K31, yalnız deneme hesabı):** 10 sn'de bir, sırayla: numara → `Leads/search?phone` (`+90…`, sonra `90…`) → yoksa Lead aç (`Last_Name`, `Phone`) → `patients` + `chat_patient_links` (`phone_match`; açılan kayıt için de). Birden çok eşleşmede bağlanmaz. Mesaj metni Zoho'ya gitmez. Saatlik 8 sınırı ve bekleme notları bellektedir (yeniden başlatınca sıfırlanır). Kalıcı iş kuyruğu yoktur.
- **WAHA deposu açık** (`store.enabled`, `fullSync: false`): gizli kimliği (`@lid`) numaraya çevirmek için. Canlı denemede mesaj verisinde numara gelmedi ve depo kapalıyken çeviri 400 döndü; depo açıkken çalıştı (2026-12-08).

## Neden
En küçük doğrulanabilir dilim: bağlı cihaz yolu gerçekten çalışıyor mu, mesaj bir kez kaydedilip görünüyor mu.

## Alternatifler
Baileys'i doğrudan kullanmak (oturum işletimi ve 12/2026 güvenlik uyarıları, T-23); hazır ürün (veri yurt dışında); mevcut webhook/worker'a WAHA eklemek (Zoho işi ve ham metin saklama).

## Riskler
- Resmî olmayan bağlı cihaz: WhatsApp hattı kısıtlayabilir (K16).
- WAHA oturum anahtarı Docker biriminde; **diskte şifreleme belgelenmemiş**. Bu anahtar hatta tam erişim verir.
- WAHA'nın loglarda mesaj gövdesini yazmama garantisi belgelenmemiş; log seviyesi `warn`, boyut sınırlı.
- Uygulama kapalıyken gelen mesajlar, WAHA yeniden denemeleri tükenirse **kaybolur**. "Kayıp yok" iddiası yoktur.
- Bu bilgisayarda aynı kullanıcıyla çalışan bir program `.env.local` dosyasını okuyup her şeye erişebilir.
- Yalnızca mesaj metni şifrelidir; **numara/kimlik ve WhatsApp adı DB'de düz metindir**. Panel ekran görüntüsü veya DB dökümü paylaşılmaz (kural 1); test bitince `down -v`.
- WAHA deposu, test hattının geçmişini (belgeye göre yaklaşık 3 ay) kendi biriminde **şifresiz** tutar.
- Lead açma isteği belirsiz biterse (zaman aşımı) ve Zoho araması gecikirse **mükerrer Lead** açılabilir.
- Açılan Lead isteğinde `trigger` verilmez: Zoho otomasyonları çalışır (K19). Deneme hesabında e-posta/mesaj atan kural varsa tetiklenir.
- "Karşı taraf başlattı" ölçütü yalnız kayıtlı mesajlara bakar: bağlantıdan önce bizim başlattığımız sohbet de Lead açtırabilir.
- Mükerrer koruması (numara hafızası) bellektedir; yeniden başlatınca sıfırlanır.
- Sandbox kök `.env` dosyasını yükler; oradaki `ZOHO_*` değerleri **deneme hesabına** ait olmalıdır.
- Yanıt, WhatsApp'ın numarayı kısıtlama riskini artırır (K16). Kimin gönderdiği kaydedilmez; audit ve yetki yoktur (ADR-006 yerine geçmez).
- Gönderim sınırları süreç ömrüncedir; yeniden başlatınca sıfırlanır (gönderim yine kapalı başlar).
- Aynı kişi iki kimlikle (`@lid`, `@c.us`) iki sohbet olarak görünebilir; giden mesaj yansıması canlı hatta doğrulanacak.

## Doğrulama kaynakları (2026-12-08)
https://waha.devlike.pro/docs/how-to/security/ · /config/ · /events/ · /sessions/ · /storages/ ; https://github.com/devlikeapro/waha (Apache-2.0, yayımlanmış güvenlik uyarısı listesi boştu).
