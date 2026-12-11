# ADR-014: Uygulama içinden "Zoho'ya bağlan" (OAuth)

Durum: KABUL (ürün sahibi, K38, 2026-12-10). Kapsam: yalnız `apps/sandbox` (+ `apps/web`), deneme Zoho hesabı, yerel. Şema: `0006_sandbox_notlar_etiket_zoho.sql` (`zoho_connection`, `zoho_oauth_states`), insan onayıyla uygulanır.

**Doğrulanacak:** Bu ADR'deki Zoho uç noktası, parametre ve kapsam bilgileri resmî belgeyle `docs/dogrulama/` altında henüz doğrulanmadı; kodda varsayım olarak işaretlidir.

## Karar
- Yönetici (`super_admin`) panelde **Zoho'ya bağlan** der. Elle Self Client kodu ve `.env` düzenlemesi gerekmez (`zoho-token.mjs` yedek yol olarak kalır).
- Akış (yetkilendirme kodu):
  1. `POST /api/zoho/connect`: 32 bayt rastgele `state` üretilir, DB'de yalnız SHA-256 özeti ve kullanıcı kimliği saklanır (10 dk ömür, tek kullanım). Yanıt Zoho adresidir: `<ZOHO_ACCOUNTS_BASE>/oauth/v2/auth?response_type=code&access_type=offline&prompt=consent&client_id&redirect_uri&scope&state`. Aynı `state`, `HttpOnly; SameSite=Lax; Path=/api/zoho/callback` çerezle tarayıcıya bağlanır.
  2. `GET /api/zoho/callback`: oturum çerezi aranmaz (`SameSite=Strict` oturum çerezi Zoho'dan dönüşte gitmez). Kimlik, `state` özetinden gelir. Sıra: biçim, çerez=state (sabit zamanlı karşılaştırma), `state` tek seferde tüketilir (`UPDATE ... WHERE used_at IS NULL AND expires_at > now()`), kullanıcı hâlâ etkin yönetici mi, `error`/`code` denetimi, `code` → belirteç değişimi (`POST <accounts>/oauth/v2/token`, `grant_type=authorization_code`). Yenileme belirteci `crypto.ts` ile AES-256-GCM şifrelenip `zoho_connection`'a yazılır. Sonuç: sabit hedefe 302 (`/?zoho=ok#/lines` veya `/?zoho=hata&neden=<sabit kod>#/lines`).
  3. `POST /api/zoho/disconnect`: kayıt silinir; önce Zoho'da belirteç iptali denenir (`POST <accounts>/oauth/v2/token/revoke?token=...`), hata yutulur ama loglanır.
  4. `GET /api/zoho/status`: bağlı mı, kaynak (`db`/`env`), veri merkezi, bağlanma zamanı/kişisi, son hata. **Belirteç hiçbir yanıtta yoktur.**
- Üç uç da yalnız yöneticiye açıktır (danışman 403); callback hariç hepsi oturum + Origin denetimindedir.
- Belirteç kaynağı: önce DB'deki bağlantı, yoksa `.env` `ZOHO_REFRESH_TOKEN` (geriye uyum). Kaynak değişince bellekteki erişim belirteci atılır.
- **Deneme hesabı koruması (K31, A5) korunur:** hesap adresi hâlâ env'den gelir ve host allowlist aynıdır; `www.zohoapis` adresinde `ZOHO_TRIAL_LEAD_ID` okunmadan Zoho'ya yazılmaz. Bağlantı değişince (bağlanma/kesme) doğrulama **sıfırlanır** ve yeni belirteçle yeniden yapılır; böylece başka bir (canlı) hesaba bağlanan yönetici önceki doğrulamayı devralamaz.
  - **Not (2026-12-11, kapı nedeni):** Doğrulama koşulu yalnız "deneme Lead'i gerçekten okundu"dur (200 ve `data[0].id` istenen kimlik; ayrı `leadProbe` okuması). Lead'in Owner alanı eksikse doğrulama düşmez (`owner_incomplete`, yalnız bilgi); önceki sürüm bunu "okunamadı" sayıyordu (yanlış negatif). Okunamama nedeni güvenli bir koda indirgenir ve panelde ayrı, eyleme dönük metinle gösterilir: `not_connected`, `token` (401/INVALID_TOKEN/oauth_*), `scope` (OAUTH_SCOPE_MISMATCH/403), `not_found` (204, kimlik eşleşmez, 404/INVALID_DATA), `network` (ağ, zaman aşımı, 429/5xx), `other`; ayrıca `untried` ve `missing_id`. Not metinleri `apps/sandbox/src/trial-notes.ts` içinde sabittir ve arayüz eşitlikle tanır; kimlik değeri, belirteç, yanıt gövdesi veya telefon nota/günlüğe yazılmaz (günlüğe yalnız `deneme_hesabi` + neden kodu). Yönetici "Şimdi yeniden dene" (`POST /api/zoho/trial-check`, ADMIN, sunucu genelinde 30 sn'de bir, bağlı değilse veya kapatma anahtarı açıksa 409, audit `zoho.trial_check`) beklemeyi atlayıp nedeni yeniden değerlendirir. Migration yok.
- Ayarlar: `ZOHO_CLIENT_ID/SECRET` env'de kalır. `ZOHO_REDIRECT_URI` (varsayılan `http://127.0.0.1:3100/api/zoho/callback`): yol sabit, düz http yalnız döngü adresinde. Zoho API Console'daki "Authorized Redirect URI" ile aynı olmalıdır. Veri merkezi: `ZOHO_ACCOUNTS_BASE`/`ZOHO_API_BASE`.
- Kapsamlar (doğrulanacak): `ZohoCRM.modules.ALL`, `ZohoCRM.users.READ`, `ZohoCRM.settings.fields.READ`. Mevcut README kapsamı (`modules.leads.*`, `ZohoSearch.securesearch.READ`) bundan dardır; `modules.ALL` Lead dışını da kapsar, en az yetki ilkesine aykırıdır ve ürün sahibi isteğiyle seçilmiştir. Arama (`/Leads/search`) için `ZohoSearch.securesearch.READ` gerekiyorsa eklenmelidir (doğrulanacak).
- Denetim kaydı: `zoho.connect_start`, `zoho.connect`, `zoho.connect_failed`, `zoho.disconnect` (`audit_logs`, zincirli).

## Neden
Elle kod üretip terminale yapıştırmak yönetici olmayan kişiler için engeldir; TimelinesAI gibi tek tıkla bağlanma beklenir. Belirteci DB'de şifreli tutmak, `.env` düzenlemesini ve yeniden başlatmayı gerektirmez.

## Alternatifler
- Self Client + `zoho-token.mjs` (mevcut): elle, yalnız geliştirici; yedek olarak kalır.
- Belirteci yalnız `.env`'de tutmak: bağlama/kesme için sunucu erişimi ve yeniden başlatma ister.
- Oturum çerezini `SameSite=Lax` yapıp callback'i oturumla korumak: tüm paneli CSRF'e açar; bunun yerine yalnız callback için ayrı, kısa ömürlü, dar yollu `Lax` çerez + `state` kullanıldı.
- Zoho'nun `accounts-server`/`location` dönüş parametreleriyle veri merkezini dinamik seçmek: yeni host kabulü anlamına gelir; allowlist ve env ile sabit tutuldu (doğrulanacak, ileride).

## Risk
- Zoho uç noktaları/kapsamları doğrulanmadı; yanlışsa `degisim_basarisiz` döner, canlı Zoho'ya istek atılmadı (testler sahte fetch).
- `ZohoCRM.modules.ALL` geniş yetkidir; belirteç sızarsa Lead dışı modüller de açılır. Şifreleme anahtarı (`SANDBOX_CONTENT_KEY`) ve DB aynı makinededir; asıl üründe KMS/ayrı anahtar gerekir (ADR-007).
- Anahtar değişirse kayıt çözülemez; env belirtecine düşülür ve log yazılır, yeniden bağlanmak gerekir.
- `.env` ve DB belirteci birlikte varsa DB önceliklidir; panelden kesince env belirteci yeniden devreye girer (arayüz bunu "kaynak: env" diye gösterir).
- Hesap/veri merkezi env'dedir; değişirse mevcut bağlantı başka veri merkezine ait kalır, yeniden bağlanmak gerekir.
- Yönlendirme adresi Zoho kaydıyla ve tarayıcının eriştiği adresle (host `127.0.0.1:3100`/`localhost:3100`) tutarlı olmalıdır; aksi hâlde Zoho `invalid_redirect_uri` verir.
- Çerez `SameSite=Lax` yalnız üst düzey GET ile gider; tarayıcı farklıysa (bağlanmayı başka tarayıcıda tamamlama) `state_gecersiz` döner. Bu bilinçli bir CSRF savunmasıdır.
- 0006 uygulanmadan `connect` 500 verir; `status` bağlı değil döner.
