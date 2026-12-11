# Tasarım düzeltmesi: kaymasız mesaj ve form tutarlılığı, notlar

Dal: `fix/tasarim-kayma-ve-form` (taban `origin/main` 6a760fd). Karar: ADR-017 "Düzeltme: kaymasız mesaj ve form tutarlılığı"; sözleşme §3.12 ve §3.14 güncellendi.

**Kapsam yalnız görünüm.** Uç, migration, `services/api.ts`, sunucu metni ve iş kuralı değişmedi. `domain/shell.ts`'e iki saf fonksiyon eklendi (`anchoredScrollTop`, `createBannerAnchor`), testli. CSP korunur: satır içi `style=` yok, `data:` yok, dış font yok. Tek yeni hareket sayfa bildiriminin girişidir (yalnız opaklık + 8px kayma, hareket azaltmada kapalı).

## Görsel doğrulama (tarayıcıda ölçüldü)

Yerel Chrome (headless, `playwright-core`, depo dışında) ile derlenmiş `dist` sahte kökten (`http://izgi.test`) açıldı; `/api` uydurma veriyle taklit edildi, **hiçbir port açılmadı** (3100'e dokunulmadı). Üç derleme karşılaştırıldı: `main` (6a760fd), `pr1` (bu PR'ın ilk commit'i ff00f8d), `son` (bu düzeltme; dosya adlarında `after`). Ekran görüntüleri ve ham sonuçlar depo dışında: `C:\Users\fpekt\AppData\Local\Temp\claude\s\609837684087\scratchpad\shots\` (`<etiket>-<ekran>-<genişlik>.png`, `<etiket>-results.json`); düzenek `...\scratchpad\pw\run.mjs`. CLS: `PerformanceObserver("layout-shift")`, olaydan sonraki pencere.

| Senaryo (390 / 760 / 1024 / 1440 px) | main | pr1 | son |
| --- | --- | --- | --- |
| Etiketler: "Etiket eklendi." gelince alttaki kart (İşletme) kayması | 34px; CLS 0.003 / 0.014 / 0.012 / 0.006 | 0; CLS 0 | **0; CLS 0** |
| Etiketler: uzun hata (142 karakter) gelince alttaki kart kayması | 105 / 68 / 49 / 49px; CLS 0.049 / 0.055 / 0.038 / 0.018 | 60 / 20 / 0 / 0px; CLS 0.003 / 0.007 / 0 / 0 | **0; CLS 0** (390/760'ta 1 satırda kırpıldı, DOM'da 142 karakter) |
| Etiket formu kart alt boşluğu (son içerik → kart kenarı, boşken) | 17px | 49px | **17px** |
| Hatlar: en alta kaydırınca son satır ile bildirim arası (eksi = biniyor) | bildirim sayfa başında, akışı itiyor | −16 / −17 / −15 / −15px | **+20 / +19 / +21 / +21px** |
| Gelen kutusu: liste 600px kaydırılmışken kapatma anahtarı bandı gelince 13. satırın ekran konumu | +74 / +36 / +36 / +36px | 0 | **0** (bant gidince de 0) |
| Giriş: uzun hata (135 karakter) gelince form üst konumu | — | — | **0px kayma**; 2 satırda kırpıldı |

Bant senaryosundaki CLS (0.07 / 0.035 / 0.031 / 0.022) üç derlemede aynıdır: kaydırılmayan öğelerin (liste başlığı, süzgeçler, sağ boş panel) bant yüksekliği kadar inmesinden gelir; bant içeriği iter, kaçınılmaz. Kaydırılmış satırlar yerinde kalır.

## Bulgular

| # | Dosya | Sınıf / öğe | Önce | Sonra | Ölçüm (hesap) |
| --- | --- | --- | --- | --- | --- |
| 1 | `settings/TagSettings.tsx`, `settings/CannedSettings.tsx` | `settings__note` (`role="status"`) | Sınıf `note ? "settings__note" : "sr-only"`; not gelince formun altına satır eklenip kart uzuyordu | `FormStatus` form içinde, satır hep ayrılı | kayma ~34px (18 satır + 16 alt dolgu) → 0 |
| 2 | aynı | `inlinealert settings__alert` (`role="alert"`, koşullu) | Hata listeyle form arasına giriyor, form aşağı iniyordu | Aynı `FormStatus` satırının `alert` bölgesinde; hata varken not gizli | ~44px → 0 (tek satırlık hata) |
| 3 | `follow/OpsPanel.tsx` | `ops__note` ↔ `sr-only` | Koşullu sınıf | `FormStatus` + `.ops__note` (dolgu yeniden ayarlandı) | ~34px → 0 |
| 4 | `users/ChangePassword.tsx` | `formactions__start muted` ↔ `sr-only` | Koşullu sınıf; düğme satırı yükseklik değiştiriyordu | `FormStatus lines={2} className="formactions__start"` | satır 36px'te sabit (durum 32px) |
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

## Açık maddelerin çözümü (ikinci tur)

| # | Madde | Çözüm | Ölçüm | Kalan risk |
| --- | --- | --- | --- | --- |
| 1 | `PageNotices` 390 px'te son satırın üstüne biniyordu | **Seçim: yapışık alt şerit** (toast değil). `bottom: 0` (Chrome yapışma sınırını dolgu içinden ölçer; önceki `bottom: 16px` bildirimi doğal yerinin 16px üstüne, son satırın üzerine itiyordu) ve dolu iken sayfa aralığı korunur. ≤760 px: tam genişlik şerit (sayfa dolgusuna taşar, üst çizgi, yüzey zemini), sayfa alt dolgusu şeride devredilir (`.page:has(…) { padding-bottom: 0 }`). Yapışık öğe akıştaki yerini koruduğu için "sabit şerit + şerit yüksekliğinde alt dolgu" ile aynı sonucu JS ölçümü ve satır içi stil olmadan verir. Giriş: yalnız opaklık + 8px kayma. **Neden toast değil:** zaman aşımlı kaybolma hata ve tek seferlik parola için erişilebilir değil; konum sabit olsa da içerik üstüne biner. Kapat düğmeleri, canlı bölgeler ve odak sırası (sayfa sonu) korunur | son satır–bildirim arası −16px → +20px (dört genişlikte ≥ +19px); 390/760'ta şerit görünür alanın tam altında (alt kenar = görünür alan alt kenarı) | Kaydırma ortasındayken şerit, altındaki satırları geçici örter (her sabit şeritte olduğu gibi); en alta inince hepsi görünür. Kapat düğmesine basınca odak `body`'ye düşer (önceki davranış) |
| 2 | `FormStatus` boşken 20px yer tutuyor, kart alt boşluğu şişiyordu | Durum satırı 16px sabit; kart sonundaysa kart alt dolgusunu devralır: `:is(.cardbody, .cardsection):has(> .formstatus:last-child) { row-gap: 0; padding-bottom: calc(var(--space-4) - var(--formstatus-line)) }` (= 0), diğer satırlar arası boşluk `* + *` üst boşluğuyla korunur. İşletme kartında `.ops:has(+ .ops__note)` aynı hesap; önceki negatif `margin-top` kaldırıldı | Etiket formu son içerik → kart kenarı: main 17px, pr1 49px, son **17px** (kenar çizgisi dahil); form yüksekliği main ile aynı (158.1px @1440, 278.4px @390) | Mesaj gelince metin bu 16px'in içine yazılır; üstteki içeriğe ~4px, kart kenarına ~4px görsel mesafe kalır (sıkı ama okunur, ekran görüntüsü `after-tags-error-*.png`) |
| 3 | Uzun hata ilk satırdan sonra yer açıyordu | `FormStatus` yüksekliği sabit: `height: calc(16px × lines)`; `lines` 1 (kart sonu) ya da 2 (giriş, parola düğme satırı, kısayol yardımı). Metin `-webkit-line-clamp` ile görsel olarak kırpılır (üç nokta); tam metin DOM'da kalır (ekran okuyucu kesmeden okur, canlı bölge tam metni duyurur) ve `title` ile üzerine gelince görünür | 142 karakterlik hata: alttaki kart 0px kaydı, CLS 0 (dört genişlik); DOM metni 142/142 karakter; giriş 135 karakter, form 0px kaydı | Dokunmatik ve yalnız klavye kullanan gören kullanıcı kırpılmış metnin tamamını göremez (`title` yalnız fareyle). Bugünkü sunucu mesajları çoğunlukla tek satır; uzun mesaj kaynağı olursa metin kısaltılmalı |
| 4 | `BannerArea` ek kaydırması elle denenmeliydi | Mantık saf fonksiyona çıkarıldı: `createBannerAnchor(initialHeight, lastTop)` (`domain/shell.ts`). Tarayıcı kırpmasını taklit eden sahte kaydırıcıyla 5 birim test: bant gelince/gidince içerik ekran konumu korunur; en üstte dokunmaz; en alttayken bant kalkınca tarayıcı kırpmasına rağmen çift kaydırma yok (bileşen kırpılmamış son konumu kaydırma olayından tutar); çoklu kaydırıcı; art arda bantlar toplamı sıfırlar. Ayrıca gerçek Chrome'da ölçüldü (yukarıdaki tablo) | 13. satır ekran konumu: main +36px (1440), son 0px; bant gidince 0px | Yeni kaydırıcı sınıfı eklenirse `SCROLLERS` listesine eklenmeli |
| 5 | Görsel doğrulama yapılmamıştı | Yerel Chrome headless ile yapıldı (yukarıda); 390/760/1024/1440 px ekran görüntüleri (gelen kutusu, Ayarlar, Kullanıcılar, Hatlar, Etiketler hata, Hatlar bildirim sonu, giriş hatası) ve CLS ölçümü | Bkz. tablo | Ölçümler uydurma veriyle ve headless Chrome'da; Safari/Firefox ve gerçek cihazda bakılmadı. Klasik kaydırma çubuğu (Windows) sağda 15px boşluk bırakır (`scrollbar-gutter`) |

## Testler

`styles/styles.test.ts` "düzen kayması (CLS) güvenceleri": canlı bölge sınıfı koşula göre değişmez; `inlinealert` kendi başına canlı bölge olmaz; Ayarlar/giriş/İşletme/Zoho/parola `FormStatus` kullanır; `FormStatus` iki bölgeyi koşulsuz çizer; `.field__msg` tek hücre; `PageNotices` yapışık; `.alert:empty` `display: none` değil; `.page` `scrollbar-gutter`; bantlar `BannerArea` içinde; sohbet listesi uyarısı kalıcı; alan/seçim 36px; durum satırı sabit yükseklik + line-clamp + `title`; kart sonu dolgu devri (negatif kenar boşluğu yok); dar ekran şeridi. `domain/shell.test.ts`: `anchoredScrollTop`, `createBannerAnchor` (sahte kaydırıcıyla 5 senaryo).

## Açık noktalar

İlk turdaki dört açık nokta ve görsel doğrulama yukarıdaki tabloda çözüldü. Karar bekleyen: kırpılmış durum metninin dokunmatikte tamamını gösterme yolu (gerekirse "Tamamı" düğmesi) ve gerçek cihazda (iOS Safari) son bakış.
