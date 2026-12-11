# ADR-016: Kullanıcı yönetimi, kullanıcı takibi, kapatma anahtarı ve yerel yedek (sandbox)

Durum: ÖNERİLDİ (2026-12-10). Dayanak: K38 (ürün sahibi, 2026-12-10), ADR-011, ADR-013. Kapsam: yalnız `apps/sandbox`, yerel, gerçek hasta verisi yok (K34). **Yeni migration gerekmez** (0006'ya da dokunmaz).

## Karar
1. **Kullanıcı yönetimi (yalnız yönetici, her işlem audit log'a hedefle yazılır):** ad/rol düzenleme, askıya alma ve yeniden etkinleştirme, parola sıfırlama. Kural: kendini askıya alamaz, kendi rolünü değiştiremez, kendi parolasını "sıfırlama" yoluyla değiştiremez; **son aktif yönetici** askıya alınamaz veya düşürülemez (aktif yöneticiler `FOR UPDATE` ile kilitlenip aynı işlemde sayılır, iki yöneticinin eşzamanlı düşürmesi yarışmaz). Rol değişimi `role_assignments` satırını `valid_to` ile kapatıp yenisini ekler (silinmez). Askıda oturumlar anında kapanır.
2. **Parola sıfırlama:** parola yönetici tarafından verilir veya sunucu 12 karakterlik geçici parola üretir; yanıtta bir kez döner, **saklanmaz, loglanmaz**. Parola `scrypt` ile yazılır (ADR-013), tüm oturumlar kapanır, bellekteki giriş kilidi kalkar. **İlk girişte değiştirme zorunlu değildir**: bunun için `user_credentials` üzerinde yeni sütun (şema kararı) gerekir; zorunlu yapılacaksa architect kararı + migration ister. Kullanıcı `POST /api/password` ile kendi parolasını (mevcut parolayı bilerek) değiştirir; tüm oturumları kapanır.
3. **Kullanıcı takibi (`GET /api/users/activity`, yalnız yönetici):** kullanıcı başına son giriş (`user_sessions`), son görülme (en yeni: giriş, audit işlemi, bellekteki son istek), hat durumu (WAHA), açık ve bekleyen sohbet, en uzun bekleme, bugünkü (Europe/Istanbul) gönderilen/alınan mesaj sayısı, son 7 günün ortalama ilk yanıt süresi. Hepsi mevcut tablolardan **sayım/zaman** olarak hesaplanır; mesaj metni okunmaz. "Kullanıcının mesajı" = kullanıcının hattındaki mesajlar (kimin yazdığı kaydedilmez, ADR-011). İlk yanıt süresi: bekleme dönemini başlatan gelen mesaj → sonraki ilk giden mesaj (telefondan yazılan yanıt da sayılır).
4. **Bekleme eşikleri:** 15 dk uyarı, 60 dk kritik (K38). Tek kaynak `apps/sandbox/src/wait-levels.ts`; arayüz (`apps/web/src/domain/follow.ts`) aynı sabiti okur, testle sabitlenir.
5. **Sohbet sahipliği görünümü:** Zoho sahibi ve geçmişi mevcuttu. Eklenen: gelen kutusunda Zoho sahibine göre süzgeç; kullanıcı kartından "sohbetlerini gör" (hattı) ve "sahibi olduğu sohbetler" (yalnız yönetici ekranı).
6. **Kopukluk işareti (Faz B):** hat durum geçişleri ve panel kapalı kalma aralıkları `data/line-gaps.json` içinde (`json-file.ts`) tutulur; her 30 sn WAHA durumu okunur. Hat hiç bağlanmadıysa aralık açılmaz. Sohbet akışında "bu aralıkta mesaj alınmamış olabilir" ayırıcısı çıkar. Yeni tablo yok; **yalnız bu bilgisayardaki dosyadır** (yedeğe `data/` ile girer). Mevcut tamamlama (`backfill.ts`) aralığı sonradan doldurmuş olabilir; ayırıcı kayıp kanıtı değil uyarıdır.
7. **Zoho sahip gecikmesi (Faz B):** zamanlanmış yoklama + yöneticiye "Şimdi eşitle" (en çok 20 sayfa, 30 sn bekleme; kapatma anahtarı ve deneme hesabı koruması geçerli). Tam tur süresi ve en kötü gecikme (sayfa × aralık) ölçülüp Takip'te gösterilir. Aralık `OWNER_SYNC_SECONDS` (30–600, varsayılan 120): kısaltmak Zoho istek sayısını artırır.
   - **Zoho bildirimi (webhook) yolu: DOĞRULANACAK.** Lead sahibi değişimi için Zoho'nun bildirim/webhook mekanizması, kapsamı ve güvenilirliği resmî belgeden doğrulanmadı; uydurulmadı. Doğrulanana kadar yöntem yoklamadır. Doğrulama `docs/dogrulama/` altına yazılır; sonuç olumluysa yoklama yedek olarak kalır.
   - Zoho API kotası/kredisi bu aralık için **doğrulanacak**.
8. **Kapatma anahtarı (Faz D yerel):** tek yönetici işlemi; açıkken (a) gönderim kapısı kapalıdır ve açılamaz (`killable` sarmalayıcı, K32 kapısını bozmaz), (b) Zoho turu (Lead açma, alan yazma, sahip okuma) çalışmaz. Durum `data/kill-switch.json`: **yeniden başlatma anahtarı kapatmaz**. Anahtar kaldırılınca gönderim yine kapalı başlar. Audit: `kill_switch.on/off`. WhatsApp bağlantısını kesmez; ingest (gelen mesaj kaydı) sürer.
9. **Yedek (Faz D yerel):** `apps/sandbox/scripts/yedek.mjs`: `pg_dump` + `media/` + `data/` + içerik anahtarı, tek dosya, AES-256-GCM (scrypt anahtarı, dosya sonunda doğrulama etiketi). Geri yüklemede önce tüm dosya doğrulanır, kayıt adları beyaz listeyle sınırlanır (yol atlatma yok), çalışan `.env.local`'a dokunulmaz. Sırlar yazdırılmaz. WAHA oturum birimi yedeğe girmez (şifrelenmemiş oturum anahtarını taşır, ADR-011 riski): geri yüklemede QR yeniden okutulur.

## Neden
Birden çok kişinin hattını izleyen yönetici, kimin geç kaldığını ve kimin hangi sohbeti yürüttüğünü tek yerden görmeli (K35); hatalı kullanıcı kilitlenmesi (son yönetici) ve sızdırılmış parola için sıfırlama, sandbox'ın tek güvenlik katmanı olan girişi tamamlar. Şema değişmeden yapılabildiği için 0006 beklemeden çalışır.

## Alternatifler
- Son görülme için yeni tablo/sütun: reddedildi (şema kararı); bellek + audit/oturum zamanı yeterli, yeniden başlatmada son kayıtlı işleme düşer.
- İlk girişte zorunlu parola değişimi: `user_credentials`'a bayrak sütunu ister; ertelendi (yukarıda).
- Kopukluk için DB tablosu: reddedildi; JSON dosya yeterli ve yedeklenir. İleride birden çok kopya/sunucu olursa tablo gerekir.
- Zoho sahip bildirimi: doğrulanmadığı için kullanılmadı. Aralığı çok kısaltmak: kota riski.
- Kapatma anahtarını yalnız bellekte tutmak: yeniden başlatmada sessizce açılırdı; reddedildi.
- Yedek için `tar` + `openssl`: Windows'ta bağımlılık; Node yerleşik `crypto` ile tek betik seçildi.

## Riskler
- Parola sıfırlama yanıtı geçici parolayı taşır: `Cache-Control: no-store`, yalnız yönetici, yalnız yerel; yönetici parolayı kullanıcıya güvenli yoldan iletmelidir. Ekran görüntüsü paylaşılmaz.
- `POST /api/password` mevcut parola denemesi girişle aynı sınıra tabidir (5 hata, 15 dk, anahtar: kullanıcı kimliği; `rate-limit.ts`); `/api/setup` kurulum parolası için tek genel sayaç vardır. Sayaçlar bellektedir, yeniden başlatmada sıfırlanır; tablo dolunca yalnız süresi dolan/kilitsiz/en eski kayıtlar atılır, kilitler toptan silinmez.
- Son görülme ve ilk yanıt süresi **yaklaşıktır**: sunucu saati, geriden tamamlanan mesajlar (backfill) ve telefondan yazılan yanıtlar ortalamayı etkiler. Bu bir performans değerlendirme aracı değildir.
- "Bugün" Europe/Istanbul gün başına göre; DB saat dilimi farklı olsa da doğru çalışır.
- Kopukluk dosyası silinir/bozulursa geçmiş aralıklar kaybolur; bozuk dosya açılışta hata verir (sessiz sıfırlanmaz, `json-file.ts`).
- Kapatma anahtarı ingest'i durdurmaz: WhatsApp'a gönderim yok ama gelen mesajlar kaydedilmeye devam eder. Tam durdurma için Hatlar'dan bağlantı kesilir.
- Yedek parolası kaybolursa geri dönüş yoktur; yedek dosyası içerik anahtarını da taşır (parolayla korunur), dosya ve parola ayrı saklanmalıdır.
- Askıya alınan kullanıcının WhatsApp hattı açık kalır; ayrı kesilmelidir.
- Bu ADR ADR-006'yı (parolasız giriş, zorunlu MFA) karşılamaz; gerçek veri öncesi ADR-006 uygulanır (ADR-013 ile aynı sınır).
- **Kapatma anahtarı tur ortasında (O2):** Zoho yöntemleri anahtara bağlıdır (`killableZoho`) ve Lead açma, alan yazma, sahip okuma her öğeden önce `allowed()` sorar; anahtar tur ortasında açılırsa sonraki öğeler Zoho'ya gitmez. Anahtardan önce HTTP'ye çıkmış tek istek geri alınamaz. Alınmış ama gönderilmemiş alan işleri deneme hakkı tüketmeden bekleyene döner.
- **Yönetici sayısı yarışı (O1):** rol düşürme ve askıya alma, `pg_advisory_xact_lock` ile serileştirilir; `FOR UPDATE` tek başına yetmiyordu (bekleyen işlem sayımı eski anlık görüntüden yapıyordu). Gerçek PostgreSQL testi: `users-admins.integration.test.ts`.
- **Geri yükleme sınırları (O3, D6):**
  - `data/kill-switch.json` ve `data/send-counts.json` geri yüklenmez (anahtar yedek anındaki değere dönmez, gönderim sayacı sıfırlanmaz).
  - **`audit_logs` yedek anına döner:** DB dökümü geri yüklenince yedekten sonra yazılan denetim kayıtları kaybolur ve hash zinciri yedek anında biter. Geri yüklemeden önceki mevcut kayıtların ayrıca saklanması gerekir (sandbox'ta kabul edilen risk; append-only kuralı geri yükleme eylemini kapsamaz).
  - D6: dökümü psql'e vermek psql meta komutlarını (`\!` gibi) yürütebilir. Önlem: doğrulama sırasında `db.sql` içinde COPY verisi dışında satır başı meta komut aranır (pg_dump'ın `\restrict`/`\unrestrict` satırları serbest); doğrulanan arşiv özel geçici dizine kopyalanır ve yükleme yalnız o kopyadan okur (doğrulama ile yükleme arası dosya değişimi, TOCTOU, kapanır). **Kalan sınır:** SQL ifadesi ortasındaki meta komut ayrıştırılmaz; asıl güvence, dosyanın AES-GCM ile yalnız parola sahibince üretilebilmesidir.

## Not (2026-12-11, K45): hat sınırı ve hat kaldırma

- **Hat sınırı gerçeği:** kullanıcı başına en çok bir QR hattı (0005, `channels_one_qr_per_user` tekil indeksi, `owner_user_id` dolu satırlar); `createLine` yalnız etkin kullanıcıya hat açar. Başka sayısal tavan yoktur: en çok hat = etkin kullanıcı sayısı + ortak ana hat (`CHANNEL_ID`, kullanıcısız). Arayüz sınırdayken Yeni hat aç kartını gizlemez, `disabled` + neden gösterir.
- **Askıya alma hattı kapatmaz** (yukarıdaki risk sürer); Kullanıcılar yardım kartı ve onay metni bunu açıkça söyler: "WhatsApp hattı açık kalır; Hatlar'dan kesin ya da kaldırın".
- **Hat kaldırma = arşiv** (`POST /api/lines/archive`, ADMIN, audit `line.archive` yalnız hat kimliğiyle): WhatsApp oturumu kapatılmaya çalışılır (çıkış), `channels.status='archived'`, `owner_user_id=NULL` (kullanıcıya yeni hat açılabilir), `display_name` sahibin adıyla dondurulur. Satır silinmez, mesaj ve sohbet geçmişi korunur (AGENTS kural 2). Ana hat kaldırılamaz (409). Oturum kapatılamazsa hat yine arşivlenir ve yanıt `sessionClosed:false` döner. **Migration yok** (`channels.status` serbest metin). Ayrıntı: K45.
