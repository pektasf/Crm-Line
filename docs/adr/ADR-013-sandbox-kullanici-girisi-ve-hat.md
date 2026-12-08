# ADR-013: Sandbox'ta kullanıcı girişi ve kullanıcı başına hat

Durum: KABUL (ürün sahibi, 2026-12-08; MVP'de MFA yok). Dayanak: K34. Kapsam: yalnız `apps/sandbox`, ürün sahibinin kendi hatları, gerçek hasta verisi yok.

## Karar
- Giriş: e-posta + parola. Parola `scrypt` ile özetlenir (ek bağımlılık yok).
- Oturum: rastgele belirteç, `HttpOnly` + `SameSite=Strict` çerez; DB'de yalnız özeti. 12 saat; çıkışta ve hesap askıya alınınca geçersiz.
- Hatalı girişte bekletme ve deneme sınırı.
- Roller (mevcut `roles`): yönetici = `super_admin`, danışman = `agent`. Kullanıcıyı yalnız yönetici ekler; ilk yönetici kurulum komutuyla.
- Hat: danışman başına en çok bir `qr_session` hattı; `channels.session_name` WAHA oturum adıdır. Numara bağlanana kadar boştur.
- Zoho sahibiyle eşleme e-postayla: aynı e-postalı kullanıcıya `zoho_user_id` yazılır (ikinci kullanıcı açılmaz).
- Şema: `0005_sandbox_auth_lines.sql`.

## Neden
Kullanıcı başına hat ve "kim konuştu" bilgisi kimlik ister. Zoho'da tek kullanıcı olduğu için Zoho ile giriş denenemez.

## ADR-006 ile fark (bilerek, geçici)
ADR-006/K21 asıl üründe parolasız giriş ve zorunlu MFA ister. Bu ADR onu değiştirmez; gerçek veri veya dış kullanıcıdan önce ADR-006 uygulanır.

## Alternatifler
Zoho OAuth ile giriş (ikinci Zoho kullanıcısı yok); e-posta bağlantısı (e-posta altyapısı yok); WebAuthn (3-4 telefonluk deneme için ağır, `localhost` dışında HTTPS ister).

## Risk
Parola tek faktördür. Panel bugün yalnız `127.0.0.1`'de çalışır; 3-4 kişi farklı cihazdan kullanacaksa HTTPS ve erişim yolu için ayrı karar gerekir. Hat başına numara kısıtlama riski sürer (K16).
