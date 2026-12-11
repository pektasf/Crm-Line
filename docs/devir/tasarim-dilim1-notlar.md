# Tasarım dilimi 1: notlar ve ölçümler

Dal: `feat/tasarim-1-kabuk`. Kaynak: `docs/devir/tasarim-plani.md` §Uygulama dilimleri (1). Kararlar:
ADR-012 (güncellendi), ADR-017. Gerçek veri yok; ekran denetimleri sahte adlarla yapıldı.

## 1. styles.css bölme: eşdeğerlik kanıtı

- Yöntem: bölmeden önce ve sonra `pnpm --filter @izgi/web build`; `dist/app.css` karşılaştırıldı.
- Sonuç: **bayt bayt aynı** (sha256 `cce113f4…e056`, 15.88 kB). `app.js` de aynı.
- Sıra: `styles/index.css` içindeki `@import` sırası eski dosyanın satır sırasını izler
  (tokens → base → ui → shell → inbox/{inbox,thread,composer,viewer,details} → page → lines →
  forms → auth/login → responsive → inbox/notes). `users.css` ve `gaps.css` eskisi gibi
  bileşenlerden yüklenir.
- 760px bloğundaki yinelenen `.thread__head` kuralı bu dilimde temizlenmedi.

## 2. Belirteç katmanı: eşdeğerlik kanıtı

- Yöntem: önce/sonra `app.css` içinde `:root` özel özellikleri çözülüp her `var()` değeriyle
  değiştirildi, renkler 6 haneli küçük harfe çevrildi, her kuralın kendi bildirimleri sıralandı
  (kural sırası korunarak). Bu, derleyicinin bildirim sırasını değiştirmesini ve yazı tipi
  tırnaklamasını eler.
- Sonuç: 228 kuralın tamamı aynı; görsel değer farkı yok.

## 3. Build boyutu

| Aşama | app.css | gzip | app.js | gzip |
|---|---|---|---|---|
| Önce (`5994e7a`) | 15.88 kB | 4.02 kB | 278.00 kB | 85.05 kB |
| Adım 1 (bölme) | 15.88 kB | 4.02 kB | 278.00 kB | 85.05 kB |
| Adım 2 (belirteç) | 18.05 kB | 4.70 kB | 278.00 kB | 85.05 kB |
| Dilim 1 sonu | 21.83 kB | 5.44 kB | 280.60 kB | 85.77 kB |

JS +0.72 kB gzip (Rail, TopBar, Mark, `domain/shell`). Planın "ana paket ≤ 85 kB gzip" hedefi
rota başına `React.lazy` ile sonraki dilimlerde karşılanacak; şu an 0.77 kB üzerinde.

## 4. Kontrast (WCAG 2.x göreli parlaklık)

Metin ≥ 4.5:1, bileşen/odak ≥ 3:1. Hover zemini `rgb(255 255 255 / 6%)` rail üzerine karıştırılmış
değerdir.

| Çift | Ön | Zemin | Oran | Eşik | Sonuç |
|---|---|---|---|---|---|
| Rail metin (`--rail-fg`) / rail zemin | `#c9d3cd` | `#0e1512` | 12.06:1 | 4.5:1 | geçer |
| Rail metin üzerine gelince (beyaz) / hover zemin | `#ffffff` | `#1c2320` | 16.02:1 | 4.5:1 | geçer |
| Rail metin (`--rail-fg`) / hover zemin | `#c9d3cd` | `#1c2320` | 10.44:1 | 4.5:1 | geçer |
| Etkin öğe metni (beyaz) / `--rail-active-bg` | `#ffffff` | `#1f3a2d` | 12.34:1 | 4.5:1 | geçer |
| Rail soluk metin (kullanıcı adı) / rail zemin | `#8fa39a` | `#0e1512` | 6.94:1 | 4.5:1 | geçer |
| Yazı işareti "izgi" (beyaz) / rail zemin | `#ffffff` | `#0e1512` | 18.51:1 | 4.5:1 | geçer |
| Etkin şerit (`--rail-indicator`) / etkin zemin | `#95d5b2` | `#1f3a2d` | 7.31:1 | 3:1 | geçer |
| Etkin şerit / rail zemin | `#95d5b2` | `#0e1512` | 10.96:1 | 3:1 | geçer |
| Odak halkası koyu (`--focus-on-dark`) / rail zemin | `#95d5b2` | `#0e1512` | 10.96:1 | 3:1 | geçer |
| Odak halkası koyu / etkin zemin | `#95d5b2` | `#1f3a2d` | 7.31:1 | 3:1 | geçer |
| Odak halkası açık (`--focus`) / `--bg` | `#1b4332` | `#f8f7f4` | 10.34:1 | 3:1 | geçer |
| Odak halkası açık / `--surface` | `#1b4332` | `#ffffff` | 11.08:1 | 3:1 | geçer |
| İşaret (mint) / rail zemin | `#95d5b2` | `#0e1512` | 10.96:1 | 3:1 | geçer |
| İşaret (beyaz) / `.logo` zemin | `#ffffff` | `#1b4332` | 11.08:1 | 3:1 | geçer |
| Bekleyen rozeti metni / amber zemin | `#0e1512` | `#f2c46d` | 11.36:1 | 4.5:1 | geçer |
| Bekleyen rozeti / rail zemin | `#f2c46d` | `#0e1512` | 11.36:1 | 3:1 | geçer |
| Konum kökü (`--muted`) / `--surface` | `#6b7280` | `#ffffff` | 4.83:1 | 4.5:1 | geçer |
| Konum sayfa adı (`--text`) / `--surface` | `#111827` | `#ffffff` | 17.74:1 | 4.5:1 | geçer |
| Hat rozeti tamam (`--accent`) / `--accent-weak` | `#1b4332` | `#e6f0ec` | 9.52:1 | 4.5:1 | geçer |
| Hat/bağlantı uyarısı (`--warn`) / `--warn-bg` | `#9a3412` | `#fdf0ec` | 6.56:1 | 4.5:1 | geçer |
| "Canlı" (`--text-2`) / `--bg` | `#374151` | `#f8f7f4` | 9.62:1 | 4.5:1 | geçer |
| Canlı noktası (`--status-ok`) / `--bg` | `#2f855a` | `#f8f7f4` | 4.24:1 | 3:1 | geçer |
| `--muted` / `--bg` (soluk metin) | `#6b7280` | `#f8f7f4` | 4.51:1 | 4.5:1 | geçer (sınırda) |
| `--muted` / `--surface` | `#6b7280` | `#ffffff` | 4.83:1 | 4.5:1 | geçer |

`--muted` krem zeminde sınırdadır (4.51); bu tonu açmak AA'yı bozar.

## 5. Tasarım kararları (kısa)

- **Rail:** obsidiyen `#0E1512`, metin `#C9D3CD`, etkin `#1F3A2D` + menü kenarında 3px mint şerit
  (`#95D5B2`; koyu yeşil `#2D6A4F` etkin zeminde ~1.6:1 kaldığı için seçilmedi). Bekleyen rozeti
  amber + koyu metin (pas rengi koyu zeminde zor seçiliyordu). Geçişler yalnız ok dönüşü
  (transform) ve ad belirmesi (opacity); genişlik anında değişir.
- **Genişlet/daralt** düğmesi menünün altında, çıkışın üstündedir (odak sırası = görsel sıra).
  `aria-expanded` taşır; adı görünür etiketle aynıdır ("Menüyü genişlet/daralt").
- **Daralmış menüde** bölüm adları görünmez ama bağlantının erişilebilir adı olarak DOM'da kalır;
  `title` ipucu verir. Rozet "7 bekleyen" diye okunur.
- **Üst çubuk:** konum (`izgi › Sayfa`), hat sağlığı ve bağlantı. Durumlar ikon + metin + renk:
  tümü çevrimiçi = telefon ikonu + yeşil; kısmen/hiç/hat yok = uyarı ikonu + pas. 760px altında
  metinler görsel olarak gizlenir, ekran okuyucuya kalır. Bağlantı göstergesi `role=status`
  taşımaz (kopukluk zaten uyarı bandında duyurulur; çift duyuru olmasın). Nokta yanıp sönmez.
- **İşaret:** dolu mesaj balonundan noktalı "İ" oyulur (`fill-rule: evenodd`), 24×24 ızgara.
  Taslaktır; son çizim ürün sahibine sorulur.

## 6. Doğrulama

| Komut | Sonuç |
|---|---|
| `pnpm typecheck` | geçti |
| `pnpm exec eslint apps packages` | geçti (çıktı yok) |
| `pnpm exec prettier --check apps docs` | geçti |
| `pnpm test` | 52 dosya geçti, 7 atlandı; 700 test geçti, 51 atlandı (yeni: `domain/shell.test.ts`, 3) |
| `pnpm --filter @izgi/web build` | geçti (tablo §3) |
| Sandbox build | `tsc --noEmit` + `vite build ../web` **geçici bir klasöre** geçti; çıktı yalnız `index.html`, `app.js`, `app.css`. Çalışan sunucunun sunduğu `apps/sandbox/dist` üzerine yazmamak için gerçek `dist`e yazılmadı. |

### Tarayıcı denetimi (yapılan ve yapılmayan)

Yapılan: geçici, depoya girmeyen bir düzenek sayfası (`Rail` + `TopBar` + `Mark`, sahte ad ve hat
durumları) yerel `vite` (5199) üzerinden Edge headless ile görüntülendi:
daralmış/genişlemiş menü, 760px altı (520 ve 700px), odak halkası (koyu ve açık zemin), bağlantı
kopuk + uyarı bandı, "Hat yok", işaret 24/48/96px. Hesaplanan değerler ölçüldü: rail 64/216px,
üst çubuk 48px, menü hedefleri 40×48 px; `--force-prefers-reduced-motion` ile `transition` ve
`animation` = `none`; `localStorage` tercihi menü genişliğini belirliyor.

Yapılmayan: gerçek uygulamada (giriş yapılmış oturum, canlı sunucu) uçtan uca görüntüleme;
Lighthouse ve axe; %200 yakınlaştırma; ekran okuyucuyla dinleme; CSP ihlali için konsol denetimi
(satır içi stil/`data:` kodda aranıp bulunmadı, ama tarayıcı konsolunda canlı CSP ile denenmedi).
Bunlar PR incelemesinde elle yapılmalıdır.

## 7. Riskler / sonraki dilimler

- Ana paket gzip hedefin 0.77 kB üzerinde (§3).
- Yeni `@import` sırası kaskadı etkiler (ADR-017).
- 761–900px aralığında genişlemiş menü + üst çubuk sığar, ama çok uzun sayfa adında konum kısalır
  (üç nokta).
- Raporlar/Ayarlar rotaları, ⌘K ve `?` düğmeleri dilim 3+; yinelenen 760px kuralı temizliği ve
  eski sabit boşlukların ölçeğe taşınması sonraki dilimlerde.
