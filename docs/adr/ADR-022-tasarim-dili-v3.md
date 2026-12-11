# ADR-022: Tasarım dili v3 (nötr yüzey, zinc-900 birincil, indigo vurgu, beyaz ray)

Durum: KABUL (uygulandı, 2026-12-11; ürün sahibi talimatı K46). Dayanak: K46 (ürün sahibi talimatı, 2026-12-11; görev talimatıyla iletildi, PR incelemesinde teyit edilir), `docs/devir/tasarim-v3-plan.md` (§A eşleme, §B belirteçler, §C dilimler, §D hat süzgeci, §E riskler, §F ADR önerisi), ADR-017 (tüm revizyonlar), ADR-012, ADR-021, K37, K38, K39, K44, K45. Kapsam: yalnız `apps/web` görünümü. Sunucu (`apps/sandbox`), `services/api.ts`, SSE (`/api/events`), veritabanı/migration ve `domain/` iş kuralları değişmez; `domain/` altına yalnız saf, testli görünüm hesabı eklenebilir (sözleşme §0.2). Sahte veri yok; referans dosyadaki kişi, numara, tutar ve metinler kullanılmaz.

## Bağlam

- K37 ("sıcak zemin, koyu yeşil") ve K39 ("koyu yan menü + açık içerik + yeşil vurgu") görsel yönü, ADR-017 karar 6 (koyu obsidiyen ray + koyu yeşil vurgu), aşama 2 revizyonu karar 1 (yeşil dolu hap) ve karar 4 (dolu vurgu balon), dilim 9 karar 4 (ray renkleri) ile koda geçti. ADR-012 "Tasarım dilimi 1" koyu kabuğu (216/64) tanımlar.
- Ürün sahibi 2026-12-11'de yeni bir görsel yön verdi (K46): nötr yüzey, zinc-900 birincil, indigo vurgu, beyaz ray. Bu, yukarıdaki kararların renk ve ölçü kısmıyla çelişir. ADR-017'ye bir revizyon daha eklemek yerine yeni karar olarak kayda geçer (plan §F).

## Karar

1. **Görsel yön.**
   - Yüzey nötrdür: ana çerçeve/sayfa gray-50 (`#f9fafb`, `--bg`), ikincil panel zinc-50 (`#fafafa`, yeni `--surface-2`: sohbet listesi, çekmece, tablo başlık satırı), ray, üst çubuk, tuval ve tablolar beyaz (`--surface`).
   - **Birincil** zinc-900 (`#18181b`, yeni `--primary`; üzerine gelme zinc-800 `--primary-hover`, üstünde beyaz `--on-primary`): birincil düğme, dolu haplar, giden balon.
   - **Vurgu** indigo-600 (`#4f46e5`, `--accent`; `--accent-hover` indigo-700, `--accent-weak` indigo-50, `--accent-line` indigo-200, `--focus` indigo-600): bağlantı, odak, etkin gösterge, seçim şeridi, okunmamış. Önceden tek olan `--accent` iki anlama bölünür (`--primary` dolu yüzey, `--accent` gösterge); her `var(--accent)` kullanımı dilim 1'de tek tek sınıflandırılır ve tablosu PR'a yazılır.
   - Kart gölgesi kaldırılır (`--shadow-card: none`, kutusuz ilke; ayrım ince kenarla). Açılır pencere ve palet gölgeleri (`--shadow-md/-lg`) kalır.
   - **Ölçüler:** beyaz ray açık 232px / daralmış 64px / ≤760px 56px; üst çubuk 52px; sohbet listesi 330px; çekmece 300px; tuval sütunu 672px; bölme başlığı 56px. Ham, anlamsal ve bileşen değerlerinin tamamı plan §B.1–B.4'tedir.
   - **Yerine geçen kararlar:** K37 ve K39'un "koyu ray + yeşil vurgu" (K37: "sıcak zemin, koyu yeşil") görsel yönü; ADR-017 karar 6; ADR-017 aşama 2 revizyonu karar 1 ve karar 4'ün **renk kısmı** (dolu hap ve dolu balon biçimi sürer, renkleri bu ADR'ye göre değişir); ADR-017 dilim 9 karar 4'ün **ray renkleri**; ADR-012 "Tasarım dilimi 1" kabuğunun renk ve ölçüleri. K37/K39'un görsel yön dışındaki kapsam kararları (ertelenen özellikler, "Müdahale et", ⌘K, J/K, mod çubuğu, rapor uçları) değişmez.
2. **ADR-017'nin yürürlükte kalanları:** üç katmanlı belirteç mimarisi (ham `--p-*` yalnız `tokens.css`, anlamsal, bileşen), bileşen CSS'inde ham renk yasağı (`.line-tone-*`, `.tag--*` istisnası), ölçekler (boşluk 4px ölçeği, yarıçap, z-index, yazı), `styles/index.css` kaskad sırası, hareket kuralı (yalnız `transform`/`opacity`; renk geçişi yok, üzerine gelme durum katmanıyla; `prefers-reduced-motion`), CSP kuralları (satır içi stil, `data:` ve dış yazı tipi yok), `FormStatus`/`PageNotices`/`BannerArea` kaymasız düzen, toast reddi, `ConfirmDialog` notu.
3. **Tailwind ve lucide-react KULLANILMAZ.** K46 ürün sahibi izniyle ihtiyaç halinde kütüphane eklenebilir (K39 yasağına istisna), ancak bu tasarım düz CSS belirteçleriyle aynen elde edildiği için ihtiyaç doğmadı. İkonlar `components/ui/Icon.tsx` satır içi SVG olarak kalır; gereken yeni ikon (ör. kenar çubuğu aç/kapa, göz) aynı dosyaya eklenir. İleride bir kütüphane gerekirse her biri sürüm, neden ve alternatifiyle karar kaydına istisna olarak yazılır; bu ADR hiçbir kütüphaneyi önceden onaylamaz.
4. **Hat süzgeci durumu yukarı alınır (plan §D).**
   - Tek kaynak `Panel` (`App.tsx`): yeni `state/use-line-filter.ts`, mevcut `sessionStorage` anahtarı `izgi-hat` (yeni anahtar yok; açık sekmeler bozulmaz). `Inbox` içindeki yerel `useState` kaldırılır (çift kaynak olmaz); `lineId` prop olarak iner.
   - Doğrulama saf fonksiyonda: `domain/line-filter.ts` `effectiveLine(id, lines, isAdmin)`: danışmanda her zaman "" (ADR-021: danışmanda hat süzgeci yok), `state.lines` içinde olmayan kimlik "" (arşivlenmiş hat dahil, K45). Testli.
   - Tüketiciler: ray seçicisi (yalnız yönetici), ≤760px'te liste başındaki seçici, üst çubuk kırıntı çipi (× ile temizlenir), Takip/radar "Hattı izle".
   - **"Hattı izle" yalnız listeyi süzer, sohbet açmaz.** Sohbet açmak okundu işareti (`POST /api/chats/:id/read`) ve audit `chat.open` üretir (K44); kullanıcının açık eylemi olmadan bu yan etki doğmaz.
   - Pencere olayıyla eşitleme reddedildi (tembel yüklenen sayfalarda yarış). Tarayıcı deposuna hasta adı veya mesaj metni yazılmaz.
5. **Kontrast (WCAG 2.x AA).** Referanstaki AA altı değerler plan §B.2 eşdeğerleriyle değişir; görünüm referanstan biraz koyu olur:
   - Dolu not düğmesi `--caution-solid` amber-700 `#b45309` (beyaz metin ~5.0); referanstaki amber-600 beyazla ~3.18'dir.
   - Soluk metin `--muted` `#6b6b73` (ara ton `--p-zinc-550`; beyaz ~5.4, zinc-50 ~5.1, zinc-100 ~4.8); zinc-400/zinc-500 soluk metin olarak kullanılmaz.
   - Girdi kenarı `--border-input` `#8b8b94` (ara ton `--p-zinc-450`; beyazda ~3.38, gray-50'de ~3.23, bileşen eşiği ≥3); referanstaki zinc-200/80 girdi kenarı alınmaz.
   - Rose yalnız durum noktasında (`--status-off` rose-500, nokta her zaman metinle birlikte); kritik metin ve rozet `--danger` (red-700) kalır. Çevrimiçi noktası emerald-500 tek başına kalmaz (metin veya `title` + `sr-only`).
   - Değerler `styles.test.ts` `CONTRAST_PAIRS` ile doğrulanır; yeni çiftler plan §C dilim 1'de listelidir. Referansın 10/14px dolguları (testle yasak) 8/12 veya 12/16'ya, 10px mono metinler 11px'e yuvarlanır.

### Kapsam dışı (gösterilmez; sunucuda veri veya uç yok)

Fırsat Panosu (pipeline), Kişiler/CRM dizini, Otomasyonlar, Departman (hap, sütun), hat devri ("başka temsilciye devret"; sahip Zoho'dan gelir, K20, K36-5), aşama ve tutar, AI özet ve AI taslak (K37'de ertelendi; mesaj metni dış servise gitmez, K40). Ayrıca referanstaki "50+ HAT" rozeti, rakam kısayolları (1–6; WCAG 2.1.4), toast, QR modalı ve renk geçişli animasyonlar alınmaz (plan §A). Bunlardan biri istenirse ayrı ürün sahibi kararı ve gerekiyorsa uç/ADR gerekir.

## Neden

- Ürün sahibi kararı (K46): panelin görünümü yeni tasarım dosyasına ve talimata göre yeniden biçimlenecek. Nötr yüzey ve tek vurgu rengi, kutusuz düzende bilgiyi renk gürültüsü olmadan öne çıkarır.
- `--primary`/`--accent` ayrımı, dolu yüzey (düğme, balon) ile göstergeyi (bağlantı, odak, seçim) ayrı yönetmeyi sağlar; tek `--accent` ile ikisi birlikte değişiyordu.
- Belirteç mimarisi (ADR-017) zaten tema değişimini anlamsal katmanda toplamak için kuruldu; bu değişiklik büyük ölçüde `tokens.css` ve ilgili bileşen CSS'inde kalır, `.tsx` ve iş kuralına sızmaz.
- Düz CSS, Tailwind'in verdiği görünümü bağımlılıksız, CSP uyumlu ve mevcut testlerle (ham renk yasağı, hareket kuralı, kontrast çiftleri) birlikte verir; kütüphane ihtiyacı doğmaz.
- Hat süzgecini tek kaynağa almak, ray, kırıntı, liste ve radarın aynı değeri göstermesinin tek güvenilir yoludur; saf doğrulama danışman kuralını (ADR-021) ve arşiv kuralını (K45) testle kilitler.

## Alternatifler

- **Tailwind'e (ve lucide-react'e) geçiş:** referans dosya Tailwind sınıflarıyla yazıldığı için birebir aktarım kolay olurdu. Reddedildi: yeni derleme bağımlılığı, mevcut üç katmanlı belirteç ve `styles.test.ts` güvencelerinin (ham renk yasağı, hareket, kontrast) yeniden kurulması, tüm bileşen sınıflarının yeniden yazılması; referansın `transition-colors` ve AA altı renkleri yine düzeltilmek zorunda. K46 kütüphaneye izin verir ama ihtiyaç doğmadı.
- **Yalnız renk değişimi (ölçü ve yerleşim aynı):** en az iş ve risk. Reddedildi: beyaz ray, 330/300/672 ölçüleri, rayda hat seçici ve 56px başlık talimatın parçasıdır; renk tek başına istenen görünümü vermez.
- **ADR-017'ye bir revizyon daha eklemek:** ADR-017 zaten dilim 2, aşama 2, dilim 9 ve düzeltme revizyonları taşıyor; K37/K39'un yerine geçen bir yön değişikliği o belgede okunaksız kalır ve hangi görsel kararın yürürlükte olduğu belirsizleşir. Reddedildi; mimari ADR-017'de, görsel yön ADR-022'de.
- **"Hattı izle"de referans gibi ilk sohbeti açmak:** reddedildi (okundu işareti ve `chat.open` audit yan etkisi, K44).

## Riskler (plan §E.1)

- **Karar çelişkisi:** K37/K39 ve `docs/devir/tasarim-plani.md` ("mavi vurgu alınmaz") yeşil/koyu ray diyor. K46 ile çözülür; ADR-017 ve ADR-012 başına not düşülmezse okuyucu eski yönü yürürlükte sanabilir (aşağıda "Yapılacak").
- **Kontrast:** referanstaki zinc-400 metin, zinc-200 girdi kenarı, amber-500/600 üstünde beyaz, rose-600/rose-50 rozet AA altındadır; karar 5 eşdeğerleri kullanılmazsa erişilebilirlik geriler. Değerler yaklaşık elle hesaplandı; kesin değer test çiftleriyle doğrulanır.
- **Toplu renk kayması:** yeşilden nötre geçiş her ekranı etkiler; `--accent` anlam bölünmesinde atlanan bir kural düğmeyi indigo bırakır. Dilim 1 ile 2a aynı sürümde birleşir (ray arada eski görünmesin).
- **Hareket:** referans her yerde `transition-colors` kullanır; bizde yalnız transform/opacity (test). Üzerine gelme durum katmanıyla verilir.
- **Ölçü yasağı:** 10/14px dolgu testle yasak; referans değerleri yuvarlanır, görünüm birebir olmaz.
- **Ray taşması ve CSP:** `.rail { overflow: hidden auto }` açılır hat seçicisini kırpar; koordinat satır içi stille verilemez, CSS konumu ve ray kaydırmasının iç listeye alınması gerekir. Daralmış rayda panel sağa açılır.
- **Audit gürültüsü:** başlıkta telefon (`api.info` → `chat.info`) veya "Hattı izle"de otomatik sohbet açma audit üretir (K44); bu ADR ikisini de yapmaz (S7 açık).
- **Görsel doğrulama:** otomatik ekran görüntüsü testi yok; tüm uygulama renk değiştirdiği için elle kontrol yükü yüksek (390/760/1024/1440 px, iki rol, klavye, reduced-motion; ekran görüntüleri yalnız sahte veriyle, depo dışı düzenekle).
- **Yoğunluk:** 12px gövde ve 32px düğme bilgi yoğunluğunu artırır, klinik kullanımda okunurluğu düşürebilir (S15 açık).
- **Çift kaynak:** `Inbox` içindeki eski hat durumu kaldırılmazsa ray ve liste farklı hat gösterir; 50+ hatta bekleyen sayıları hat başına döngüyle hesaplanırsa yavaşlar (tek geçiş `Map`).
- **Paralel dal çakışması:** `tokens.css` ve `shell.css`'e dokunan açık dallar çakışır; dilim 1 diğer tasarım dallarından sonra açılır.
- **1024px genişlik:** ray açık + liste 330 ile tuval ~462px'e iner.

## Alınan kararlar (2026-12-11, K47; ürün sahibi önerilerin uygulanmasını istedi, PR incelemesinde teyit edilir)

- S2: ray etkin öğesi indigo-50 zemin + indigo metin/ikon + 3px indigo sol şerit.
- S3: üç hap [Tümü | Okunmamış | Bekleme uyarısı] (15 dk, K38); "Bana atanan"/"Atanmamış" süzgeç penceresinde.
- S4: composer sekmeleri "İç not" (yönetici: "Temsilciye fısıltı (iç not)") ve "Müşteriye yaz"; kitle metni "Müşteriye gider".
- S5: varsayılan sekme Not; "Müdahale et" akışı aynen (ADR-012).
- S6: çekmece iki sekme kalır (Özet / Kişi ve geçmiş).
- S7: telefon numarası yalnız çekmecede.
- S8: radar Takip sayfasında; menü adı "Takip", görünür başlık "Ekip ve hat radarı".
- S9: görünür başlık Hatlar, Kullanıcılar, Raporlar, Takip'te; Hattım, Ayarlar, Kılavuz'da gizli h1 kalır.
- S10: üst çubuk "Yeni hat bağla (QR)" Hatlar'daki "Hat aç" alanına götürür.
- S11: palette hat seçimi gelen kutusunu o hatta süzer (yönetici) + "Tüm hatlar" eylemi.
- S12: not düğmesi dolu amber-700.
- S13: marka karosu zinc-900, gölgesiz.
- S14: hat tonları nokta olarak korunur.
- S15: gövde 12px, Kılavuz 14px.
- Ayrıca: `.btn` yazısı 12/500, yükseklik 36px (form hizası); `--primary` (dolu yüzey) ile `--accent` (gösterge) ayrı; koyu zeminlerde odak halkası `--focus-on-dark`.
- Radarda "QR yenile" bilerek yok (sözleşme §5.1-1). Sonraya: kopuk hatta Hatlar'a yönlendiren "QR göster" bağlantısı.

## Doğrulama borcu

Gerçek tarayıcıda elle kontrol (iki rol; 390/760/1024/1440), klavye akışı, reduced-motion, %200, axe ve Lighthouse yapılmadı; yalnız statik testler (`styles.test.ts`). Takip: T-35.

## Uyum kontrolü

- **Mimari ilkeler:** etkilenmez. `chat_id`, sahiplik (`chat_owners` tarihçesi), erişim hesabı (ADR-021 `access`) ve Zoho merge davranışı görünüm katmanında değişmez; danışmanda hat süzgeci yok kuralı saf fonksiyonla korunur.
- **`docs/rapor/`:** rapor görsel dil tanımlamaz; erişilebilirlik ve gizlilik (tarayıcı deposunda hasta verisi yok) ilkeleriyle uyumlu.
- **`packages/database/migrations/`:** migration yok.
- **`docs/api/openapi.yaml`:** etkisi yok; kullanılan uçların tamamı mevcut `apps/sandbox` uçlarıdır (`/api/state`, `/api/events`, `/api/users/activity`, `/api/reports/first-response`, `/api/chats/:id/info`), yeni uç yok.
- **`docs/karar-kaydi.md`:** K46 dayanak; K37/K39 görsel yönü yerine geçer (karar 1); K38 bekleme eşikleri (15/60 dk) aynen; K44 audit davranışı korunur; K45 arşiv hattı süzgeçte geçersiz sayılır.

## Dilim sırası

Her dilim ayrı dal ve PR; ortak kurallar ve dilim içerikleri plan §C'dedir.

1. **Dilim 1 + 2a: belirteçler v3 ve kabuk (beyaz ray, üst çubuk).** Aynı sürümde birleşir.
2. **Dilim 2b: hat süzgeci durumu yukarı alınır** (karar 4).
3. **Dilim 3: gelen kutusu sütunları** (liste 330, 56px başlık, 672px tuval).
4. **Dilim 4: composer** (iki sekme yerleşimi; davranış ve mod kuralları aynen).
5. **Dilim 5: CRM çekmecesi** (300px).
6. **Dilim 6: Ekip ve Hat Radarı** (Takip; yeni saf `domain/radar.ts`, yeni uç yok).
7. **Dilim 7: diğer sayfaların uyumu** (yalnız CSS ve sınıf).
8. **Dilim 8: cila, temizlik, belge** (axe, Lighthouse, kullanılmayan kum/yeşil ham renklerin silinmesi, sözleşme ve `docs/design/tasarim-dili-v3.md`).

## Yapılacak

- (Yapıldı, dilim 8) ADR-017 ve ADR-012 başına "Görsel kararlar kısmen ADR-022 ile yerine geçti" notu eklendi.
