# Tasarım düzeltmesi: kaymasız mesaj ve form tutarlılığı, notlar

Dal: `fix/tasarim-kayma-ve-form` (taban `origin/main` 6a760fd). Karar: ADR-017 "Düzeltme: kaymasız mesaj ve form tutarlılığı"; sözleşme §3.12 ve §3.14 güncellendi.

**Kapsam yalnız görünüm.** Uç, migration, `services/api.ts`, sunucu metni ve iş kuralı değişmedi. `domain/shell.ts`'e bir saf fonksiyon eklendi (`anchoredScrollTop`), testli. CSP korunur: satır içi `style=` yok, `data:` yok, dış font yok; geçiş yok (yeni hareket eklenmedi).

## Görsel doğrulama

**Elle bakılmadı, tarayıcıda ölçülmedi.** Bu ortamda tarayıcı yok. Aşağıdaki "ölçüm" sütunu CSS değerlerinden hesaptır (kayma = mesaj gelince altındaki içeriğin dikey yer değiştirmesi). Ürün sahibi 390 / 760 / 1024 / 1440 px'te Ayarlar › Etiketler'de etiket ekleyip, Hatlar'da işlem hatası üretip ve ağı kesip bakmalı.

## Bulgular

| # | Dosya | Sınıf / öğe | Önce | Sonra | Ölçüm (hesap) |
| --- | --- | --- | --- | --- | --- |
| 1 | `settings/TagSettings.tsx`, `settings/CannedSettings.tsx` | `settings__note` (`role="status"`) | Sınıf `note ? "settings__note" : "sr-only"`; not gelince formun altına satır eklenip kart uzuyordu | `FormStatus` form içinde, satır hep ayrılı | kayma ~34px (18 satır + 16 alt dolgu) → 0 |
| 2 | aynı | `inlinealert settings__alert` (`role="alert"`, koşullu) | Hata listeyle form arasına giriyor, form aşağı iniyordu | Aynı `FormStatus` satırının `alert` bölgesinde; hata varken not gizli | ~44px → 0 (tek satırlık hata) |
| 3 | `follow/OpsPanel.tsx` | `ops__note` ↔ `sr-only` | Koşullu sınıf | `FormStatus` + `.ops__note` (dolgu yeniden ayarlandı) | ~34px → 0 |
| 4 | `users/ChangePassword.tsx` | `formactions__start muted` ↔ `sr-only` | Koşullu sınıf; düğme satırı yükseklik değiştiriyordu | `FormStatus className="formactions__start"` | satır 36px'te sabit |
| 5 | `users/UsersPage.tsx` | `secret` kartı, `inlinealert` (problem), sonuç notu | Tablonun üstünde koşullu; belirince tıklanan satır aşağı kayıyordu | `PageNotices` (sayfa sonu, yapışık); not artık görünür ve kapatılabilir | tablo kayması ~48–150px → 0 |
| 6 | `lines/LinesPage.tsx` | `inlinealert` (işlem hatası, sınır verisi alınamadı) | Araç çubuğunun altında koşullu | `PageNotices` | tablo/kart kayması ~44px (her uyarı) → 0 |
| 7 | `zoho/ZohoCard.tsx` | `inlinealert--ok` / `inlinealert` (bağlanma sonucu, işlem hatası) | Kart gövdesinin başında koşullu, durum listesini itiyordu | Gövde sonunda `FormStatus` | ~44px → 0 |
| 8 | `auth/Login.tsx` | `.alert` sonuç satırı, çıplak `<label>` | Ortalanmış kart hata gelince dikeyde zıplıyordu; alanlar `Field` değildi | `Field` + `FormStatus`; düğme `btn--block` | kart zıplaması ~10px (yarım satır) → 0 |
| 9 | `ui/Field.tsx`, `styles/ui.css` | `field__hint` / `field__error` | Hata `display: none → block`; yardım yoksa alttaki alanlar ~18px iniyordu | İkisi `.field__msg` ızgarasında aynı hücrede, `visibility` | ~18px → 0 |
| 10 | `App.tsx`, `shell/BannerArea.tsx`, `styles/shell.css` | `.banner--danger`, `.banner--list` (`role="status"`, koşullu) | Canlı bölge bantla birlikte bağlanıyordu; bant gelince kaydırılmış içerik aşağı atlıyordu | Kalıcı `role="status"` sarmalayıcılar `BannerArea` içinde; kaydırılmış kaydırıcı bant yüksekliği kadar kaydırılır | görünür içerik kayması ~37px/bant → 0 (en üstteyken içerik doğal olarak iner) |
| 11 | `inbox/ChatList.tsx`, `inbox/inbox.css` | `list__stale` (`role="alert"`, koşullu) | Bağlantı kopunca liste satırları aşağı atlıyordu | Görünmez kalıcı `role="alert"` + bant `BannerArea scope="parent"` (`.list__staleslot`) | ~62px → 0 (kaydırılmışken) |
| 12 | `inbox/Composer.tsx`, `inbox/CannedPicker.tsx`, `inbox/TagsSection.tsx` | `.alert` (`role="alert"`, koşullu bağlanan) | Koşullu bağlanıyordu (ilk mesaj bazı ekran okuyucularda duyurulmaz) | Hep DOM'da; boşken yer kaplamaz (`.alert:empty` görsel gizli, `display: none` değil) | yerleşim aynı; duyurma güvenilir |
| 13 | `shell/ShortcutHelp.tsx` | `muted small` (`role="status"`, koşullu) | Anahtar kapanınca gruplar aşağı iniyordu | `FormStatus` | ~18px → 0 |
| 14 | `styles/page.css` | `.page` | Kaydırma çubuğu gelip gidince içerik yatay kayıyordu | `scrollbar-gutter: stable` | ~15px yatay → 0 (klasik çubuklu sistemlerde) |
| 15 | `styles/base.css` | `input`, `select`, `textarea` | 36px yalnız `.field` içinde; disabled saydamlıkla soluyor; readonly ayrımı yok | 36px her yerde; `:disabled` gömük zemin + `--muted` (5.72:1); `[readonly]` gömük; odak `outline-offset: 1px` | — |
| 16 | `styles/base.css` | `.sr-only` | `margin/border/white-space` eksikti (uzun metin bazı tarayıcılarda taşma/yatay kaydırma) | Standart görsel gizleme kalıbı | — |

Kalan, bilerek dokunulmayan koşullu canlı bölgeler (durum değişimi; geçici mesaj değil ya da yerinde değiştirme): `Composer` "Gönderim kapalı" (mod durumu), `LineGaps` hata (yükleniyor iskeletinin yerine), `LinesPage` QR hatası (sabit boyutlu QR alanının içinde), `CommandPalette` sonuç yok (sonuç listesinin yerine), `ZohoCard` `zohocard__error` (sunucu durum verisi), yükleniyor `sr-only` duyuruları.

## Testler

`styles/styles.test.ts` "düzen kayması (CLS) güvenceleri": canlı bölge sınıfı koşula göre değişmez; `inlinealert` kendi başına canlı bölge olmaz; Ayarlar/giriş/İşletme/Zoho/parola `FormStatus` kullanır; `FormStatus` iki bölgeyi koşulsuz çizer; `.field__msg` tek hücre; `PageNotices` yapışık; `.alert:empty` `display: none` değil; `.page` `scrollbar-gutter`; bantlar `BannerArea` içinde; sohbet listesi uyarısı kalıcı; alan/seçim 36px. `domain/shell.test.ts`: `anchoredScrollTop`.

## Açık noktalar

- `PageNotices` 390 px'te sayfa altındaki son satırın üstüne biner (yapışık, gölgeli); ürün sahibi kabul etmeli ya da toast/üst konum istemeli.
- `FormStatus` boşken de 20px yer tutar; Ayarlar kartlarının altında boşluk biraz artar.
- Çok satırlı (uzun) hata metninde ilk satırdan sonrası yine yer açar (en az yükseklik, sabit değil).
- `.thread__messages` alttan yapışık akışta bant değişimi elle denenmeli.
