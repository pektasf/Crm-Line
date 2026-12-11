# İZGİ paneli tasarım sözleşmesi (dilim 4–8)

Durum: aşama 3 çıktısı (2026-12-11). Uygulayıcı: dilim 4–8'i yazacak model (Sonnet). Bu belge **tek başına yeterli** olacak biçimde yazıldı; burada yazmayan bir görsel karar gerekirse uydurma, "doğrulanacak" diye PR'da sor.

Dayanak: `docs/adr/ADR-017-tasarim-sistemi-ve-belirtecler.md` (mimari ve gerekçe), `docs/devir/tasarim-asama1.md` (tasarım dili ve taslaklar), `docs/devir/tasarim-asama2-notlar.md` (uygulanan değerler, kontrast, sınıf eşlemesi), `docs/devir/tasarim-hat-ve-kullanici.md` (Hatlar/Kullanıcılar ayrım kuralı). Kurallar için tek kaynak `AGENTS.md`'dir; burada tekrarlanan kural yoktur, yalnız tasarıma uygulanışı vardır.

**v3 güncellemesi (2026-12-11, ADR-022, K46/K47):** renk, yüzey ve ölçü kararları `docs/design/tasarim-dili-v3.md` ve ADR-022'dedir; bu sözleşmenin davranış ve erişilebilirlik kuralları geçerlidir. Çelişen yerler: §1.1 yeşil `--accent` artık indigo (dolu yüzey `--primary`); §1.3 koyu ve 68/224 ray, liste/çekmece 360, tuval 768, satır 86/104 artık v3 ölçüleri (ray 232/64/56, liste 330, çekmece 300, tuval 672); §2 "görünür sayfa başlığı YOK" artık geçersiz (S9); §3.1 `.btn` 13/600 artık 12/500; §3.9 etkin hap `--accent` artık `--primary`; §5.1 Takip'teki 4 KPI satırı yerine radar şeridi + tablo (S8).

**Dilim 9 (2026-12-11):** tasarım dili v2 `docs/design/tasarim-dili-v2.md`; aşağıdaki §0.6, §1.2, §3.1, §3.2, §3.10–§3.15 güncellendi. Çelişkide v2 belgesi ve bu güncel hâl geçerlidir.

Belge sırası: §0 değişmez kurallar → §1 belirteçler → §2 sayfa iskeleti → §3 bileşen kuralları → §4–§8 dilim başına ekranlar → §9 açık noktalar → §10 PR kontrol listesi.

---

## 0. Değişmez kurallar (her dilimde)

1. **Veride olmayan çizilmez.** Sahte sayı, yer tutucu grafik, "yakında" kartı, değişim yüzdesi, eğilim oku yok. Veri yoksa "—" ya da boş durum (§3.12).
2. **Yeni backend ucu, migration, `services/api.ts` değişikliği yok.** İstisnalar yalnız §9'da "onay gerekir" diye listelenenlerdir ve onay gelmeden yazılmaz. `domain/` altına yalnız görünüm hesabı yapan saf fonksiyon eklenir, her biri `.test.ts` ile.
3. **CSP:** JSX'te `style={…}` yok, satır içi betik yok, `data:` kaynak yok, dış yazı tipi yok. Dinamik genişlik gerekiyorsa SVG `width` özniteliği kullanılır (§3.11).
4. **Renk:** bileşen CSS'i yalnız anlamsal/bileşen belirteçlerini kullanır (§1). Ham `--p-*` yalnız `tokens.css`'te; istisna `.line-tone-*` ve `.tag--*` paletleri. Yeni renk gerekiyorsa önce `tokens.css`'e anlamsal belirteç eklenir ve kontrastı §10 tablosuna yazılır.
5. **Erişilebilirlik:** metin ≥ 4.5:1, bileşen/kenar/grafik ≥ 3:1. Renk tek başına anlam taşımaz: durum = renk + ikon + metin. Her etkileşimli öğe klavyeyle erişilir, odak halkası görünür. İkon düğmelerinin `aria-label`'ı vardır.
6. **Hareket:** yalnız `transform` ve `opacity`, 140–280 ms (`--dur-fast`, `--dur`, `--dur-slow`; eğri `--ease-out`, açılma/daralma `--ease-in-out`). Üzerine gelme zemini durum katmanıyla (`::after`, opaklık) gelir. Tek istisna rail genişlik geçişi (#61). `prefers-reduced-motion` genel kuralı (`styles/responsive.css`) her şeyi kapatır; yeni animasyon için ek kural gerekmez.
7. **Sınıf adları korunur.** Değiştirilen her sınıf PR açıklamasında eski → yeni tablosuyla verilir.
8. **Gerçek ad/numara yok.** Örnek veri gerekiyorsa "Uydurma Kişi 1" biçimi; depoya giren test verisi de buna uyar.
9. **Metin dili:** Türkçe, cümle düzeni; "kota" kelimesi kullanılmaz ("gönderim sınırı"). Düğme metni fiil: "Hat aç", "Bağla", "Kes", "Yeniden dene".

---

## 1. Belirteçler (`apps/web/src/styles/tokens.css`, aşama 2 sonrası)

### 1.1 Anlamsal renkler

| Belirteç | Değer | Kullanım |
| --- | --- | --- |
| `--bg` | `#f8f7f4` | Sayfa zemini, tablo başlık satırı, QR satırı |
| `--surface` | `#ffffff` | Kart, liste, çekmece |
| `--hover` | `#efece6` | Hover zemini, nötr rozet, segmented zemini |
| `--border` | `#e4e1d8` | Kart ve tablo ayırıcıları |
| `--border-strong` | `#d4d1c8` | İkincil düğme kenarı |
| `--border-input` | `#8f8b80` | Girdi/seçim kenarı (bileşen 3.40 / 3.18) |
| `--text` | `#111827` | Birincil metin |
| `--text-2` | `#374151` | İkincil metin; hover/seçili zeminde soluk metin |
| `--muted` | `#5b6270` | Soluk metin (beyaz 6.13, `--bg` 5.72, `--hover` 5.20) |
| `--accent` | `#1b4332` | Birincil düğme, etkin hap, giden balon, bağlantı |
| `--accent-hover` | `#143326` | Birincil düğme hover |
| `--accent-weak` | `#e6f0ec` | Seçili satır, `ok` rozet zemini, KPI ikon karosu |
| `--accent-line` | `#b7d4c7` | `ok` rozet kenarı |
| `--on-accent` / `--on-accent-soft` | `#fff` / beyaz %80 | Dolu vurgu üstü metin / ikincil sayı |
| `--warn`, `--warn-bg`, `--warn-line` | `#9a3412`, `#fdf0ec`, `#f4c7b8` | Bağlantı/hat sorunu (pas) |
| `--danger`, `--danger-bg` | `#b91c1c`, `#fef2f2` | Kritik (≥60 dk), yıkıcı eylem, kapatma anahtarı |
| `--caution`, `--caution-bg`, `--caution-line` | `#7a4b00`, `#fdf4dc`, `#ecd193` | Dikkat (≥15 dk), QR bekleniyor, iç not |
| `--caution-strong` / `--caution-solid` | `#b7791f` / `#7a4b00` | Not çerçevesi / dolu not düğmesi |
| `--info`, `--info-bg` | `#1d4e89`, `#e8f0f9` | Bilgi (hat başlıyor) |
| `--status-ok` / `--status-off` | `#2f855a` / `#c86d51` | Durum noktası (`.dot`) |
| `--skeleton` | `#efece6` | İskelet |
| `--shadow-xs/md/lg` | bkz. dosya | Segmented etkin / açılır pencere ve çekmece örtüsü / palet |

### 1.2 Ölçekler

| Grup | Değerler |
| --- | --- |
| Boşluk `--space-N` | 1=4, 2=8, 3=12, 4=16, 5=20, 6=24, 8=32, 10=40, 12=48 px |
| Yarıçap | `--radius-sm` 6, `--radius-md` 8 (düğme, girdi), `--radius-lg` 12 (kart), `--radius-xl` 16 (balon, palet), `--radius-pill` |
| Yazı | `--fs-xs` 11 (büyük harf etiket, rozet), `--fs-sm` 12.5, `--fs-ui` 13 (tablo, düğme), `--fs-md` 14 (gövde), `--fs-lg` 16, `--fs-xl` 20, `--fs-2xl` 24 (KPI değeri) |
| z-index | `--z-raised` 1, `--z-drawer` 10, `--z-popover` 20, `--z-overlay` 30, `--z-modal` 40, `--z-toast` 50 |
| Hareket | `--dur-fast` 140 ms, `--dur` 200 ms, `--dur-slow` 280 ms, `--ease-out` `cubic-bezier(0.22,0.61,0.36,1)` (`--ease` buna bağlı), `--ease-in-out` `cubic-bezier(0.4,0,0.2,1)` (dilim 9) |
| İkon | `--icon-stroke` 1.6, `--icon-stroke-sm` 1.85 (≤14px); CSS `stroke-width` özniteliği ezer |
| Yüzey | `--shadow-card` (kart), `--shadow-raised` (açılan form kartı), `--surface-sunken` (kart içi gömük blok), `--row-hover` (tablo satırı), `--radius-control` 8, `--radius-card` 12, `--fs-card-title` 15 |
| Rail | `--rail-item-h` 40, `--rail-item-radius` 10, `--rail-icon` 18, `--rail-active-shadow`, `--rail-hover-bg` %7 |

### 1.3 Yerleşim belirteçleri

`--rail-w` 68, `--rail-w-open` 224, `--rail-w-narrow` 56, `--topbar-h` 52, `--pane-head-h` 64, `--list-w` 360, `--drawer-w` 360, `--thread-max` 768, `--page-max` 1280, `--chatrow-h` 86 (Sıkı, varsayılan), `--chatrow-h-comfy` 104 (Rahat).

Kırılma noktaları (yalnız bunlar): **1199px** (çekmece örtüye döner, `split` tek sütun, KPI 2 sütun), **760px** (rail dar, liste/tuval tek bölme, Hatlar kart görünümü zorunlu, sayfa dolgusu 12), **560px** (KPI tek sütun).

---

## 2. Sayfa iskeleti (Takip, Hatlar, Kullanıcılar, Ayarlar, Raporlar)

```
<div className="page">                     (çevrimdışıyken "page page--stale")
  <h1 className="sr-only">Sayfa adı</h1>   görünür sayfa başlığı YOK; üst çubuk kırıntısı ad verir
  <div className="stats"> Kpi × 4 </div>   (3 kart için "stats stats--3")
  <div className="toolbar card"> … </div>  süzgeç/arama/görünüm (varsa)
  <section className="card tablecard"> … </section>
  …
</div>
```

- `.page`: dolgu 24 (≤760: 12), bölümler arası 20 (`--space-5`), içerik en çok 1280px ortada (`.page > :not(.sr-only)`).
- `.split`: iki sütun `2fr 1fr`, ≤1199 tek sütun.
- Çevrimdışı: `page--stale` kartları gri tona çeker (saydamlık yok); veri değiştiren düğmeler `disabled` + `title="Bağlantı yok"`.
- Yüklenirken sayfa `PageSkeleton` (`components/shell/PageBoundary.tsx`: 88px KPI iskeleti + 48px satırlar) gösterir; sayfa içi tablo yüklenirken tablo kartında 5 iskelet satırı (`.pageskel__row`).
- Sayfa başlığı metni (gizli `h1`) ve kırıntı adı `components/shell/nav.ts` `NAV` ile aynıdır.

---

## 3. Bileşen kuralları

### 3.1 Düğme (`styles/ui.css`)

| Sınıf | Ölçü | Kullanım |
| --- | --- | --- |
| `.btn` | 36px, dolgu 0 16, `--radius-control`, 13px/600 | İkincil eylem (kenarlı) |
| `.btn.btn--primary` | aynı, dolu `--accent` | Kart başına **en çok bir** birincil; yapılmış bir şeyi yinelemek ("Yeniden bağlan") birincil değildir |
| `.btn.btn--ghost` | kenarsız, `--text-2` | Üçüncül: Vazgeç, Çıkış |
| `.btn.btn--danger` | metin `--danger`, kenar `--danger-line`, üzerine gelme `--danger-bg` | Yıkıcı (Kes, Askıya al, Kaldır); onay `ConfirmDialog` (aşağıdaki not) ya da `window.confirm` |
| `.btn.btn--sm` / `.btn--lg` | 28px (ikon 14) / 40px | Tablo eylemleri / tek başına ana eylem |
| `.btn.btn--block` | tam genişlik | **Yalnız gerekçeyle** (dar ekranda tek eylem, giriş formu); başka yolla tam genişlik verilmez (statik test) |
| `.iconbtn` | 36×36, zeminsiz | Kapat, menü; `aria-label` zorunlu |
| `.link` | altı çizili vurgu metni | Satır içi bağlantı/eylem |

İkon + metin: `<Icon name="…" />` metinden önce. Yalnız ikonlu düğmede metin `sr-only` ya da `aria-label`.

### 3.2 Rozet (`components/ui/Badge.tsx`)

`<Badge tone icon>metin</Badge>`; 20px yükseklik, hap, 11px/600 (dilim 9), ikon 12px. **İkon ve metin her zaman verilir** (yalnız sayaç `accent` ikonsuz olabilir).

| Ton | Görünüm | Anlam |
| --- | --- | --- |
| `neutral` | `--hover` zemin, `--text-2` | Bilgi, sayı, "Kapalı" |
| `accent` | dolu vurgu | Okunmamış sayacı |
| `ok` | `--accent-weak` + kenar | Bağlı, Zoho bağlı, Etkin |
| `info` | `--info-bg` | Başlıyor |
| `caution` | amber | Bekleme ≥15 dk, QR bekleniyor |
| `warn` | pas | Hat/bağlantı sorunu, bilinmeyen durum |
| `danger` | dolu kırmızı, beyaz metin | Bekleme ≥60 dk, kapatma anahtarı açık |
| `bad` | `warn` ile aynı | Eski; yeni kodda `warn` kullan |

### 3.3 Hat durumu (`components/ui/LineStatus.tsx`)

Her hat durumu yalnız `<LineStatus status={l.status} />` ile gösterilir. Eşleme `domain/shell.ts` `lineStatusTone` + `domain/inbox.ts` `statusLabel`:

| Durum | Etiket | Ton / ikon |
| --- | --- | --- |
| `WORKING` | Bağlı | ok / check |
| `SCAN_QR_CODE` | QR bekleniyor | caution / qr |
| `STARTING` | Başlıyor | info / refresh |
| `STOPPED` | Kapalı | neutral / pause |
| `NONE` | Bağlanmadı | neutral / pause |
| `FAILED`, `UNREACHABLE`, diğer | Başarısız, WAHA'ya ulaşılamıyor, ham değer | warn / alert |

### 3.4 Bekleme (`components/ui/Wait.tsx`)

`<Wait since={iso} />` tam metin ("2 sa 14 dk"), `<Wait since compact />` kısa ("2 sa+"). Eşikler tek kaynaktan (`apps/sandbox/src/wait-levels.ts`: `WARN_MINUTES` 15, `CRITICAL_MINUTES` 60): <15 nötr/clock, 15–60 caution/clock, ≥60 danger/alert. Eşik kopyalanmaz; import edilir.

### 3.5 Hat çipi

`<span className={`linepill line-tone-${lineTone(lines, id)}`}><span className="linepill__name">{ad}</span></span>`. Tıklanabilirse `<button className="linepill linepill--btn …">`. Tabloda en çok 180px, taşan ad üç nokta + `title`. Hat rengi anlam taşır ama tek başına değil: ad her zaman yazılı.

### 3.6 KPI kartı (`components/ui/Kpi.tsx`)

`<Kpi label value suffix? icon tone? extra? />`: 88px, dolgu 16; solda büyük harf 11px etiket + 24/700 değer (`suffix` 14px soluk, ör. "/ 4"; `extra` değerin yanında rozet, ör. `<Wait compact />`), sağda 40px ikon karosu. Ton: `neutral` (vurgu karo), `danger` (değer ve karo kırmızı), `caution`, `warn`. Ton yalnız gerçek eşikle değişir (ör. 1 saati geçen > 0 → danger; bağlı < toplam → warn). Değişim yüzdesi yok.

### 3.7 Sekmeler (Tabs, APG deseni)

Örnek uygulama: `components/inbox/DetailsPanel.tsx`.

- Kapsayıcı `<div className="segmented" role="tablist" aria-label="…">`, her sekme `<button role="tab" className="segmented__btn" aria-selected id aria-controls tabIndex={seçili ? 0 : -1}>`.
- Panel `<div role="tabpanel" id aria-labelledby>`; yalnız seçili panel render edilir (DetailsPanel gibi). Panelin ilk öğesi odaklanabilir değilse panele `tabIndex={0}` verilir.
- Klavye: ←/→ önceki/sonraki (döner), Home/End ilk/son; seçim odakla birlikte değişir.
- Ne zaman: aynı bağlamda birbirini dışlayan içerik bölümleri (çekmece, Ayarlar bölümleri değil — §7).

### 3.8 Segmented (görünüm/mod anahtarı)

`<div className="segmented" role="group" aria-label="Görünüm">` + `<button className="segmented__btn" aria-pressed>`. Zemin `--hover`, etkin düğme `--surface` + `--shadow-xs` + `--accent` metin. Yalnız ikonluysa metin `sr-only` + `title`. Örnekler: Hatlar Tablo/Kart, süzgeç penceresi Sıkı/Rahat. Tercih kalıcıysa `localStorage` anahtarı `izgi.<alan>.<ad>` biçiminde ve okuma fonksiyonu `domain/`'de testli (`readLinesView` örneği).

### 3.9 Hap süzgeç sekmeleri (`.seg`)

Sayılı süzgeç: `<div className="seg" role="group" aria-label="…">` + `<button className="seg__btn" aria-pressed><span className="seg__label">Tümü</span><span className="seg__count">4</span></button>`. Etkin: dolu `--accent`, sayı `--on-accent-soft`. Sayılar süzgeçten önceki kümeden hesaplanır. Örnekler: gelen kutusu sekmeleri, Hatlar Tümü/Bağlı/Dikkat (`toolbar__tabs` içinde).

### 3.10 Tablo kartı

```
<section className="card tablecard" aria-labelledby="x-title">
  <header className="cardhead">
    <div><h2 id="x-title">Başlık</h2><p>Alt başlık (ne sıralı, kapsam)</p></div>
    {sağda: sayı rozeti ya da tek ikincil düğme}
  </header>
  <div className="tablecard__scroll"><table className="datatable">…</table></div>
</section>
```

- `cardhead` en az 56px, yatay dolgu 20; başlık 15/600 (`--fs-card-title`), alt başlık 12.5 soluk. İsteğe bağlı solda 32px ikon karosu (`cardhead__title` > `cardhead__icon` + `div`), sağda `cardhead__actions`.
- Satır üzerine gelme zemini `--row-hover`; ilk/son hücre yatay dolgusu 20 (başlıkla hizalı).
- `datatable th`: 36px, `--bg` zemin, 11px büyük harf, harf aralığı 0.05em, `white-space: nowrap`. `td`: dolgu 12/16, 13px, dikey orta.
- Sayısal sütun `className="num"` (sağa, tabular). Eylem sütunu `className="act"` (sağa), başlığı `<span className="sr-only">Eylem</span>`, düğmeler `btn btn--sm`, her birinin `aria-label`'ı satırı adlandırır ("Uydurma Kişi 1 sohbetini aç").
- Uzun metin `<span className="cell-clip">` (220px, üç nokta) + `title`; ikinci satır `<span className="cell-sub">`.
- Boşsa tablo çizilmez; kart içinde `<EmptyState compact …>` (§3.12).
- Satır tıklanabilir yapılmaz; gezinme birinci sütundaki `<a className="link">` ya da eylem düğmesiyle.
- Genişleyen satır (ör. QR): tetikleyen düğmede `aria-expanded` + `aria-controls`, satır `<tr className="qrrow"><td colSpan>`.

### 3.11 Kart ve çubuk

- **Kart:** `.card` (kenar `--border`, 12px yarıçap, `--shadow-card` çok hafif gölge; dilim 9). Gövde `.cardbody` (16/20), kart içi bölüm `.cardsection` (üst ayırıcı + 11px büyük harf `cardsection__title`). İki durum tek rozette birleşmez: `dl.statuslist` "etiket — rozet — açıklama". İçerik kartı dolgu 16. Kart başlığı `h2` 14/600. Kart görünümü ızgarası `repeat(auto-fill, minmax(280px, 1fr))`, aralık 16 (`.linegrid` örneği). Kartın üstüne renk şeridi konmaz.
- **Çubuk (BarRow, dilim 4 ve 7'de yazılacak, `components/ui/BarRow.tsx`):**
  - Yapı: `<div className="barrow"><span className="barrow__label">Etiket</span><svg className="barrow__track" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect className="barrow__bg" width="100" height="8" rx="4"/><rect className={`barrow__fill barrow__fill--${tone}`} width={pct} height="8" rx="4"/></svg><span className="barrow__value">62 / 100</span></div>`.
  - Genişlik **SVG `width` özniteliğiyle** verilir (CSP: `style=` yok). `pct` 0–100'e kırpılır; değer 0 ise dolgu çizilmez.
  - Değer metni her zaman yazılır (çubuk tek başına anlam taşımaz); ekran okuyucu metni değer metninden okur.
  - Renk: `barrow__bg` → `--hover`; `barrow__fill--neutral` → `--accent` (`#1b4332`/`#efece6` 9.40); `barrow__fill--caution` → `--caution` (`#7a4b00`, 6.28; `--caution-strong` 3.09 sınırda olduğu için kullanılmaz); `barrow__fill--danger` → `--danger` (5.49). Dolgu ile zemin arası ≥3:1.
  - Yükseklik 8px, satır 32px; etiket solda 160px (`cell-clip`), değer sağda tabular.
  - Pasta/halka grafik, eksen, ızgara çizgisi kullanılmaz.

### 3.12 Boş, hata, yükleniyor, çevrimdışı

| Durum | Bileşen | Kural |
| --- | --- | --- |
| Yükleniyor | `Skeleton` / `.pageskel__*` | Sabit yükseklik (KPI 88, satır 48, liste satırı 86/104); `aria-busy` + `sr-only` "Yükleniyor" |
| Boş | `<EmptyState icon title description compact>` | Başlık: ne yok ("Henüz hat yok"); açıklama: neden/sonraki adım; en çok bir düğme. Sayfalarda `compact` yatay ve sol hizalı (36px kare karo); ortalı büyük biçim yalnız tam sayfa boşlukta |
| Süzgeç boş | aynı, `icon="filter"` | "Bu süzgeçle … yok" + "Süzgeci temizle" |
| Hata | `<EmptyState alert icon="alert" …>` (`role="alert"`) | "… alınamadı" + `Yeniden dene` (`icon="refresh"`), yeniden yükleme fonksiyonunu çağırır |
| İşlem hatası (sayfa) | `<PageNotices alert={…} status={…}>` içinde `inlinealert` | Sayfa sonunda yapışık (`position: sticky; bottom: 0`, sıfırdan büyük değer verilmez: bildirimi son satırın üstüne iter); akışı itmez, akıştaki yerini korur (en altta son satırın 20px altında), kapat düğmeli (Hatlar, Kullanıcılar). ≤760 px tam genişlik alt şerit, sayfa alt dolgusu şeride devredilir. Giriş yalnız opaklık + kayma. Toast kullanılmaz (zaman aşımı yok). Canlı bölge `PageNotices`'tadır; `inlinealert`'e `role` verilmez |
| Form/kart sonucu | `<FormStatus note tone error lines>` | Sabit yükseklik `16px × lines` (kart sonu 1, giriş/parola/kısayol yardımı 2); uzun metin line-clamp ile kırpılır, tam metin DOM'da ve `title`'da. Kart sonundaysa kart alt dolgusunu devralır (`padding-bottom: 16 − 16`, satır aralığı uygulanmaz; negatif kenar boşluğu yok): boş kart alt boşluğu 16px kalır. `status` + `alert` aynı hücrede; hata varken not gösterilmez (Ayarlar, Zoho kartı, parola, giriş, İşletme) |
| Çevrimdışı | `page--stale` + üst çubuk "Bağlantı kopuk" | Veri gri, değiştiren eylemler `disabled` |
| Kapatma anahtarı | `.banner.banner--danger` (App düzeyi) | Sayfalar ayrıca çizmez |
| Genel bildirim bandı | `.banner.banner--list` > `.banner__item` | Her bildirim ayrı satır; Zoho notu `zohoNotice` ile başlık alır ("Zoho'ya yazma kapalı: …"); ` · ` ile birleştirilmez |

Hata ile boş ayrılabiliyorsa (ör. `useActivity` → `failed`) ikisi ayrı çizilir. Ayrılamıyorsa boş çizilmez, "—" yazılır.

**Kaymasız mesaj kuralı (CLS):** canlı bölge (`role="status"`/`"alert"`) her zaman DOM'dadır; içeriği koşullu, kendisi koşulsuz çizilir. Sınıfı koşula göre `sr-only` ↔ görünür arasında değiştirilmez. Mesaja ya ayrılmış yer (`FormStatus`, `Field` yardım/hata hücresi) ya da akış dışı yer (`PageNotices`, yapışık) verilir. Boş `.alert` yer kaplamaz ama `display: none` değildir. Üst bantlar `BannerArea` içindedir: bant gelip gidince kaydırılmış sayfa/liste aynı miktar kaydırılır, görünen satırlar yerinde kalır (sohbet listesindeki bağlantı uyarısı `scope="parent"`). `.page` `scrollbar-gutter: stable`. Koruma: `styles/styles.test.ts` "düzen kayması (CLS) güvenceleri".

### 3.13 Araç çubuğu ve açılır pencere

- `.toolbar.card`: dolgu 12, sırayla hap süzgeç (`toolbar__tabs`) | arama (`.search.toolbar__search`, en çok 320px, sağa yaslı) | segmented (`toolbar__view`). ≤760 segmented gizlenir.
- Açılır pencere (süzgeç menüsü, hat seçici): `--radius-lg`, `--shadow-md`, `pop-enter` animasyonu, `--z-popover`. Açan düğmede `aria-expanded` + `aria-controls`; Esc kapatır ve odağı açan düğmeye döndürür; dışarı tıklama kapatır. Örnek: `components/inbox/ChatList.tsx` `FilterMenu`.

### 3.14 Form

Girdi/seçim: 36px (Field dışındakiler dahil, `base.css`), kenar `--border-input`, `--radius-control`, odak halkası `outline-offset: 1px` (dar ızgarada komşuya taşmaz). Kapalı alan (`:disabled`) saydamlık yerine `--surface-sunken` zemin + `--muted` metin; salt okunur (`[readonly]`) gömük zemin, seçilebilir. Her girdinin görünür `<label>`'ı ya da `aria-label`'ı vardır. Satır içi form kartı `.card.inlineform` (Kullanıcılar örneği; başlık `inlineform__head`); modal pencere kullanılmaz. Gönderim sonucu `FormStatus` satırında (§3.12).

**Dilim 9 form düzeni** (`components/ui/Field.tsx`, `styles/ui.css`):

- `Field` = etiket (12.5/600, isteğe bağlı sayaç "12 / 60") → alan → yardım (12 soluk) → hata (`error`). Hata yalnız `:user-invalid` iken görünür (kullanıcı dokunduktan sonra; JS yok). Yardım ve hata aynı `.field__msg` hücresinde üst üste durur, yer en uzununa göre hep ayrılıdır; geçiş `visibility` ile olur (alan ve alttaki satırlar kaymaz). Kural alan özniteliklerindedir (required, minLength, maxLength).
- `.formgrid` `repeat(auto-fit, minmax(220px, 1fr))`, aralık 12/16; tam satır `full`. Tek satır ekleme formu `.formgrid--inline` (alan · alan · düğme, düğme alt hizada).
- `Check` = onay kutusu + etiket + açıklama tek blok; genel girdi kuralından (tam genişlik) muaf.
- `.formactions` sağa yaslı düğme grubu (Vazgeç hayalet, sonra birincil); solunda `formactions__start` (onay kutusu ya da durum notu).
- Açılır ikincil form (parola) `details.disclosure`: satır biçimli özet + dönen ok.

---

## 4. Dilim 4: Hatlar (`#/lines`, `components/lines/`)

**Aşama 2'de yapılanlar (dokunma, yalnız aşağıdaki değişiklikleri uygula):** 3 üst kart (Bağlı hat KPI, Yanıt bekleyen KPI + en uzun `Wait`, Yeni hat aç formu), araç çubuğu (Tümü/Bağlı/Dikkat, arama, Tablo/Kart kalıcı), tablo (Hat, Durum, Bekleyen, Bugün gön./alın., Son görülme, Eylem), QR satırı, kart görünümü, Entegrasyon bölümünde Zoho kartı.

**Dilim 4 değişiklikleri:**

1. **Sahip bağlantısı (ayrım kuralı):** "Hat" hücresinin ikinci satırı `Sahibi: <a className="link" href="#/users">Ad</a>`. `userId === null` → "Ortak hat" (`cell-sub`, soluk), bağlantı yok. Kartta `h2` aynı metni taşır.
2. **"Son görülme" sütunu Hatlar'dan kalkar** (kişi bilgisidir, Kullanıcılar'da durur). Kartta da kalkar.
3. **"Bugün gön./alın."** Hatlar'da kalır (veri hat kapsamlıdır: `activity.ts` hattın tüm mesajlarını sayar, telefondan gönderilenler dahil). Başlığa `title="Telefondan gönderilenler dahil"` eklenir.
4. **Günlük gönderim çubuğu:** dilim 4a ucu (§9-4) onaylanıp yazılmadan **çizilmez**, sütun ve yer tutucu yok. Uç gelince: tabloda "Son 24 sa. gönderim" sütunu (Durum'dan sonra; çubuk etiketi "Son 24 sa. panelden gönderim", ADR-019 §5: kayan 24 saat, yalnız panel gönderimi; ürün sahibi onayı 2026-12-11), `BarRow` (§3.11) değer "62 / 100", ton: <%80 neutral, %80–99 caution, %100 danger + `alert` ikonu + "Sınırda" metni. Kartta aynı çubuk Durum altında. Veri yalnız uçtan; `sentToday` ile hesaplanmaz.
5. **Kopukluk:** `api.gaps(lineId)` mevcut uçtur. Yalnız kart görünümünde ve tabloda QR satırı gibi açılan "Ayrıntı" satırında gösterilir (tablo yüklenirken N istek atılmaz): son 3 aralık, "11 Ara 10:20 – 10:45 · hat" biçiminde, `to === null` → "sürüyor" + `warn` rozet. Ayrıntı satırı satırdaki "Ayrıntı" (`icon="chevron"`, `aria-expanded`) düğmesiyle açılır; aynı anda bir satır açık.
6. **Zoho kartı** dilim 6'da Ayarlar'a taşınır; dilim 4'te yerinde kalır.

**Durum listesi:**

| Durum | Görünüm |
| --- | --- |
| Hat yok | Tablo kartında boş durum "Henüz hat yok" + "Hat aç" (odak seçim kutusuna) |
| Süzgeç boş | "Bu süzgeçle hat yok" + "Süzgeci temizle" |
| Kullanıcı listesi alınamadı | Yeni hat kartında uyarı metni + "Yeniden dene" |
| Tüm kullanıcıların hattı var | Yeni hat kartında "Tüm kullanıcıların hattı var. Kullanıcılar" bağlantısı |
| QR bekleniyor | QR satırı kendiliğinden açık; 5 sn'de yenilenir; görsel hatasında "QR alınamadı" + "Yeniden dene" |
| İşlem başarısız | `inlinealert` "İşlem yapılamadı." |
| Kopukluk alınamadı | Ayrıntı satırında "Kopukluk bilgisi alınamadı." + Yeniden dene |
| Çevrimdışı | `page--stale`, Bağla/Kes/Hat aç `disabled` |
| ≤760 | Kart görünümü zorunlu, segmented gizli |

**K45 eki (2026-12-11, Hatlar berraklığı):**

- Sayfa başında `HelpCard` (`components/ui/HelpCard.tsx`, `details.disclosure`, varsayılan kapalı): hat nedir, kaç hat açılır (canlı sayılar), QR adımları, gönderim sınırı (`sender.ts` `LIMITS`'ten), durumlar (`LINE_STATUS_HELP`), Kes ile Kaldır farkı.
- **Yeni hat aç** kartı gizlenmez: sınıra ulaşıldıysa alanlar `disabled`, neden `#newline-note`'ta (`aria-describedby`, 2 satır sabit yükseklik). "Tüm kullanıcıların hattı var" satırı bu nota taşındı.
- **Kaldır** (`btn--danger btn--sm`; tabloda eylem sütunu taşmasın diye Ayrıntı satırının sonunda, kart görünümünde eylemlerde): `ConfirmDialog` "Ne olacak / Ne olmayacak" listeleriyle. Ana hat (kullanıcısız) için düğme `disabled` ve gizli neden metni taşır. Sonuç `PageNotices` ile (başarı `status`, hata `alert`); oturum kapatılamadıysa uyarı tonunda "telefondan Bağlı cihazlar'dan kaldırın".
- **Kaldırılan hatlar** kartı: yalnız sohbeti olan arşivlenmiş hatlar, ad + kaldırılma günü + sohbet sayısı. Kaldırılan hattın sohbetleri yalnız yöneticiye görünür (ADR-021).
- Bağla, Kes, Kaldır ve hat açma sonuçları açık metinle bildirilir; geri bildirim `PageNotices`/`FormStatus` (CLS yok).

**`ConfirmDialog` sapması (§3.1):** Kaldır onayı `window.confirm` yerine yerel `<dialog>` kullanır (`components/ui/ConfirmDialog.tsx`), çünkü "ne olacak / ne olmayacak" listesi ve sunucu hatası tarayıcı onayında gösterilemez. Odak tuzağı ve Esc tarayıcının `showModal()` davranışıdır; kapanınca odak açan düğmeye döner. Satır içi stil yok (CSP). Askıya alma ve Kes `window.confirm` ile kalır. Ayrıntı: ADR-017 notu.

---

## 5. Dilim 5: Takip + Kullanıcılar

### 5.1 Takip (`#/follow`) — aşama 2'de yapıldı

4 KPI (Yanıt bekleyen, 1 saati geçen, En uzun bekleme, Bağlı hat), `split` (Yanıt bekleyenler 2fr + Hatlar 1fr), Kullanıcılar kartı (hata/boş ayrı), İşletme kartı. Dilim 5 değişiklikleri:

1. Takip panodur; Hatlar/Kullanıcılar ayrım kuralının istisnasıdır ama **eylem içermez**, yalnız bağlantı: Kullanıcılar kartındaki kişi adı `#/users`'a, Hatlar kartındaki çip gelen kutusu süzgecine gider (mevcut).
2. Kullanıcılar kartı en çok 8 satır (en uzun bekleyen önde, `sortActivity`); fazlası için kart başlığında "Tümü" bağlantısı (`#/users`).
3. İşletme kartı dilim 6'da Ayarlar'a taşınınca Takip'ten kalkar; o zamana kadar yerinde.

### 5.2 Kullanıcılar (`#/users`, `components/users/UsersPage.tsx`)

Veri: `api.users()` + `useActivity(state)`; eylemler mevcut uçlar (`createUser`, `updateUser`, `suspendUser`, `enableUser`, `resetPassword`).

**Yerleşim:**

1. Gizli `h1` "Kullanıcılar"; görünür `page__head` kalkar.
2. **KPI (`stats stats--3`):** Etkin kullanıcı (`users`), Askıda (`pause`, >0 ise neutral kalır), Yanıt bekleyen (toplam `waitingChats`, `clock`; en uzun `Wait compact` `extra`).
3. **Araç çubuğu:** hap süzgeç Tümü / Yönetici / Danışman / Askıda (sayılı); arama "Ad veya e-posta ara" (Türkçe küçük harf, saf fonksiyon `domain/users.ts` `filterUsers` + test); sağda `btn btn--primary` "Kullanıcı ekle" (`icon="plus"`) → aşağıdaki form kartını açar ve ilk alana odaklanır.
4. **Tek seferlik parola kartı** (mevcut `.secret`, `role="alert"`) araç çubuğunun altında kalır.
5. **Tablo kartı** "Kullanıcılar" / alt başlık "En uzun bekleyen önde":

| Sütun | İçerik |
| --- | --- |
| Kişi | `avatar--sm` baş harf + ad (`link` değil) + `cell-sub` e-posta |
| Rol | `Badge neutral` "Yönetici" / "Danışman" (ikon `shield` / `users`) |
| Durum | Etkin → `ok/check` "Etkin"; askıda → `neutral/pause` "Askıda" |
| Hattı | `linepill` + `LineStatus`; çip `#/lines` bağlantısı; hat yoksa "—" |
| Son giriş / Son görülme | `ago(...)`, iki satır (`cell-sub` ikinci) |
| Açık / Bekleyen (`num`) | `openChats / waitingChats` |
| En uzun bekleme | `Wait` ya da "—" |
| İlk yanıt (7 g) (`num`) | `shortDuration(avgFirstResponseSec)` ya da "—" |
| Eylem (`act`) | "Düzenle" `btn--sm` + "Diğer" `iconbtn` (`icon="more"`, `aria-label="Uydurma Kişi 1 için diğer eylemler"`) açılır menü (§3.13): Sohbetlerini aç, Sahip olduğu sohbetler, Parola sıfırla, Askıya al / Etkinleştir (`link--danger`, `confirm`) |

"Bugün gön./alın." Kullanıcılar'da **yok** (hat kapsamlı veri, Hatlar'da). Kendi satırında "Askıya al" çizilmez.

6. **Düzenle / Ekle formları:** tablo kartının üstünde `.card.inlineform`, aynı anda biri açık; Esc ve "Vazgeç" kapatır, odak açan düğmeye döner.
7. "Parolam" (`ChangePassword`) dilim 6'da Ayarlar'a taşınır; dilim 5'te sayfa sonunda kalır.

**K45 eki (2026-12-11, Kullanıcılar berraklığı):** sayfa başında `HelpCard` (roller, ekleme adımları, hat ataması, askıya alma / etkinleştirme / parola sıfırlama ne yapar); tablo başlıklarında `title` ipucu (`USER_COLUMNS`); boş durumda "Kullanıcı ekle" düğmesi; askıya alma, etkinleştirme ve sıfırlama onay ve başarı metinleri sonucu açıkça söyler.

**Durum listesi:** kullanıcı listesi yükleniyor (5 iskelet satır) · alınamadı (alert boş durum + Yeniden dene) · etkinlik alınamadı (tablo çizilir, etkinlik sütunları "—", kart başlığında `warn` rozet "Etkinlik alınamadı") · süzgeç boş · işlem hatası (`inlinealert`) · çevrimdışı (`page--stale`, eylemler `disabled`).

---

## 6. Dilim 6: Ayarlar (`#/settings`)

Rota eklenir: `lib/route.ts` `View`'a `"settings"`, `parseHash` + test; `nav.ts` `NAV`'a `{ view: "settings", icon: "more", label: "Ayarlar" }` (Kullanıcılar'dan sonra). Yalnız yönetici. Danışman kendi parolasını `MyLine`'da değiştirmeye devam eder.

**Yerleşim:** `.page` içinde iki sütun: solda 220px yapışkan bölüm kartı (dilim 9: ikonlu, son gidilen bölüm `aria-current="location"` ile vurgulu; `<nav aria-label="Ayarlar bölümleri">`, bağlantı listesi, tıklayınca bölüme `scrollIntoView` + başlığa odak; hash değişmez), sağda en çok 880px tek sütun kartlar. ≤1199 bölüm listesi kalkar, kartlar alt alta. Sekme (§3.7) **kullanılmaz** (bölümler birbirini dışlamaz).

| Bölüm (`h2`, kart) | İçerik ve uç |
| --- | --- |
| Hesap | `ChangePassword` (Kullanıcılar'dan taşınır) |
| Zoho bağlantısı | `ZohoCard` (Hatlar'dan taşınır; Hatlar'daki Entegrasyon bölümü silinir) |
| Hazır yanıtlar | Liste: başlık + gövdenin ilk satırı (`cell-clip`) + `Badge neutral` "Ortak"/"Kişisel" + "Sil" (`btn--sm btn--danger`, confirm). Altında ekleme formu: Başlık, Metin (textarea), "Ekibe açık" onay kutusu, "Ekle". Uç: `canned`, `createCanned`, `deleteCanned`. **Düzenleme ucu yok** → düzenle düğmesi çizilmez. |
| Etiketler | Liste: `tagchip` + "Arşivle". Ekleme: ad + renk seçimi (mevcut `TagsSection` renk listesi) + "Ekle". Uç: `tags`, `createTag`, `archiveTag`. Yeniden adlandırma yok. |
| İşletme | `OpsPanel` (Takip'ten taşınır). Kapatma şeridindeki "İşletme'ye git" bağlantısı `#/settings`'e döner ve İşletme bölümüne kaydırır. |
| Kısayollar | Tek tuş kısayolları anahtarı (`shortcutsOn` / `setShortcutsOn`, `ShortcutHelp` ile aynı) + "Kısayol listesini göster" (yardım penceresini açar) |
| Bilgi (salt okunur) | `dl`: Bekleme eşikleri "15 dk dikkat, 60 dk kritik" (`WARN_MINUTES`, `CRITICAL_MINUTES` import); Sahip eşitleme aralığı (`ops.ownerSync.intervalSec`, yoksa "—"). **Gönderim sınırları satırı dilim 4a ucu gelmeden yazılmaz.** Eşikler düzenlenemez. |

**Durumlar:** her kart kendi yükleniyor (iskelet 3 satır) / alınamadı (`EmptyState compact alert` + Yeniden dene) / boş ("Henüz hazır yanıt yok", "Henüz etiket yok") durumunu taşır; bir kartın hatası diğerlerini engellemez. Çevrimdışı: tüm ekle/sil `disabled`.

---

## 7. Dilim 7: Raporlar (`#/reports`)

Rota: `View`'a `"reports"`, `NAV`'a `{ view: "reports", icon: "chart", label: "Raporlar" }` (Kullanıcılar'dan sonra, Ayarlar'dan önce). Yalnız yönetici.

**7.1 Mevcut veriyle (yeni uç yok, dilim 7'de yazılır).** Hesaplar `domain/reports.ts` saf fonksiyonları + test; girdi `state.chats`, `state.lines`, `useActivity` satırları.

| Kart | Gösterim | Hesap |
| --- | --- | --- |
| KPI ×4 | Yanıt bekleyen · 1 saati geçen · Okunmamış sohbet · Ort. ilk yanıt (7 g, etkin danışmanların `avgFirstResponseSec` ortalaması; hiç yoksa "—") | `waitingChats`, `waitLevel`, `unread > 0` |
| Bekleme dağılımı | 3 `BarRow`: "<15 dk" neutral, "15–60 dk" caution, "60 dk+" danger; değer "4 sohbet"; çubuk payı = kova / toplam bekleyen | `waitLevel` |
| Hat başına | Tablo kartı: Hat (çip), Durum, Bekleyen (`num`), Okunmamış (`num`), Bekleyen payı `BarRow` (en büyük hat = 100) | `lineSummaries` + unread |
| Kullanıcı kıyası (bugün) | Tablo kartı: Kişi, Hattı, Bugün gön./alın. (hat kapsamlı olduğu `cell-sub` ile yazılır: "hattın tüm mesajları"), Bekleyen, İlk yanıt (7 g) | `useActivity` |

Üstte `p.muted` tek cümle: "Raporlar anlık durumu gösterir; geçmiş dönem kıyası yoktur."

**7.2 Yeni uç gerektirenler (dilim 7a, §9-5 onayı gelmeden çizilmez, yer tutucu yok):** günlük mesaj hacmi 7/30 gün (`BarRow` dikey değil, gün başına yatay satır listesi), ilk yanıt süresi dağılımı. SLA uyum yüzdesi ve haftalık eğilim **kapsam dışı** (geçmiş veri yok).

**Durumlar:** sohbet yok → her kartta "Henüz sohbet yok"; etkinlik alınamadı → kullanıcı kıyası kartında alert boş durum + Yeniden dene, diğer kartlar çizilir; çevrimdışı → `page--stale`.

---

## 8. Dilim 8: Cila

1. **Erişilebilirlik denetimi:** her sayfada axe 0 ihlal, Lighthouse a11y ≥ 95; tam klavye akışı (Tab sırası, J/K, Ctrl/⌘K, Esc, süzgeç penceresi odak dönüşü, çekmece sekmeleri, QR satırı `aria-expanded`); %200 yakınlaştırmada yatay kaydırma yalnız tablo kartı içinde.
2. **Hareket:** `prefers-reduced-motion` açıkken hiçbir animasyonun kalmadığı elle doğrulanır (iskelet nabzı, `view-enter`, `drawer-enter`, `pop-enter`).
3. **Performans:** sunucu `assets/*.js` sunmaya başlayınca `IZGI_SPLIT=1` varsayılan yapılır (`vite.config.ts` notu); ana paket hedefi gzip ≤ 85 kB, ek parçalar toplamı ≤ 15 kB. Bugün tek paket gzip 98.17 kB (aşama 2 sonu): bölme olmadan hedefe inilmez, PR'da ölçüm tablosu verilir.
4. **Danışman `MyLine`:** login kartı görünümünden `.page` iskeletine geçer: gizli `h1` "Hattım"; KPI ×2 (Hat durumu = `LineStatus` değer olarak; Yanıt bekleyen = kendi hattının `waitingChats` sayısı yalnız `state` bunu veriyorsa — A1 gereği içerik ucu açılmaz, **doğrulanacak**); "Parolam" kartı; "Çıkış". Mesaj içeriği gösterilmez.
5. **Kısayol ayarı** dilim 6'da Ayarlar'a girer; dilim 8'de yardım penceresiyle tutarlılık kontrol edilir.
6. **Görsel tutarlılık taraması:** eski sabit boşluklar (10/14 px) `--space-*` ölçeğine; kalan `.badge--bad` kullanımları `warn` tonuna; kullanılmayan sınıflar silinir (PR'da eski → yeni tablo).

---

## 9. Açık noktalar (doğrulanacak / onay gerekir)

| # | Konu | Durum | Etkisi |
| --- | --- | --- | --- |
| 1 | **Mesaj yükleniyor sinyali** | `use-live-state.ts` sohbet değişince mesajları `[]` yapar, sohbet başına yükleniyor bayrağı yok; `count > 0 && messages.length === 0` saklama yüzünden güvenilir değil. **Doğrulanacak** (istemci tarafı bayrak mı, uç alanı mı). | Tuval iskeleti çizilmez. |
| 2 | **QR süresi dolunca durum** | `/api/lines/:id/qr` QR yoksa 404; zaman aşımından sonra WAHA'nın bildirdiği durum dış davranış. **Doğrulanacak** (WAHA belgesi/deneme hesabı). | Arayüz yalnız görsel hatasında "QR alınamadı" + Yeniden dene gösterir. |
| 3 | **`sentToday` kapsamı** | Hattın tüm giden mesajları (telefondan gönderilenler dahil). Panelden gönderilen sayısı ayrı yok. **Doğrulandı**; ayrı sayım gerekiyorsa uç kararı gerekir. | Gönderim sınırı çubuğu bu sayıyla çizilmez; sütun "telefondan dahil" notuyla. |
| 4 | **Dilim 4a: salt okunur gönderim sınırı ucu** (`sender.ts` `LIMITS` + sayaçlar) | **ONAYLANDI (2026-12-11, K41, ADR-019, PR #57).** | Hatlar gönderim çubuğu ve Ayarlar "gönderim sınırları" satırı çizilmez. |
| 5 | **Dilim 7a: `/api/reports/*`** (yalnız sayım, mesaj metni okunmaz, yönetici dışına 403) | **ONAYLANDI (2026-12-11, K42, ADR-020, PR #56).** Migration gerekmedi. | 7.2 kartları çizilmez. |
| 6 | **Danışman MyLine içeriği (A1)** | **KARAR (2026-12-11, K43, ADR-021):** MyLine içeriksiz özet (hat durumu, kendi bekleyen sayısı, parola, çıkış); içerik yalnız Gelen kutusunda. | §8-4. |
| 7 | **Şirket ana hatları** | Arayüz kullanıcısız hattı "Ortak hat" gösterir. **KARAR (K43):** hattı olmayan sohbeti yalnız yönetici görür. | §4-1. |
| 8 | **İşaret (Mark) son çizimi** | **KARAR (2026-12-11):** mevcut işaret kalır. | Yok. |
| 9 | **Hatlar sınır verisi hatası** | **ONAYLANDI (2026-12-11):** uç alınamazsa hücrede "—" + sayfada tek uyarı "Gönderim sınırı bilgisi alınamadı." + Yeniden dene; hat uçta yoksa "—"; sınır verisi 30 sn'de bir yenilenir. | Dilim 4. |
| 10 | **Kopukluk etiketleri** | **ONAYLANDI (2026-12-11):** tür etiketleri "hat" / "panel"; boş durum "Kayıtlı kopukluk yok."; "Sürüyor" uyarı rozeti. | Dilim 4. |

| 11 | **Kullanım kılavuzu** (`#/settings/kilavuz`, `components/guide/`) | **K45 (2026-12-11).** Statik JSX/CSS, iki rol de okur (danışmanda Ayarlar kapalı kalır, yalnız kılavuz açık), yazdırılabilir (kabuk gizlenir). Sayılar koddan alınır (`domain/guide.ts` testleri sunucu sabitleriyle karşılaştırır); kısayollar `ShortcutHelp` ile aynı kaynaktan (`shortcutGroups`). Ayarlar yan menüsünde ayraçla, ≤1199 px'te sayfa başında bağlantı; komut paletinde "Kullanım kılavuzu". | Yok. |

---

## 10. PR kontrol listesi (her dilim)

1. `npx --yes pnpm@12.25.1 typecheck`, `… exec eslint apps packages`, `… exec prettier --check apps docs`, `… test`, `… --filter @izgi/web build` geçer.
2. Build boyutu önce/sonra tablosu (app.css, app.js, gzip).
3. Yeni renk çifti varsa kontrast tablosu (metin ≥ 4.5, bileşen/grafik ≥ 3); hesap yöntemi: WCAG 2.x göreli parlaklık, saydam renk zeminle karıştırılarak.
4. `grep "style={" apps/web/src` boş; bileşen CSS'inde `var(--p-` yok (paletler hariç).
5. Değişen sınıflar için eski → yeni tablosu.
6. Elle: iki rol, boş/hata/yükleniyor/çevrimdışı, 1440/1199/760px, tam klavye, reduced-motion, %200 yakınlaştırma.
7. Veride olmayan bir şey çizildiyse PR'da gerekçesi; yoksa kaldırılır.
