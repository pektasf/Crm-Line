# ADR-017: Tasarım sistemi ve belirteç mimarisi (`apps/web`)

Durum: ÖNERİLDİ (2026-12-11). Dayanak: K39, `docs/devir/tasarim-plani.md` (§Tasarım dili, §CSS ve
kod yapısı), ADR-012. Kapsam: yalnız arayüz stili; sunucu, şema ve iş kuralı değişmez. Rapor uçları
ve veri saklama bu ADR'de değildir (dilim 7a'da ayrı ADR).

## Karar

1. **Belirteçler üç katmandır** (`apps/web/src/styles/tokens.css`):
   - **Ham** (`--p-*`): paletin kendisi (kum, mürekkep, yeşil, pas, amber, kırmızı, mavi).
     Yalnız `tokens.css` içinde kullanılır.
   - **Anlamsal** (`--bg`, `--surface`, `--text`, `--muted`, `--accent`, `--warn`, `--danger`,
     `--info`, `--on-accent`, `--on-warn`, `--on-danger`, `--status-ok/off`, `--tick-read`,
     `--focus`, `--focus-on-dark` …): bileşen CSS'i bunları kullanır. İleride tema (ör. koyu) yalnız
     bu katmanı yeniden tanımlar; bileşen dosyalarına dokunmaz. Bugün tema yoktur (açık tema).
   - **Bileşen** (`--rail-*`, `--topbar-h`): tek bileşene özgü, anlamsal veya ham katmana bağlanır.
2. **Ölçekler temadan bağımsızdır:** boşluk 4px ölçeği (`--space-1…12` = 4…48), yarıçap
   (`--radius-sm/md/lg` = 6/10/14, `--radius-pill`), z-index (`--z-raised…--z-toast`), hareket
   (`--dur-fast` 120 ms, `--dur` 200 ms, `--dur-slow` 240 ms, `--ease`
   `cubic-bezier(0.16,1,0.3,1)`), yazı (`--fs-xs…2xl` = 11/12.5/14/16/20/28, sistem yazı tipi).
3. **Bileşen CSS'inde ham renk yazılmaz.** İstisna: anlam taşıyan ayrı paletler (hat tonu
   `.line-tone-*`, etiket rengi `.tag--*`) kendi sınıflarında kalır.
4. **CSS yapısı:** `styles/index.css` tek giriş noktasıdır; `@import` sırası kaskadın parçasıdır
   ve eski tek dosyanın kural sırasını korur. Dar ekran kuralları (`styles/responsive.css`)
   bileşen dosyalarından sonra yüklenir; kabuk kendi dar ekran kuralını `shell.css` sonunda taşır.
5. **Hareket:** yalnız `transform` ve `opacity` canlandırılır; `prefers-reduced-motion: reduce`
   iken tüm geçiş ve animasyonlar genel kuralla kapanır.
6. **Görsel yön:** koyu obsidiyen yan menü (`--rail-bg #0E1512`) + açık içerik + koyu yeşil vurgu;
   İZGİ işareti (noktalı "İ" oyulmuş mesaj balonu) tek renk, satır içi SVG, `currentColor`.

## Neden

- Renk ve ölçünün tek yerde olması, sonraki dilimlerde (liste, composer, raporlar) tutarlılığı ve
  incelemeyi kolaylaştırır; tema hazırlığı bileşen dosyalarına yayılmaz.
- Tailwind ve UI kütüphanesi kullanılmaz (K39, ADR-012); CSS değişkenleri bağımlılıksız ve CSP ile
  uyumludur (satır içi stil, `data:` ve dış yazı tipi yok).

## Alternatifler

- **Tek katmanlı değişkenler (bugünkü hâl):** tema ve anlam ayrımı yok; koyu rail gibi bölgesel
  zeminlerde renklerin yeniden kullanılması zorlaşır.
- **Tailwind / CSS-in-JS / UI kütüphanesi:** K39 ve CSP nedeniyle reddedildi (çalışma zamanı stil
  enjeksiyonu `style-src` ister; ek bağımlılık).
- **Sass gibi ön işlemci:** derleme bağımlılığı ekler; değişkenler çalışma zamanında tema
  değiştiremez.

## Riskler

- **Kaskad sırası:** dosyalar bölündüğü için yeni `@import` yanlış yere eklenirse kural önceliği
  değişebilir. Azaltma: `index.css` başında not; bölmede derleme çıktısı eşdeğerliği ölçüldü
  (`docs/devir/tasarim-dilim1-notlar.md`).
- **Kullanılmayan belirteç:** ölçekler bugün kısmen kullanılıyor; app.css gzip ~1.4 kB büyüdü.
  Eski bileşenlerdeki sabit boşluklar (8/10/14 px) dilimler ilerledikçe ölçeğe taşınır; görsel fark
  doğabileceği için toplu değiştirilmedi.
- **İşaret taslaktır:** son çizim ürün sahibine sorulur (plan, "Mark").
- **Otomatik görsel gerileme testi yok** (DOM testi eklenmez, plan); kontrol elle ve ekran
  görüntüsüyle yapılır.

## Dilim 2 notu (2026-12-11, `feat/tasarim-2-liste`)

Ayrıntı ve ölçümler: `docs/devir/tasarim-dilim2-notlar.md`.

- **Rozet sistemi:** `components/ui/Badge.tsx` tonları `neutral`, `accent` (sayaç), `caution`
  (dikkat, amber), `danger` (kritik), `ok`/`bad` (eski durum rozetleri). Anlam her zaman renk + ikon +
  metin. Yeni anlamsal belirteç `--caution(-bg/-line)` (ham `--p-amber-50/200/800`); `--warn` (pas)
  bağlantı/hat uyarısı olarak kalır. Bekleme eşikleri tek kaynaktan (`wait-levels.ts`).
- **İskelet:** `components/ui/Skeleton.tsx`; genişlik sınıf ölçeğiyle (`.skel--w-*`), satır içi stil
  yok; nabız genel hareket azaltma kuralıyla durur. Belirteç `--skeleton`.
- **Liste satırı ölçüsü** `--chatrow-h` (60px): satır, iskelet ve `contain-intrinsic-size` aynı
  değeri kullanır.
- **Etkileşim kalıbı:** sohbet listesi `listbox`/`option` (seçim odağı izlemez, dolaşan tabindex);
  kısayol mantığı saf `domain/shortcuts.ts`. Tek tuş kısayolları `localStorage`
  `izgi.shortcuts.on` ile kapatılabilir (arayüz anahtarı dilim 3).
- **Kontrast kuralı:** `--muted` açık yeşil seçili zeminde (4.15) ve `--hover` zemininde (4.10) AA
  altında kalır; bu zeminlerde soluk metin `--text-2` kullanır. Soluk (eski) veri saydamlıkla değil
  gri tonla gösterilir.