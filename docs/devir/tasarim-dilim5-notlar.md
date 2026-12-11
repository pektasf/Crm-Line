# Tasarım dilimi 5: Takip + Kullanıcılar (uygulama notları)

Dal: `feat/tasarim-5-takip-kullanicilar` (taban `5843e41`, `feat/tasarim-sozlesme`). Kaynak: `docs/design/tasarim-sozlesmesi.md` §5. Yeni backend ucu, migration, `services/api.ts` imzası ya da iş kuralı değişikliği yok. Eklenen domain: `domain/users.ts` (`filterUsers`, `userCounts`, `userSummary`, `limitStaff`, `stubActivity`), testli (`domain/users.test.ts`).

## Yapılanlar

- **Kullanıcılar** (`components/users/UsersPage.tsx`): gizli `h1`, 3 KPI (Etkin, Askıda, Yanıt bekleyen + en uzun `Wait compact`), araç çubuğu (Tümü/Yönetici/Danışman/Askıda sayılı hap süzgeç, "Ad veya e-posta ara", "Kullanıcı ekle"), tablo kartı (Kişi, Rol, Durum, Hattı, Son giriş/Son görülme, Açık/Bekleyen, En uzun bekleme, İlk yanıt, Eylem), "Düzenle" + "Diğer" menüsü (`RowMenu.tsx`: Sohbetlerini aç, Sahip olduğu sohbetler, Parola sıfırla, Askıya al/Etkinleştir; kendi satırında parola/askı yok), ekle/düzenle `inlineform` (biri açık, Esc/Vazgeç kapatır, odak açana döner), durumlar (yükleniyor, alınamadı, etkinlik alınamadı, süzgeç boş, işlem hatası `inlinealert`, çevrimdışı `page--stale` + eylemler `disabled`).
- **Takip**: Kullanıcılar kartı en çok 8 satır (`limitStaff`), 8'den fazlaysa başlıkta "Tümü" (`#/users`); kişi adı `#/users` bağlantısı; eylem yok. İşletme kartı yerinde (dilim 6'ya kadar).
- `App.tsx`: `UsersPage`'e `offline` prop'u geçirildi.

## Sınıf adları: eski → yeni

| Eski | Yeni |
| --- | --- |
| `.users` tablosu, `.users .actions` | `.datatable`, `.act`, `.rowactions` |
| `.page__head` (Kullanıcılar) | gizli `h1.sr-only` |
| satırda `.badge--ok/bad` hat durumu, `.muted` e-posta/rol | `LineStatus`, `Badge` (Rol, Durum), `.cell-sub` |
| `.link` eylem düğmeleri (satır içi) | `btn--sm` Düzenle + `.rowmenu` / `.rowmenu__panel` / `.rowmenu__item(--danger)` |
| alttaki "Ekle" formu | araç çubuğundaki "Kullanıcı ekle" ile açılan `#user-form` |
| yeni: `.linecell` | Hattı sütunu |

## Derleme boyutu (önce `5843e41` / sonra)

| Dosya | Önce | Sonra | Fark |
| --- | --- | --- | --- |
| `app.css` | 46.19 kB (gzip 9.61) | 47.09 kB (gzip 9.75) | +0.90 kB (gzip +0.14) |
| `app.js` | 324.50 kB (gzip 98.29) | 331.86 kB (gzip 99.95) | +7.36 kB (gzip +1.66) |
| `index.html` | 0.51 kB | 0.51 kB | 0 |

## Kontrast

Yeni renk çifti yok; menü mevcut belirteçleri kullanır: `--text`/`--surface` 17.74; `--danger`/`--surface` ≥ 6.0 (`--danger`/`--bg` 6.04), `--danger`/`--danger-bg` 5.91; `--text`/`--hover` hover zemini. Devre dışı öğeler (saydamlık 0.5) WCAG kapsamı dışıdır.

## Sapmalar ve doğrulanacaklar

- **Menü konumu:** tablo kaydırma alanı (`overflow-x: auto`) menüyü kırpacağından `RowMenu` `position: fixed` çizer; üst/sağ konum açılırken `el.style.setProperty` (CSSOM) ile iki özel özelliğe yazılır. JSX `style={…}` yok ve CSSOM `style-src 'self'` altında engellenmez; ancak sözleşme §0.3'ün "satır içi stil yok" ruhuna en yakın sapma budur. **Gerçek tarayıcıda CSP altında doğrulanacak.** Alternatif: menüyü satır altında genişleyen satır yapmak (ürün sahibi kararı).
- **Etkinlik alınamadı durumu:** `api.activity()` düşerse kullanıcı listesi `api.users()` ile (yalnız etkin kullanıcılar döner, askıdakiler yok) çizilir; etkinlik sütunları "—", Askıda sayısı 0 görünür. Sözleşme bu ayrıntıyı belirtmiyor; uygulanan yorum budur. Sunucuda askıdakileri de dönen ayrı bir kaynak yoktur.
- **Yanıt bekleyen KPI'ı** tüm kullanıcıların `waitingChats` toplamıdır (sözleşme: "toplam"); askıdakiler dahil. Etkinlik alınamazsa "—".
- **Kullanıcı ekleme formu** artık yalnız `result === "created"` iken kapanır; başka sonuçta `inlinealert` ile mesaj gösterilir (eski kod yalnız mesaj yazıyordu). Mesaj metinleri sunucudan gelir.
- **Menü** `role="menu"` değildir (düz düğme listesi; ↑/↓, Esc, dışarı tıklama). APG menü deseni gerekiyorsa karar gerekir.
- `window.prompt` (parola sıfırlama) ve `window.confirm` (askıya alma) korundu; sözleşme `confirm` diyor, `prompt` için değişiklik belirtmiyor.
- Hattı sütunundaki çip `#/lines` bağlantısıdır (`a.linepill--btn`); hat adı `state.lines`'tan alınır, bulunamazsa "Hat".
- "Parolam" (`ChangePassword`) sayfa sonunda (dilim 6'ya kadar).

## Yapılamayanlar

- Gerçek tarayıcıda elle denetim (iki rol, 1440/1199/760px, tam klavye, %200 yakınlaştırma, menü odak dönüşü) bu ortamda yapılmadı; PR kontrol listesi §10-6 insan/inceleme adımıdır.
- Görsel ekran görüntüsü alınmadı.

## Doğrulama

`typecheck`, `eslint apps packages`, `prettier --check apps docs`, `test` (61 dosya, 827 test geçti, 52 atlandı), `--filter @izgi/web build` geçti. `grep "style={" apps/web/src` boş; bileşen CSS'inde `var(--p-` yok.
