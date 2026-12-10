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

## Sohbet sahibi
Zoho Lead sahibi sohbet sahibi olarak görünür, 2 dakikada bir okunur; geçmiş `chat_owners` tablosunda kalır. Yetki vermez.
Sağ sütundaki geçmiş, her sahiplik dönemindeki mesajları gösterir; mesajı kimin yazdığını değil, o sırada sahibin kim olduğunu bildirir.
Lead açma günlüğü `apps/sandbox/data/` içindedir; her şeyi silerken bu klasörü de silin.

## Kaçan mesajlar
Panel açılışta ve 2 dakikada bir WAHA deposundan eksik mesajları tamamlar: en fazla 7 gün geriye ve panelin ilk kaydından eskiye gitmez. "Kayıp yok" garantisi değildir; tamamlanamazsa panelde uyarı görünür.

## Zoho (yalnız deneme hesabı, K31)
Kök `.env` içindeki `ZOHO_ACCOUNTS_BASE`, `ZOHO_API_BASE`, `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` kullanılır; `.env.local` aynı adı taşırsa o geçerlidir. Anahtar yoksa Zoho kapalıdır. `www.zohoapis` adresinde ayrıca `ZOHO_TRIAL_LEAD_ID` gerekir: deneme hesabındaki bir Lead'in kimliği (CRM'de kaydı açınca adres çubuğunun sonundaki sayı). O kayıt okunamazsa Zoho'ya hiçbir şey yazılmaz.

**Panelden bağlanma (ADR-014):** Yönetici Hatlar sayfasındaki Zoho kartından "Zoho'ya bağlan" der; belirteç şifreli olarak DB'ye yazılır ve `.env` belirtecinden önceliklidir. Gerekenler: kökte `ZOHO_CLIENT_ID/SECRET`, `ZOHO_ACCOUNTS_BASE`, `ZOHO_API_BASE`; Zoho API Console'da "Authorized Redirect URI" olarak `http://127.0.0.1:3100/api/zoho/callback` (veya `ZOHO_REDIRECT_URI`). **Migration `0006` insan onayıyla uygulanır**; `setup.mjs` onu otomatik uygulamaz. Uygulanmadan bağlanma çalışmaz, mevcut `.env` belirteci eskisi gibi çalışır. Kapsam adları ve uç noktalar doğrulanacak.

Yedek yol (`.env`) — yeni anahtar: Zoho API Console → Self Client → Generate Code, kapsam
`ZohoCRM.modules.leads.READ,ZohoCRM.modules.leads.CREATE,ZohoCRM.modules.leads.UPDATE,ZohoSearch.securesearch.READ,ZohoCRM.settings.fields.READ`,
ardından `node apps/sandbox/scripts/zoho-token.mjs` (kodu terminale yapıştırın).

## Kapatma
- Bağlantıyı kes: paneldeki düğme; ayrıca telefonda Bağlı cihazlar listesinden kaldırın.
- Durdur: `docker compose --env-file apps/sandbox/.env.local -f apps/sandbox/docker-compose.yml stop`
- Her şeyi sil (mesajlar ve oturum anahtarı): aynı komutta `stop` yerine `down -v`; sonra `apps/sandbox/media/` klasörünü ve `apps/sandbox/.env.local` dosyasını silin.

## Test
`pnpm test`. Veritabanı testleri yalnızca `IZGI_SANDBOX_TEST_DATABASE_URL` (yerel `izgi_sandbox_test`, 0001–0004 uygulanmış) verilirse koşar.
