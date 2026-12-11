# Tasarım dilimi 2: notlar ve ölçümler

Dal: `feat/tasarim-2-liste` (baz: `feat/tasarim-1-kabuk`). Kaynak: `docs/devir/tasarim-plani.md`
§Uygulama dilimleri (2). Kararlar: ADR-017 (dilim 2 notu), ADR-012. Gerçek veri yok; tarayıcı
denetimi açıkça uydurma adlarla ("Uydurma Kişi 3", "Uydurma Hat A") geçici bir düzenekte yapıldı.

## 1. Kapsam

- **Satır** (`inbox/ChatList.tsx`): baş harf avatarı (fotoğraf varsa o), ad, tabular saat, etiket
  noktaları (en çok 3, fazlası "+N"), Zoho hata işareti; alt satırda hat pili (renk noktası + ad;
  renk yalnız kimlik), önizleme ("Yanıt:" öneki), bekleme rozeti, okunmamış sayacı. Seçili satır:
  açık yeşil zemin + solda 3px koyu yeşil çizgi. Rahat yoğunluk: satır **60px** (ölçüldü).
  "2 satır" iki metin satırı (ad/saat + hat/önizleme/rozetler) olarak yorumlandı; önizlemeyi iki
  satıra açmak ~76px eder ve 56–60px hedefiyle çelişir.
- **Bekleme rozeti** (`ui/Wait.tsx` → `ui/Badge.tsx`): eşikler `apps/sandbox/src/wait-levels.ts`
  (15/60 dk) üzerinden `domain/follow.ts`'ten. <15 dk nötr + saat; ≥15 dk amber + saat ("15 dk");
  ≥60 dk kırmızı + uyarı ikonu ("1 sa+", 48 sa sonra "2 gün"). Tam süre ipucunda ve satırın
  erişilebilir adında. Rozet sistemi geneldir: Takip tabloları ve sohbet başlığındaki `Wait` de aynı
  görünümü alır (önce pas tonlarıydı).
- **Sekmeler:** Tümü / Bana atanan / Atanmamış / Okunmamış, sayaçlı (sayaç yalnız seçili hatta göre).
  "Bana atanan" = sohbetin Zoho sahibi (`owner`) panel kullanıcısının adıyla eşleşir (boşluk ve
  büyük/küçük harf yok sayılır); "Atanmamış" = sahibi yok. Atama salt okunurdur, yazma ucu yoktur.
  Eski "Yanıt bekliyor" ve "Zoho'suz" sekmeleri kaybolmasın diye **Durum** süzgecine taşındı; sahip,
  etiket ve hat süzgeçleri korunur.
- **Durum üçlüleri:** yükleniyor (8 iskelet satırı, 60px sabit, `aria-busy`, ekran okuyucuya
  "Sohbetler yükleniyor"), boş (neden + sonraki adım: hiç sohbet yoksa "Hatlara git", arama/süzgeç
  varsa "Süzgeçleri temizle"), hata (veri hiç gelmediyse `role=alert` + "Yeniden dene"), kopuk
  (son veri gri tonda kalır, `role=alert` uyarısı bir kez duyurulur, "Son güncelleme 42 sn önce"
  canlı bölge dışında saniyede bir tazelenir, "Yeniden dene"). Gelen kutusunda genel bant kopukluk
  metnini tekrar etmez (çift duyuru olmasın); diğer sayfalarda bant aynen sürer.

## 2. Klavye: neden `listbox`

Seçenekler: (a) `list` + bağlantılar + dolaşan tabindex, (b) `listbox`/`option`.

**Seçilen: `listbox` (tek seçimli), seçim odağı izlemez; dolaşan tabindex.**

- Liste bir **seçim** bileşenidir: açık sohbet = seçili seçenek. `aria-selected` gerçek durumu
  taşır (APG "Listbox", seçim odağı izlemeyen tek seçimli örnek). (a)'da `aria-current` kullanılır,
  ama ok tuşlarıyla gezinme bağlantı listesinde standart bir kalıp değildir ve ekran okuyucu tarama
  kipinde ok tuşlarını kendisi kullanır; `listbox` odak kipine geçirir, tuşlar beklendiği gibi çalışır.
- Tek sekme durağı (WCAG 2.1.1, 2.4.3): Tab listeye bir kez girer; ↑/↓ odağı taşır, Home/End uçlara,
  Enter/Boşluk sohbeti açar. Odak seçimden ayrılabilir: yalnız gezmek sohbeti açmaz (okundu
  işaretlenmez, mesaj yüklenmez).
- Seçeneğin içinde etkileşimli öğe yok (APG kuralı); satırın tamamı tıklanır. Adı `aria-label` ile
  verilir: ad, okunmamış, bekleme, Zoho hatası, hat, saat, etiketler, önizleme (120 karakter) —
  dikkat gerektiren bilgi önce (`domain/inbox.ts` `rowLabel`, testli).
- Bedeli: satır artık bağlantı değil; orta tıkla/yeni sekmede açma kalktı. Panel tek sekmeli
  kullanıldığı için kabul edildi.
- **J/K** (`domain/shortcuts.ts`): belge düzeyinde; sonraki/önceki sohbeti **açar**. Metin alanı,
  arama kutusu, açılır liste, `contenteditable`, metin rolleri ve iletişim kutusu (`aria-modal`)
  odaktayken, Ctrl/⌘/Alt/Shift ile ve IME bileşiminde çalışmaz. Tercih `localStorage`
  `izgi.shortcuts.on` ("0" = kapalı; varsayılan açık) — dilim 3'teki yardım panelinin anahtarı buna
  yazacak (WCAG 2.1.4). **Sınır kuralı: dolanma yok** (son satırda J yerinde kalır; seçili yoksa J
  ilk, K son satır). Ok tuşları da aynı kuralı izler.
- Sohbet değişince seçili satır görünür alana kayar (`scrollIntoView({block:"nearest"})`; hareket
  azaltmada `behavior:"auto"`); odak listedeyse odak da yeni satıra geçer, değilse odak çalınmaz.

## 3. Performans

- `ChatRow` `React.memo` + özel karşılaştırma: kimlik, `lastAt`, okunmamış, `waitingSince`, etiketler
  (kimlik:renk:ad) ve bunlardan türeyen metinler (saat, önizleme, hat adı, etiket); işlevler kararlı.
  Bekleme rozeti için satıra dakika düzeyinde `now` verilir (beklemesi olmayan satırda 0), yani
  rozet dakikada bir tazelenir, diğer satırlar çizilmez.
- `.chatrow { content-visibility: auto; contain-intrinsic-size: auto 60px }`; sanallaştırma yok.
- `domain/format.ts`: `Intl.DateTimeFormat` her çağrıda yeniden kuruluyordu; önbelleğe alındı.
- **Ölçüm** (Edge headless, Vite **geliştirme** kipi, 1280px; 50 kez J, her basışta iki kare
  beklenerek; iki kare tabanı ~33 ms):

  | Satır | Önce (önbelleksiz) ortanca / p90 | Sonra ortanca / p90 / en çok |
  |---|---|---|
  | 50 | 33.4 / 43.9 ms | 33.3 / 33.9 / 56.6 ms |
  | 500 | 205.1 / 819.5 ms | 49.8 / 68.7 / 111.0 ms |

  Üretim kipinde ölçülmedi; Chrome Performance kaydı ve Lighthouse yapılmadı.
- **Gizli sekme yoklaması** (`domain/live.ts` + `state/use-live-state.ts`): görünür sekmede 15 sn
  (eskisiyle aynı), gizlide 60 sn; gizliden görünüre geçişte hemen tazelenir. SSE değişmedi.
  Davranış farkı: sekmeye dönüldüğünde açık sohbet en geç 15 sn yerine hemen okunmuş işaretlenir
  (zaten görünür sekme okunmuş sayılıyordu).

## 4. Build boyutu

| Aşama | app.css | gzip | app.js | gzip |
|---|---|---|---|---|
| Önce (dilim 1 sonu, `9186c64`) | 21.83 kB | 5.44 kB | 280.60 kB | 85.77 kB |
| Dilim 2 sonu | 26.41 kB | 6.40 kB | 290.97 kB | 89.38 kB |

JS +3.61 kB gzip (ChatList yeniden yazımı, Badge/Skeleton, `shortcuts`, `live`, `use-now`, boş
durum metinleri). Planın "ana paket ≤ 85 kB gzip" hedefi artık 4.38 kB uzakta; rota başına
`React.lazy` (Takip/Hatlar/Kullanıcılar ayrı parça) bir sonraki dilimde **önkoşul** olmalı.

## 5. Kontrast (WCAG 2.x)

Metin ≥ 4.5:1, bileşen/grafik ≥ 3:1. Yeni ham renkler: `--p-amber-50 #fdf4dc`,
`--p-amber-200 #ecd193`, `--p-amber-800 #7a4b00` → anlamsal `--caution(-bg/-line)`.

| Çift | Ön | Zemin | Oran | Eşik | Sonuç |
|---|---|---|---|---|---|
| Dikkat rozeti metni (`--caution`) / `--caution-bg` | `#7a4b00` | `#fdf4dc` | 6.76:1 | 4.5 | geçer |
| Kritik rozeti metni (beyaz) / `--danger` | `#ffffff` | `#b91c1c` | 6.47:1 | 4.5 | geçer |
| Okunmamış sayacı (beyaz) / `--accent` | `#ffffff` | `#1b4332` | 11.08:1 | 4.5 | geçer |
| Nötr rozet (`--text-2`) / `--hover` | `#374151` | `#efece6` | 8.74:1 | 4.5 | geçer |
| Ad (`--text`) / seçili zemin (`--accent-weak`) | `#111827` | `#e6f0ec` | 15.24:1 | 4.5 | geçer |
| Önizleme/saat seçili satırda (`--text-2`) / `--accent-weak` | `#374151` | `#e6f0ec` | 8.85:1 | 4.5 | geçer |
| (kaçınıldı) `--muted` / `--accent-weak` | `#6b7280` | `#e6f0ec` | 4.15:1 | 4.5 | **kalır** → `--text-2` |
| (kaçınıldı) `--muted` / `--hover` | `#6b7280` | `#efece6` | 4.10:1 | 4.5 | **kalır** → `--text-2` |
| Önizleme/saat (`--muted`) / `--surface` | `#6b7280` | `#ffffff` | 4.83:1 | 4.5 | geçer |
| Okunmamış saat (`--accent`) / `--surface` | `#1b4332` | `#ffffff` | 11.08:1 | 4.5 | geçer |
| Okunmamış saat (`--accent`) / `--accent-weak` | `#1b4332` | `#e6f0ec` | 9.52:1 | 4.5 | geçer |
| Seçili sol çizgi (`--accent`) / `--accent-weak` | `#1b4332` | `#e6f0ec` | 9.52:1 | 3 | geçer |
| Etkin sekme metni + alt çizgi (`--accent`) / `--surface` | `#1b4332` | `#ffffff` | 11.08:1 | 4.5 | geçer |
| Sekme metni (`--text-2`) / `--surface` | `#374151` | `#ffffff` | 10.31:1 | 4.5 | geçer |
| Hat pili metni (`--text-2`) / `--surface` | `#374151` | `#ffffff` | 10.31:1 | 4.5 | geçer |
| Hat noktası en açık ton (`.line-tone-2` `#8a4b0f`) / `--surface` | `#8a4b0f` | `#ffffff` | 6.79:1 | 3 | geçer |
| Hat noktası (`.line-tone-6` `#5a5f14`) / `--accent-weak` | `#5a5f14` | `#e6f0ec` | 5.85:1 | 3 | geçer |
| Etiket noktası en açık (`.tag--amber` `#b7791f`) / `--surface` | `#b7791f` | `#ffffff` | 3.64:1 | 3 | geçer |
| Etiket noktası amber / `--accent-weak` | `#b7791f` | `#e6f0ec` | 3.13:1 | 3 | geçer (sınırda) |
| Etiket noktası amber / `--hover` | `#b7791f` | `#efece6` | 3.09:1 | 3 | geçer (sınırda) |
| Zoho hata ikonu (`--warn`) / `--surface` | `#9a3412` | `#ffffff` | 7.31:1 | 3 | geçer |
| Kopukluk bandı (`--warn`) / `--warn-bg` | `#9a3412` | `#fdf0ec` | 6.56:1 | 4.5 | geçer |
| Soluk satır metni (`--text-2`, gri ton) / `--bg` | `#374151` | `#f8f7f4` | 9.62:1 | 4.5 | geçer |
| Soluk satır önizleme (`--muted`) / `--bg` | `#6b7280` | `#f8f7f4` | 4.51:1 | 4.5 | geçer (sınırda) |

`--caution-line` (`#ecd193`) yalnız süs kenarıdır (rozet metinle tanınır); iskelet rengi süstür.
Kopuk listede saydamlık kullanılmadı (metin kontrastını düşürür); satırlar `grayscale(0.85)` +
`--bg` zemin alır. Gri ton rozet renklerini soldurur; anlam ikon + metinle sürer.

## 6. Doğrulama

| Komut | Sonuç |
|---|---|
| `pnpm typecheck` | geçti |
| `pnpm exec eslint apps packages` | geçti (çıktı yok) |
| `pnpm exec prettier --check apps docs` | geçti |
| `pnpm test` | 54 dosya geçti, 7 atlandı; 718 test geçti, 51 atlandı (yeni: `shortcuts.test.ts`, `live.test.ts`; `inbox`, `follow`, `format` testleri genişledi) |
| `pnpm --filter @izgi/web build` | geçti (tablo §4) |

### Tarayıcı denetimi (yapılan ve yapılmayan)

Yapılan: depoya girmeyen geçici düzenek (`apps/web/__harness.html` + `src/__harness.tsx`, iş
sonunda silindi) gerçek `ChatList`, `InboxPlaceholder`, `Rail`, `TopBar` bileşenlerini uydurma
veriyle çizdi; Vite geliştirme sunucusu 127.0.0.1:5199, Edge headless + CDP. Ölçülen/denetlenen:

- Satır yüksekliği 60px; iskelet satırı 60px; `aria-busy=true`; iskelet nabzı hareket azaltmada
  `animation: none`.
- Erişilebilirlik ağacı: `listbox "Sohbetler, 40"`, `option` (ad + durum), `selected=false/true`
  gerçek; sekme düğmesi "10 Bana atanan", `pressed`.
- Klavye: ↓↓ → 3. satır odakta; Enter → `#/inbox/c2` açıldı ve `aria-selected=true`; End → son satır
  (liste kaydı), Home → ilk, ilkte ↑ yerinde. J → sonraki, K → önceki; metin alanında J yazıya gitti
  (gezinme yok); tercih "0" iken J etkisiz; son sohbette J iki kez → yerinde. Hareket azaltmada 25 kez
  J sonrası seçili satır görünür alanda.
- Sekmeler hiçbir genişlikte kesilmedi (etiket `scrollWidth ≤ clientWidth`): 360px liste (1280),
  340px liste, 375px ve 320px pencere (≤420px'te "Bana atanan" → görünür "Bana", erişilebilir ad tam),
  640px/DPR2. Taşma olursa satır yatay kayar ve kenar gölgesi belirir (bu genişliklerde taşma olmadı:
  `scrollWidth = clientWidth`).
- Boş (hiç sohbet / arama sonuçsuz / "Süzgeçleri temizle" sonrası 10 satır), hata (`role=alert`),
  kopuk (uyarı + "Son güncelleme 43 sn önce" + gri satırlar), "Bana atanan" süzgeci doğru satırlar.
- Konsolda hata/istisna yok (yalnız Vite/React geliştirme bilgisi).

Yapılmayan: giriş yapılmış gerçek uygulamada uçtan uca görüntüleme (canlı sunucuya dokunulmadı);
üretim derlemesinde ve canlı CSP başlığıyla konsol denetimi (kodda `style=`/`data:` arandı, yok);
Lighthouse, axe; ekran okuyucuyla dinleme (NVDA/JAWS listbox okuması); gerçek %200 yakınlaştırma
(yalnız 640px/DPR2 benzetimi); dokunmatik cihaz. PR incelemesinde elle yapılmalı.

## 7. Riskler / açık noktalar

- **"Bana atanan" ad eşleşmesine bağlıdır** (plan riski): Zoho sahibi adı panel kullanıcı adıyla
  harfi harfine (boşluk/büyük-küçük hariç) aynı değilse sekme boş görünür; boş durum metni bunu
  söyler. Kalıcı çözüm kullanıcı ↔ Zoho kullanıcı kimliği eşlemesi (sunucu işi, kapsam dışı).
- **Tek tuş kısayolu ve ekran okuyucu:** J/K tarama kipinde ekran okuyucuya ulaşmadan yakalanabilir;
  metin alanı dışında her yerde çalışır. Kapatma yolu bugün yalnız `localStorage`; arayüz anahtarı
  dilim 3 (yardım paneli). Dilim 3'e kadar WCAG 2.1.4 tam karşılanmış sayılmamalı.
- Rozet görünümü genel değişti (Takip, sohbet başlığı): kritik bekleme artık kırmızı + uyarı ikonu.
- Ana paket gzip hedefin 4.38 kB üzerinde (§4).
- Satır bağlantı değil: yeni sekmede açma yok.
- `content-visibility:auto` ekran dışı satırların ilk ölçüsünü 60px varsayar; satır yüksekliği
  değişirse (`--chatrow-h`) birlikte güncellenmeli.
