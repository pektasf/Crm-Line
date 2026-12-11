# ADR-017: Tasarım sistemi ve belirteç mimarisi (`apps/web`)

Durum: ÖNERİLDİ (2026-12-11); aşama 2 revizyonu aşağıda (2026-12-11, PR #51). Dayanak: K39, `docs/devir/tasarim-plani.md` (§Tasarım dili, §CSS ve
kod yapısı), ADR-012. Kapsam: yalnız arayüz stili; sunucu, şema ve iş kuralı değişmez. Rapor uçları
ve veri saklama bu ADR'de değildir (dilim 7a'da ayrı ADR).

> **Not (2026-12-11, K46/K47):** Görsel kararlar kısmen ADR-022 ile yerine geçti: karar 6 (koyu ray, yeşil vurgu), aşama 2 karar 1 ve 4'ün renk kısmı (yeşil dolu hap, yeşil giden balon), dilim 9 karar 4'ün ray renkleri. Güncel değerler `docs/design/tasarim-dili-v3.md`. Belirteç mimarisi ve diğer kurallar yürürlükte.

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
   (`--radius-sm/md/lg/xl` = 6/8/12/16, `--radius-pill`; aşama 2'de 10/14'ten değişti), z-index (`--z-raised…--z-toast`), hareket
   (`--dur-fast` 120 ms, `--dur` 200 ms, `--dur-slow` 240 ms, `--ease`
   `cubic-bezier(0.16,1,0.3,1)`), yazı (`--fs-xs/sm/ui/md/lg/xl/2xl` = 11/12.5/13/14/16/20/24,
   sistem yazı tipi; aşama 2'de `--fs-ui` eklendi, `--fs-2xl` 28 → 24).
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

## Aşama 2 revizyonu (2026-12-11, referans uyumu)

Dayanak: `docs/devir/tasarim-asama1.md` (9 madde, ürün sahibi adına koordinatör onayı), uygulama ve
ölçümler `docs/devir/tasarim-asama2-notlar.md`, uygulayıcı sözleşmesi
`docs/design/tasarim-sozlesmesi.md`. Belirteç mimarisi (üç katman, ölçekler, kaskad) değişmedi;
görsel kararlar değişti.

### Karar

1. **Rail etkin öğesi:** sol mint şerit (`--rail-indicator`, `::before`) yerine **dolu hap**
   (`--rail-active-bg` `#2b7a50`, beyaz metin). Marka karosu (`--rail-brand-bg`), rail rozetleri
   (okunmamış nötr, bekleyen amber, hat uyarısı pas) ve altta kullanıcı bloğu eklendi.
2. **Üst çubuk 52px** (48'den), sayfalarda görünür başlık yok; erişilebilir ad için gizli `h1`.
3. **Sohbet listesi satırı avatarsız ve sabit yükseklikte:** varsayılan **Sıkı 86px** (tek satır
   önizleme), seçenek **Rahat 104px** (iki satır); tercih `localStorage` `izgi.list.density`.
   Durum/sahip/etiket süzgeci **süzgeç penceresinde**, etkin süzgeçler kaldırılabilir çip olarak
   listede; hat seçici liste başında yalnız ikonlu düğme.
4. **Giden mesaj balonu dolu vurgu** (`--bubble-out-*`, beyaz metin); tuval sütunu 768px; iç notlar
   mesajların arasında amber kart; "Gönderilemedi" balonun dışında metin + ikon.
5. **Çekmece 360px, iki sekme** (Özet / Kişi ve geçmiş, APG tab deseni); <1200px örtü.
6. **Sayfa bileşenleri:** KPI kartı (88px, ikon karosu), tablo kartı (`datatable`: büyük harf 36px
   başlık, sayılar sağa), hat durumu rozeti (`LineStatus`, `lineStatusTone`), hap süzgeç sekmeleri,
   segmented anahtar, araç çubuğu. Kart üstü renk şeridi kaldırıldı.
7. **Yeni anlamsal belirteçler:** `--border-input`, `--info-bg`, `--caution-solid`/`--on-caution`,
   `--on-accent-soft`, `--on-ink`, `--shadow-xs/md/lg`; `--muted` `#6b7280` → `#5b6270`.
8. Dilim 4a (gönderim sınırı ucu) bu revizyona **girmedi**; uç için ayrı architect ADR'si ve onay.

### Neden

- Ürün sahibi kararı referans tasarıma (Vesta OS) yaklaşmaktı; dolu hap ve dolu balon referansın en
  belirgin iki öğesi ve etkin durumu şeritten daha güçlü verir.
- Kontrast: eski `--muted` seçili/hover zeminde 4.5 altındaydı (4.15/4.10); yeni değer her
  zeminde ≥ 5.20. Dolu hap beyaz metin 5.25, rail zemine karşı 3.53 (bileşen).
- Avatarsız sabit satır, aynı ekrana daha çok sohbet sığdırır; sabit yükseklik
  `content-visibility` ve iskeletin aynı ölçüyü kullanmasını sağlar (86px'de 60px'e göre önizleme
  ve rozet satırı sığar). Süzgeç penceresi, liste başını iki satırdan bire indirir.
- İç notun tuvalde mesaj akışında görünmesi, "kim ne zaman ne not etti" sorusunu bağlamında
  cevaplar; amber/yeşil ayrımı giden ile iç notu bir bakışta ayırır (renk + kilit ikonu + metin).

### Alternatifler

- **Mint şeridi korumak:** dilim 1 kararıydı; referanstan uzak, etkin öğe dar rail'de zayıf.
  Reddedildi.
- **Avatarlı 60/72px satır:** baş harf avatarı bilgi taşımıyor (gerçek fotoğraf yok); önizleme
  kesiliyordu. Reddedildi; Rahat seçeneği iki satır önizleme ihtiyacını karşılar.
- **Satır içi süzgeç seçimleri (eski `list__filters`):** dar listede iki satır yer kaplıyordu.
  Süzgeç penceresi + çip tercih edildi.
- **Çerçeveli (dolu olmayan) giden balon:** okunurluğu iyi ama giden/gelen ayrımı zayıf;
  referansla uyumsuz.
- **Çekmecede tek uzun sütun:** Zoho, etiket, not, telefon ve geçmiş bir arada kaydırma gerektiriyordu;
  iki sekmeye ayrıldı.

### Riskler

- **Görsel gerileme:** otomatik ekran görüntüsü testi yok; aşama 2'de geçici düzenek + Edge headless
  ekran görüntüsüyle elle kontrol edildi. Klavye ve ekran okuyucuyla uçtan uca deneme yapılmadı
  (dilim 8 kontrol listesi).
- **Paket boyutu:** app.js gzip 93.88 → 98.17 kB, app.css gzip 7.35 → 9.60 kB; plan hedefi
  (≤ 85 kB) rota bölmesi (`IZGI_SPLIT=1`) sunucu desteği gelmeden tutmaz.
- **Sınıf adı değişiklikleri** (`.linetag` → `.linepill`, `.stat` → `.kpi`, `.qr` → `.qrpanel`,
  `.list__filters` → `.filtermenu`/`.fchips` vb.): eşleme tablosu aşama 2 notlarında; eski adı
  arayan başka dal çakışabilir.
- **Açık veri soruları** (sözleşme §9): mesaj yükleniyor sinyali yok (tuval iskeleti çizilmedi),
  QR süresi dolunca WAHA durumu doğrulanacak, `sentToday` telefondan gönderilenleri de sayar
  (gönderim sınırı için kullanılamaz), dilim 4a ve 7a uçları ADR + onay bekler.
- **`--caution-strong` grafik dolgusu** olarak sınırda (3.09); grafiklerde `--caution` kullanılır.

## Dilim 9 revizyonu: tasarım dili v2 (2026-12-11, `feat/tasarim-9-tasarim-dili`)

Dayanak: ürün sahibi geri bildirimi (2026-12-11): (A) rail, ikon ve animasyonlar referansa göre çok
sert; (B) sayfa içleri düz/ham, tutarlı bir tasarım dili yok (Ayarlar örneği: hizasız form, tam
genişlik koyu "Yeniden bağlan", zayıf başlık hiyerarşisi, düz metin bölüm listesi, büyük soluk boş
durum; Zoho kartında "Bağlı" rozeti ile "Zoho kapalı: deneme hesabı doğrulanamadı" bandı çelişkili).
Plan ve katalog: `docs/design/tasarim-dili-v2.md`; ölçümler: `docs/devir/tasarim-dilim9-notlar.md`.
Belirteç mimarisi (üç katman, kaskad) değişmedi.

### Karar

1. **Hareket belirteçleri:** `--ease` artık `--ease-out` `cubic-bezier(0.22,0.61,0.36,1)`'e bağlı;
   açılma/daralma için `--ease-in-out` `cubic-bezier(0.4,0,0.2,1)`; süreler 140/200/280 ms.
2. **Durum katmanı:** düğme, ikon düğmesi, rail öğesi ve Ayarlar bölüm bağlantısında üzerine gelme
   ve etkin zemin bir `::before/::after` katmanında; yalnız `opacity` canlanır. Basınca
   `scale(.98)`.
3. **İkon:** çizgi kalınlığı CSS belirtecinden (`--icon-stroke` 1.6, küçükte 1.85); köşeli ikonlar
   yuvarlatıldı (gelen kutusu, not, dişli, ızgara, QR). Yeni ikon yok; işaret değişmedi.
4. **Rail:** öğe ölçüleri belirteçte (`--rail-item-*`, `--rail-icon`), etkin hap yumuşak gölgeli,
   rozet hap biçimli; renkler ve kontrast değişmedi.
5. **Bileşen kataloğu:** kart (`--shadow-card`), SectionHeader (`cardhead__icon/__title/__actions`),
   `cardbody`/`cardsection`, `Field`/`Check`/`formgrid`/`formactions` (`components/ui/Field.tsx`),
   düğme ölçeği (`--ghost`, `--lg`, `--block`), `statuslist`, `disclosure`, yatay kart içi boş
   durum, çok satırlı bant. Satır içi doğrulama yalnız CSS (`:user-invalid`).
6. **Zoho ayrımı (yalnız görünüm):** kartta iki satır: "Bağlantı (OAuth)" (`zohoStatus`) ve
   "Zoho'ya yazma" (`state.zohoNote` + kapatma anahtarı, saf `zohoWriteGate`). Bant notu saf
   `zohoNotice` ile başlık alır ("Zoho'ya yazma kapalı: …" + "Zoho bağlantısı (OAuth) bundan
   ayrıdır."). Sunucu metni ve davranışı değişmedi; not yoksa "Engel bildirilmedi" yazılır (açık
   olduğu iddia edilmez).

### Neden

- Eski eğri (expo-out) sürenin ilk çeyreğinde yolun ~%90'ını alıyordu; rail ve açılır öğeler
  "zıplıyordu". Renk değişimleri geçişsizdi (anında). Durum katmanı, kuralı (yalnız
  transform/opacity) bozmadan yumuşak üzerine gelme verir ve bileşenlerin kendi renklerini korur.
- Ayarlar'daki dağınıklığın kök nedenleri CSS'ti: genel `input { width: 100% }` kuralı onay
  kutusunu da tam genişliğe çekiyordu ("Ekibe açık" uzakta); `.inlineform` flex-wrap etiketleri
  farklı yüksekliğe düşürüyordu; `.linecard__actions .btn:first-child { flex: 1 }` Zoho kartında
  "Yeniden bağlan"ı tam genişlik yapıyordu. Izgara + eylem satırı bunları kalıcı çözer.
- Zoho'da iki ayrı durum (izin alındı / deneme hesabı doğrulandı) tek rozet + genel bantla
  gösteriliyordu; ürün sahibi çelişki gördü.

### Alternatifler

- **Renk/zemin geçişi (`transition: background-color`):** daha az CSS, ama sözleşmenin "yalnız
  transform/opacity" kuralına aykırı ve her bileşende ayrı yazılırdı. Reddedildi.
- **Yeni ikon seti (ör. hazır kütüphane):** bağımlılık ve ürün sahibi onayı ister; mevcut set
  yumuşatıldı.
- **Zoho bandını gizlemek / sunucu metnini değiştirmek:** davranış değişikliği; koordinatör ayrıca
  inceliyor. Yalnız etiketleme yapıldı.
- **Modal form:** sözleşme satır içi formu seçti; korundu.

### Riskler

- **Görsel doğrulama yapılmadı** (bu ortamda tarayıcı yok): değerler hesap ve kodla seçildi; ürün
  sahibi canlı panelde bakmalı. Özellikle rail etkin gölgesi, kart gölgesi ve yatay boş durum.
- **`:user-invalid` ve `:has()`** eski tarayıcılarda yoksa hata metni görünmez, onay kutulu etiket
  satır düzenine geçmez; işlev (doğrulama tarayıcıda, gönderim engeli) etkilenmez.
- **Paket boyutu:** app.css gzip ~+1.5 kB, app.js gzip ~+1.8 kB (notlarda tablo).
- **Durum katmanı** `position: relative; isolation: isolate` ekler; mutlak konumlu `.btn`/`.iconbtn`
  kullanan yeni bir kural yazılırsa çakışabilir (bugün yok).
- **"Engel bildirilmedi"** sunucu notuna dayanır; sunucu yazma kapısını not üretmeden kapatırsa
  (ör. koruma nesnesi yoksa) kart bunu bilemez: koordinatörün backend incelemesine bırakıldı.

## Düzeltme: kaymasız mesaj ve form tutarlılığı (2026-12-11, `fix/tasarim-kayma-ve-form`)

### Karar

1. **Canlı bölge hep DOM'da.** `role="status"`/`"alert"` öğesi koşulsuz çizilir, içeriği koşullu.
   Sınıf koşula göre `sr-only` ↔ görünür değişmez (eski Ayarlar/İşletme/parola deseni).
2. **`FormStatus`** (`components/ui/FormStatus.tsx`): form/kart sonu için bir satırlık ayrılmış yer;
   `status` ve `alert` aynı ızgara hücresinde. **`PageNotices`**: sayfa düzeyi işlem bildirimleri
   sayfa sonunda yapışık (`position: sticky`), akışı itmez (Hatlar, Kullanıcılar).
3. **`Field` yardım/hata aynı hücrede**, `display` yerine `visibility`; yer hep ayrılı.
4. **`BannerArea`**: üst bantlar ve sohbet listesi bağlantı uyarısı; yükseklik değişince kaydırılmış
   kaydırıcı aynı miktar kaydırılır (saf `anchoredScrollTop`, testli). `.page`
   `scrollbar-gutter: stable`.
5. **Form temel kuralları `base.css`'e:** tek satırlı alan ve seçim her yerde 36px; odak halkası
   `outline-offset: 1px`; `:disabled` gömük zemin + soluk metin (saydamlık yok); `[readonly]` gömük.
   Giriş ekranı `Field` kullanır.

### Neden

Koşullu mesaj ve bantlar sayfayı itiyordu: Ayarlar'da "Eklendi" notu formun altına satır ekliyor,
Hatlar/Kullanıcılar'da işlem hatası tablonun üstünde belirip tıklanan satırı aşağı kaydırıyordu;
`.field__error` `display` ile gelince alttaki alanlar zıplıyordu; bağlantı/Zoho bandı gelince
kaydırılmış içerik aşağı atlıyordu. Ayrıca koşullu bağlanan canlı bölgeler bazı ekran okuyucularda
ilk mesajı duyurmaz.

### Alternatifler

- **Toast (sağ alt, zaman aşımlı):** yeni bileşen + zamanlayıcı; hata mesajını kendiliğinden
  kaldırmak erişilebilirlikte sorunlu. Reddedildi; `PageNotices` kapat düğmeli ve kalıcı.
- **Her mesaja sabit yükseklik (örn. 2 satır):** kısa mesajda boşluk, uzunda taşma. Bir satır en
  az, uzun mesaj büyür (yalnız uzun hata metninde kayma kalır).
- **CSS `overflow-anchor`:** sohbet listesi ve sayfa kaydırıcısında çapa bant üstünde olmadığı için
  işe yaramaz; JS ile açık kaydırma seçildi.

### Riskler

- Görsel doğrulama ilk turda yapılmamıştı; ikinci turda yapıldı (aşağıda).
- `BannerArea` kaydırıcıları sınıf adıyla bulur (`.page, .list__rows, .thread__messages,
  .details__body`); yeni kaydırıcı eklenirse listeye eklenmeli.
- En alttaki kaydırıcıda bant kalkınca tarayıcı kırpması: ikinci turda birim testle güvenceye
  alındı.

### İkinci tur (aynı dal, açık maddeler)

- **Sayfa bildirimi:** yapışık alt şerit seçildi, toast reddedildi (zaman aşımlı kaybolma hata ve
  tek seferlik parola için erişilebilir değil). `bottom: 0`: Chrome yapışma sınırını kaydırıcı
  dolgusunun içinden ölçer; `bottom: 16px` bildirimi son satırın 16px üstüne itiyordu (ölçüldü).
  ≤760 px tam genişlik şerit, sayfa alt dolgusu şeride devredilir. Yapışık öğe akıştaki yerini
  koruduğu için "sabit şerit + eşit alt dolgu" JS'siz elde edilir.
- **`FormStatus` sabit yükseklik** (`16px × lines`, 1 ya da 2), line-clamp + `title`; tam metin
  DOM'da. Kart sonunda kartın alt dolgusunu devralır (`:has()` ile hesaplı dolgu, satır aralığı
  yok); negatif kenar boşluğu kullanılmaz.
- **`createBannerAnchor`** saf ve testli; kırpılmamış son kaydırma konumu kaydırma olayından
  tutulur (en alttayken bant kalkınca çift kaydırma olmaz).
- **Görsel doğrulama** yerel headless Chrome ile yapıldı (depo dışı düzenek, sahte `/api`, port
  açılmadı); ölçümler `docs/devir/tasarim-duzeltme-notlar.md`.
- **Risk:** kırpılan metnin tamamı dokunmatikte yalnız ekran okuyucuyla erişilir (`title`
  fareyle); `:has()` desteklemeyen tarayıcıda kart alt boşluğu 16px fazla olur (işlev
  etkilenmez).

## Not (2026-12-11, K45): `ConfirmDialog` ve yardım kartları

- **Sapma:** sözleşme §3.1 yıkıcı eylemde `window.confirm` der. Hat **Kaldır** onayı yerel `<dialog>` + `showModal()` kullanır (`components/ui/ConfirmDialog.tsx`): "Ne olacak / Ne olmayacak" listeleri ve sunucu hatası (`FormStatus`) tarayıcı onayında gösterilemez. Odak tuzağı ve Esc tarayıcıya bırakılır; kapanınca odak açan düğmeye döner; meşgulken düğmeler kilitlenir. Satır içi stil yoktur (CSP); renkler yalnız belirteç. Askıya alma ve Kes `window.confirm` ile kalır.
- **`HelpCard` / `HelpSection`:** mevcut `details.disclosure` deseninin kart biçimi (`styles/help.css`); varsayılan kapalı, CLS yok. Yardım simgesine disclosure'ın döndürme ve soluklaştırma kuralı uygulanmaz (daha özgül seçici).
- **Kılavuz sayfası** (`styles/guide.css`): yazdırmada kabuk (rail, üst çubuk, içindekiler) gizlenir, metin rengi `var(--text)`; ham renk yok.
- **Risk:** `<dialog>` eski tarayıcıda yoksa onay açılmaz (hedef tarayıcılar destekler); ekran okuyucu davranışı elle doğrulanmadı.
