# QR izleme sandbox'ı (K30, ADR-011)

**Yalnızca boş test hattı.** Hasta veya şahsi yazışma olan numara bağlanmaz. Yanıt gönderimi kapalı başlar; yönetici sohbette **Müdahale et** deyince açılır, sohbetten çıkınca kapanır; yalnızca size yazmış sohbete tek tek gönderilir.
Numara ve ad şifresiz saklanır: panel ekran görüntüsü veya DB dökümü paylaşmayın, test bitince `down -v`.

## Çalıştırma (depo kökünden, Docker Desktop açık)

    pnpm install
    node apps/sandbox/scripts/setup.mjs
    pnpm --filter @izgi/sandbox build
    pnpm --filter @izgi/sandbox start

İlk açılışta panel yönetici oluşturmanızı ister; kurulum parolası `apps/sandbox/.env.local` içindeki `SANDBOX_PANEL_PASSWORD`. Sonra e-posta ve parolanızla girilir (ADR-013). Güncellemeden sonra `setup.mjs`'i yeniden çalıştırın.

Panel: http://127.0.0.1:3100 → "Hat bağla" → test telefonunda WhatsApp → Bağlı cihazlar → QR'ı okut.
QR süresi dolarsa durum "başarısız" olur; "Hat bağla"ya yeniden basın.

`pnpm` yoksa: `npx pnpm@12.25.1 ...`

## Dosya ve ses gönderme
Metinle aynı kapı ve sınırlar; en çok 16 MB, her dosyada onay sorulur. Fotoğraf JPEG ise fotoğraf, diğer resimler belge olarak gider.

## Hatlar
Yönetici **Hatlar** bölümünden kullanıcıya hat açar ve QR okutur. Yönetici tüm hatları, danışman yalnız kendisininkini görür. Gönderim sınırı hat başınadır. Yöneticinin bir danışman sohbetini açması okunmamış sayacını sıfırlamaz.

Her etkin kullanıcıya en çok bir hat açılır (0005 tekil indeksi); başka sayısal sınır yoktur. **Kaldır** hattı arşivler (K45): WhatsApp oturumu kapatılmaya çalışılır, hat listeden ve gönderimden çıkar, kullanıcıya yeni hat açılabilir; mesaj ve sohbet geçmişi silinmez, yalnız yöneticiye görünür. Oturum kapatılamazsa telefonda **Bağlı cihazlar**'dan elle kaldırın. Ana hat (kurulum hattı) kaldırılamaz. Panelde **Ayarlar › Kullanım kılavuzu** (`#/settings/kilavuz`) tüm kuralları toplar.

## Sohbet sahibi
Zoho Lead sahibi sohbet sahibi olarak görünür, 2 dakikada bir okunur; geçmiş `chat_owners` tablosunda kalır. Yetki vermez.
Sağ sütundaki geçmiş, her sahiplik dönemindeki mesajları gösterir; mesajı kimin yazdığını değil, o sırada sahibin kim olduğunu bildirir.
Lead açma günlüğü `apps/sandbox/data/` içindedir; her şeyi silerken bu klasörü de silin.

Sahip eşitleme aralığı `OWNER_SYNC_SECONDS` (30–600, varsayılan 120) ile ayarlanır; her tur 50 sohbet okur (Lead başına bir Zoho isteği), bu yüzden kısaltmak Zoho kotasını hızlı tüketir (kota **doğrulanacak**). Takip ekranındaki **Şimdi eşitle** düğmesi tüm sayfaları elle yürütür (en çok 20 sayfa, 30 sn'de bir). Zoho'dan sahip değişikliği bildirimi (webhook) kullanılmaz: yolu doğrulanmadı (ADR-016). Takip ekranı son tam turun süresini ve en kötü gecikmeyi gösterir.

## Kullanıcılar ve takip (K38, ADR-016)
Yalnız yönetici: kullanıcı ekler, adını/rolünü düzenler, askıya alır ve yeniden etkinleştirir, parolasını sıfırlar. Kendini askıya alamaz, kendi rolünü değiştiremez ve son yöneticiyi düşüremez. Parola sıfırlanınca geçici parola (veya yöneticinin verdiği) kullanıcıya **elle iletilir**, yalnız o an ekranda görünür; eski parola geçmez ve tüm oturumlar kapanır. Kullanıcı kendi parolasını "Parolamı değiştir" ile değiştirir. İlk girişte değiştirme zorunluluğu yoktur (bunun için şema değişikliği gerekir).
Takip: kullanıcı başına son giriş/görülme, hat durumu, açık ve bekleyen sohbet, en uzun bekleme, bugünkü (Türkiye saati) gönderilen/alınan sayısı ve son 7 günün ortalama ilk yanıt süresi. Yalnız mevcut tablolardan, mesaj metni okunmadan hesaplanır; "kullanıcının mesajı" o kişinin hattındaki mesajdır (kimin yazdığı kaydedilmez). Eşikler 15 dk uyarı, 60 dk kritik.
Kopukluk: hat bağlantısı kopunca veya panel kapalı kalınca aralık `data/line-gaps.json` içinde tutulur; sohbette "bu aralıkta mesaj alınmamış olabilir" ayırıcısı çıkar (kayıp kanıtı değildir, tamamlama sonradan doldurmuş olabilir).

## Kapatma anahtarı
Takip ekranındaki **Gönderimi ve Zoho yazımını durdur** düğmesi: gönderim kapısını kapatır ve açılamaz kılar, Zoho'ya Lead açma, alan yazma, ilk aktarım (Not/ek, K40) ve sahip okuma durur. Durum `data/kill-switch.json` içinde kalır; panel yeniden başlasa da kapalı kalmaz. Anahtar kaldırılınca gönderim yine **kapalı** başlar (Müdahale et ile açılır). Her açma/kapama audit log'a yazılır. WhatsApp bağlantısını kesmez (bunun için Hatlar).

## Yedek ve geri yükleme
    node apps/sandbox/scripts/yedek.mjs yedekle [hedef.izgibak]     # varsayılan: apps/sandbox/yedek/
    node apps/sandbox/scripts/yedek.mjs geri-yukle <dosya.izgibak> --evet

Yedek: veritabanı dökümü (`pg_dump`, kaplar çalışırken), `media/` ve `data/` klasörleri ve içerik anahtarı (`SANDBOX_CONTENT_KEY`; bu olmadan mesajlar çözülemez, `--anahtarsiz` ile atlanır). Tek dosya, parolayla AES-256-GCM şifreli (scrypt). Parola en az 12 karakter, gizli sorulur veya `IZGI_YEDEK_PAROLA` ile verilir; ekrana yazılmaz. **Parola kaybolursa dosya açılamaz.** Dosyayı ve parolayı ayrı yerde saklayın; yedek depoya girmez (`.gitignore`).
Geri yükleme: önce paneli durdurun; yeni ortamda önce `setup.mjs` çalıştırın (rol ve tablolar). Betik önce tüm dosyayı doğrular, sonra DB'nin ve `media/`, `data/` dosyalarının **üzerine yazar**. İçerik anahtarı çalışan `.env.local`'a dokunmadan `apps/sandbox/.env.anahtar-yedek` dosyasına yazılır; `SANDBOX_CONTENT_KEY` satırını `.env.local`'a elle taşıyın. Yedek **WAHA oturum anahtarını (WhatsApp hat oturumu) içermez**; geri yüklemeden sonra hatlar için QR yeniden okutulur.

## Yerel çalışma ve güvenlik notları
- Yalnız `127.0.0.1`; HTTPS ve sunucu kapsam dışıdır (K38). Başka cihazdan erişim için ayrı karar gerekir.
- Gerçek hasta verisi yok (K34); numara ve WhatsApp adı DB'de düz metindir. Yedek dosyası ve DB dökümü paylaşılmaz.
- `.env.local` ve `.env.anahtar-yedek` her şeye erişim verir; kullanıcı dışı kimseyle paylaşmayın, yedeğe parolasız koymayın.
- Yedek dosyası tam veri kopyasıdır: şifreli olsa da yalnız bu bilgisayarın dışına gerekiyorsa taşıyın ve işi bitince silin.
- Askıya alınan kullanıcının hattı (WhatsApp oturumu) açık kalır; hattı ayrıca Hatlar'dan kesin.
- Parola denemesi 5 hatada 15 dakika kilitlenir; yönetici parola sıfırlayınca kilit de açılır.

## Kaçan mesajlar
Panel açılışta ve 2 dakikada bir WAHA deposundan eksik mesajları tamamlar: en fazla 7 gün geriye ve panelin ilk kaydından eskiye gitmez. "Kayıp yok" garantisi değildir; tamamlanamazsa panelde uyarı görünür.

## Zoho (yalnız deneme hesabı, K31)
Kök `.env` içindeki `ZOHO_ACCOUNTS_BASE`, `ZOHO_API_BASE`, `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` kullanılır; `.env.local` aynı adı taşırsa o geçerlidir. Anahtar yoksa Zoho kapalıdır. `www.zohoapis` adresinde ayrıca `ZOHO_TRIAL_LEAD_ID` gerekir: deneme hesabındaki bir Lead'in kimliği (CRM'de kaydı açınca adres çubuğunun sonundaki sayı). O kayıt okunamazsa Zoho'ya hiçbir şey yazılmaz. Panel (Ayarlar › Zoho bağlantısı ve üst bant) nedeni ayrı gösterir: henüz denenmedi, kimlik tanımlı değil, belirteç geçersiz (401), izin eksik (403), Lead bu hesapta yok (404), ağ hatası. Yalnız Lead'in okunması yeterlidir; Owner alanı eksikse kapı açılır. "Şimdi yeniden dene" düğmesi (yönetici, 30 sn'de bir) 5 dakikalık beklemeyi atlar. Kimlik değeri panele veya günlüğe yazılmaz.

**Panelden bağlanma (ADR-014):** Yönetici Hatlar sayfasındaki Zoho kartından "Zoho'ya bağlan" der; belirteç şifreli olarak DB'ye yazılır ve `.env` belirtecinden önceliklidir. Gerekenler: kökte `ZOHO_CLIENT_ID/SECRET`, `ZOHO_ACCOUNTS_BASE`, `ZOHO_API_BASE`; Zoho API Console'da "Authorized Redirect URI" olarak `http://127.0.0.1:3100/api/zoho/callback` (veya `ZOHO_REDIRECT_URI`). **Migration `0006` ve `0007` insan onayıyla uygulanır**; onaydan sonra `setup.mjs` bir kez uygular (zaten uygulanmışsa dokunmaz). Uygulanmadan bağlanma çalışmaz, mevcut `.env` belirteci eskisi gibi çalışır. Kapsam adları ve uç noktalar doğrulanacak.

Yedek yol (`.env`) — yeni anahtar: Zoho API Console → Self Client → Generate Code, kapsam
`ZohoCRM.modules.leads.READ,ZohoCRM.modules.leads.CREATE,ZohoCRM.modules.leads.UPDATE,ZohoSearch.securesearch.READ,ZohoCRM.settings.fields.READ,ZohoCRM.modules.notes.CREATE,ZohoCRM.modules.attachments.CREATE`
(son ikisi ilk aktarım için, K40; ek kapsamının işlem adı doğrulanacak),
ardından `node apps/sandbox/scripts/zoho-token.mjs` (kodu terminale yapıştırın).

### Yeni Lead alanları ve ilk aktarım (K40, ADR-018)
Mesajlar Zoho'ya **aktarılmaz** (K5/K13). Tek istisna: panel Zoho'da olmayan biri için **yeni Lead açtığında**, o anda kayıtlı ilk gelen mesajlar (en çok `ZOHO_FIRST_MESSAGES`, varsayılan 10) Lead'in Notlarına ve ilk görsel/belgeler (en çok `ZOHO_FIRST_MEDIA`, varsayılan 5; `ZOHO_ATTACHMENT_MAX_MB`, varsayılan 10) eklerine **bir kez** yazılır. Var olan Lead'e, giden mesajlara ve sonradan gelen mesajlara hiçbir şey yazılmaz. Durum `data/first-transfer.json` içindedir (numara/metin yok); yönetici bandında "İlk aktarım: x bekliyor, y hatalı" görünür. Kapatma anahtarı ve deneme hesabı koruması geçerlidir.

Yeni Lead açılırken yazılan alanlar (yalnız oluştururken): `Company` = `ZOHO_LEAD_COMPANY` (varsayılan "Fatih Clinic"), `Lead_Status` = `ZOHO_LEAD_STATUS_NEW` ("Yeni Başvuru"), `Lead_Source` = `ZOHO_LEAD_SOURCE` ("Whatsapp"), dil alanı `ZOHO_FIELD_LANGUAGE` ("Languages"), tedavi alanı `ZOHO_FIELD_TREATMENT` (varsayılan boş = yazılmaz). Değişkeni boş vermek o alanı kapatır. Dil ve tedavi hastanın ilk mesajlarından **bu bilgisayarda, ağsız** kurallarla çıkarılır; emin olunamazsa alan boş kalır. Metin hiçbir dış servise gitmez. Zoho bir alanı reddederse alan atlanır, Lead yine açılır ve bantta "Zoho alanı atlandı" görünür.

Önce alan adlarını ve seçim listesi değerlerini doğrulayın (yalnız okur, belirteci yazdırmaz):
`node apps/sandbox/scripts/zoho-alanlar.mjs`. Çıktıdaki `EKSİK` değerleri Zoho'da seçeneğe ekleyin veya env'i düzeltin; tedavi alanının gerçek API adını (`İlgilenilen_Tedavi`/`Ilgilenilen_Tedavi`?) `ZOHO_FIELD_TREATMENT`'a yazın.

## Kapatma
- Bağlantıyı kes: paneldeki düğme; ayrıca telefonda Bağlı cihazlar listesinden kaldırın.
- Durdur: `docker compose --env-file apps/sandbox/.env.local -f apps/sandbox/docker-compose.yml stop`
- Her şeyi sil (mesajlar ve oturum anahtarı): aynı komutta `stop` yerine `down -v`; sonra `apps/sandbox/media/` klasörünü ve `apps/sandbox/.env.local` dosyasını silin.

## Test
`pnpm test`. Veritabanı testleri yalnızca `IZGI_SANDBOX_TEST_DATABASE_URL` (yerel `izgi_sandbox_test`, 0001–0004 uygulanmış) verilirse koşar.

## Parola kurtarma (yerel)
Unutulan parola için: `node apps/sandbox/scripts/parola-sifirla.mjs --liste` hesapları listeler, `node apps/sandbox/scripts/parola-sifirla.mjs <e-posta>` geçici parola üretir (yalnız o çıktıda görünür, oturumlar kapanır). Yalnız bu bilgisayarda, Docker kabı üzerinden çalışır; uygulama audit'ine yazmaz. Giriş kilidi bellektedir: sunucuyu yeniden başlatın.
