# Hatlar, Kullanıcılar berraklığı ve kullanım kılavuzu: notlar (K45)

Dal: `feat/hatlar-kullanicilar-kilavuz` (taban `origin/main` a3767c4, PR #71 logo ve PR #72 Zoho kapısı sonrası). Karar: K45; notlar ADR-016, ADR-017, ADR-019; sözleşme §3.1, §4 eki, §5.2 eki, §9-11.

**Kritik alan:** yeni uç (`/api/lines/archive`), audit ve hat yaşam döngüsü. Birleştirmeden önce insan gözden geçirmesi şart.

## Doğrulanan gerçekler (koddan)

| Konu | Gerçek | Kaynak |
| --- | --- | --- |
| Hat sınırı | Etkin kullanıcı başına en çok bir QR hattı; başka sayısal tavan yok. En çok hat = etkin kullanıcı + ortak ana hat | `0005` `channels_one_qr_per_user`, `store.createLine` (`u.status='active'`) |
| Gönderim sınırı | Hat başına saatte 30, günde 100 (kayan 24 sa.) | `sender.ts` `LIMITS` |
| Giriş kilidi | 5 hatalı deneme, 15 dk | `auth.ts` `MAX_FAILURES`, `LOCK_MS` (dışa açıldı, testle bağlı) |
| Lead açma | Saatte en çok 8 | `lead-sync.ts` (test kaynak metinle karşılaştırır) |
| Gönderim hataları | `SEND_RESULTS` | `sender.ts` |
| Kısayollar | `shortcutGroups(isMac(), role)` | `ShortcutHelp` ile aynı kaynak |

## Hat kaldırma kararı

**Silme değil arşiv; migration yok.** `POST /api/lines/archive` (ADMIN, aynı köken, audit `line.archive`, yalnız hat kimliği):

1. Hat bulunamazsa 404, ana hat (`CHANNEL_ID`) ise 409 `main_line`. Ana hat kaldırılamaz çünkü `main.ts` hat yoksa açılışta durur.
2. WAHA oturumu `NONE` değilse çıkış (logout) denenir; başarısızsa günlüğe yalnız hata kodu yazılır, hat yine arşivlenir, yanıt `sessionClosed:false` olur ve arayüz "telefondan Bağlı cihazlar'dan kaldırın" der.
3. `channels.status='archived'`, `owner_user_id=NULL` (kullanıcıya yeni hat açılabilir, 0005 indeksi serbest kalır), `display_name` sahibin adıyla dondurulur.
4. `lines()` ve `replyTarget` arşivi dışlar: ingest o oturumu yok sayar, yanıt `no_target` döner.
5. Sohbet ve mesajlar dokunulmaz (AGENTS kural 2, append-only); hattı olmayan sohbet olarak yalnız yöneticiye görünür (ADR-021).
6. `GET /api/lines/archived` yalnız sohbeti olan arşiv hatlarını döndürür (sohbetsiz hat listede görünmez).

Gerçek DELETE uygulama rolüne DELETE yetkisi (migration) ister; ertelendi (açık soru).

## Zoho deneme kapısı

Ayrı ve küçük PR #72 (`fix/zoho-deneme-kapisi-neden`) olarak çıktı ve main'e birleşti (bu dal onun üzerine yeniden tabanlandı): neden kodları, Owner eksikliğinin doğrulamayı düşürmemesi, "Şimdi yeniden dene" ucu. Bu daldaki kılavuz SSS maddesi "Zoho deneme hesabı kapısı" o PR'daki davranışı anlatır (düğme ve neden metinleri orada).

## Görsel doğrulama

Yerel headless Chrome, port 4317'de depo dışı sahte `/api` sunucusu (yalnız uydurma ad ve `example.invalid` e-posta); 127.0.0.1:3100'e dokunulmadı. Genişlikler 390 / 760 / 1024 / 1440 px; Hatlar (sınırda, form `disabled` + neden), Kullanıcılar, Kılavuz. Görüntüler depoya eklenmedi.

## Açık noktalar

- Gerçek silme (DELETE yetkisi + migration + karar).
- WAHA çoklu oturum lisansı (Core/Plus): imaj `devlikeapro/waha:noweb-2026.11.1`; çok hat için **doğrulanacak**.
- `store.integration.test.ts` arşiv testi DB'siz atlanır; `IZGI_SANDBOX_TEST_DATABASE_URL` ile yerelde çalıştırılmalı.
- `ConfirmDialog` sözleşme sapması (ADR-017 notu); ekran okuyucuyla elle doğrulanmadı.
- Gelen kutusunda arşiv hattının sohbetleri hat etiketi olarak dondurulmuş adı gösterir; ayrı "Kaldırılmış hat" rozeti yok.
