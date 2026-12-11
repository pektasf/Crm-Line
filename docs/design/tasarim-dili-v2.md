# İZGİ tasarım dili v2 (dilim 9)

Durum: plan + uygulama (2026-12-11), dal `feat/tasarim-9-tasarim-dili` (taban `feat/tasarim-8-cila` + #61). Dayanak: ürün sahibi isteği (2026-12-11, A ve B), `docs/design/tasarim-sozlesmesi.md`, ADR-017 (dilim 9 revizyonu). Ölçümler: `docs/devir/tasarim-dilim9-notlar.md`.

**Kapsam yalnız görünüm.** Davranış, uç, migration, `services/api.ts`, `domain/` iş kuralı değişmez; yeni backend ucu yok. `domain/` altına yalnız görünüm hesabı yapan saf fonksiyon eklenir (testli). Sunucunun ürettiği metinler değişmez; arayüz onları yalnız sınıflandırıp etiketler.

## 1. İlkeler

1. **Yoğun ama sakin.** Bilgi yoğunluğu korunur; sertlik kenar, gölge ve ani geçişlerden gelir, onlar yumuşatılır. Kontrast ve anlam (renk + ikon + metin) aynen kalır.
2. **Tek hiyerarşi:** sayfa (gizli `h1`) → kart (`h2` 15/600 + alt başlık) → kart içi bölüm (`h3` 11px büyük harf etiket) → alan etiketi (12.5/600). Her kartın başlığı aynı yapıdadır (`.cardhead`).
3. **Form = ızgara + eylem satırı.** Etiket her zaman alanın üstünde, aynı yükseklikte; yardım metni alanın altında; doğrulama satır içinde; düğmeler formun sonunda tek satırda ve aynı hizada. Onay kutusu, açıklamasıyla birlikte tek satır öğesidir; boşlukta yüzmez.
4. **Düğme ağırlığı anlamı izler.** Kart başına en çok bir birincil. Bağlı/yapılmış bir şeyi yinelemek (ör. "Yeniden bağlan") ikincildir. Tam genişlik yalnız gerekçeyle (`.btn--block`: dar ekran tek eylem, giriş formu).
5. **Durum = rozet dili.** Bağlantı, kapı, etkinlik gibi durumlar "etiket: rozet" satırlarıyla gösterilir (`.statuslist`); iki farklı durum tek rozette karışmaz.
6. **Hareket yalnız geri bildirimdir.** `transform` ve `opacity`; üzerine gelme zemini, opaklığı değişen bir durum katmanıyla (`::after`) yumuşak gelir. `prefers-reduced-motion` her şeyi kapatır. Tek istisna #61'deki rail genişlik geçişidir.

## 2. Belirteç değişiklikleri (`styles/tokens.css`)

| Belirteç | Önce | Sonra | Neden |
| --- | --- | --- | --- |
| `--ease` | `cubic-bezier(0.16,1,0.3,1)` | `var(--ease-out)` | Eski eğri sürenin ilk ~%25'inde yolun ~%90'ını alıyordu: ani "zıplama" hissi |
| `--ease-out` (yeni) | — | `cubic-bezier(0.22,0.61,0.36,1)` | Yumuşak yavaşlayan; giriş animasyonları, durum katmanı |
| `--ease-in-out` (yeni) | — | `cubic-bezier(0.4,0,0.2,1)` | Açılma/daralma (rail genişliği, ok dönüşü): simetrik |
| `--dur-fast` / `--dur` / `--dur-slow` | 120 / 200 / 240 ms | 140 / 200 / 280 ms | Hızlı geri bildirim biraz yumuşar; rail açılması acele etmez |
| `--icon-stroke` (yeni) | 1.7 (öznitelik) | 1.6 | Tüm ikonlarda tek çizgi ağırlığı, CSS'ten (`stroke-width`) |
| `--icon-stroke-sm` (yeni) | — | 1.85 | ≤14px ikonlar aynı görünür kalınlıkta (~1.1px) kalsın |
| `--shadow-card` (yeni) | kart gölgesiz | `0 1px 2px rgb(17 24 39 / 4%)` | Yüzey katmanı: kart zeminden yumuşakça ayrılır |
| `--shadow-raised` (yeni) | — | `0 2px 6px rgb(17 24 39 / 6%)` | Rail etkin hapı / üzerine gelinen yükseltilmiş öğe |
| `--surface-sunken` (yeni) | — | `var(--bg)` | Kart içi gömük blok (İşletme blokları, form alanı zemini değil) |
| `--row-hover` (yeni) | — | `var(--bg)` | Tablo satırı üzerine gelme zemini |
| `--danger-line` (yeni) | — | `#f3c4c4` (`--p-red-200`) | Tehlikeli ikincil düğme kenarı (bileşen; metin kontrastı ayrı) |
| `--radius-control` (yeni) | — | `var(--radius-md)` 8 | Düğme, girdi, segment |
| `--radius-card` (yeni) | — | `var(--radius-lg)` 12 | Kart |
| `--fs-card-title` (yeni) | 14 | 15 | Kart başlığı hiyerarşisi |
| Rail: `--rail-item-h` 40, `--rail-item-radius` 10, `--rail-icon` 18, `--rail-hover-bg` %6 → %7, `--rail-active-shadow` | — | Değerler belirteçte toplanır; ekran dosyasına dağılmaz |

Yeni renk çifti yok; kontrast tablosu dilim 9 notlarında (rail çiftleri ilk kez teste girdi).

## 3. Bileşen kataloğu

| Bileşen | Sınıf / dosya | Kural |
| --- | --- | --- |
| **Card** | `.card` (`ui.css`) | 12px, `--border`, `--shadow-card`. Gövde dolgusu `.cardbody` 16/20 |
| **SectionHeader** | `.cardhead` (+ `.cardhead__icon`, `.cardhead__title`, `.cardhead__actions`) | En az 56px; solda 32px ikon karosu (isteğe bağlı), başlık 15/600, alt başlık 12.5 soluk; sağda rozet veya en çok bir ikincil düğme |
| **Kart içi bölüm** | `.cardsection` + `.cardsection__title` | Üstte ayırıcı; başlık 11px büyük harf soluk ("Yeni hazır yanıt") |
| **Field / FormGrid** | `components/ui/Field.tsx`: `Field`, `Check`; `.formgrid`, `.formgrid--inline`, `.field`, `.field__label`, `.field__hint`, `.field__error`, `.formactions` | Izgara `repeat(auto-fit, minmax(220px, 1fr))`, aralık 12/16; etiket 12.5/600 `--text-2`; yardım 12 soluk; `:user-invalid` alanda kenar `--danger` + `.field__error` görünür (JS yok); `.formactions` sağa yaslı düğme grubu, solunda isteğe bağlı onay kutusu |
| **Button** | `.btn` + `--primary` / (ikincil varsayılan) / `--ghost` / `--danger`; boy `--sm` 28 · md 36 · `--lg` 40; `.btn--block` | Durum katmanı (`::after`, opaklık) ile yumuşak üzerine gelme; basınca `scale(.98)`; tam genişlik yalnız `.btn--block` |
| **Toolbar** | `.toolbar.card` (değişmedi) | Hap süzgeç · arama · görünüm |
| **DataTable** | `.datatable` | Başlık 36px; satır üzerine gelme `--row-hover`; hücre 12/16 |
| **EmptyState** | `EmptyState compact` | Kart içinde yatay ve sol hizalı: 36px kare karo + başlık + açıklama + (varsa) düğme; büyük ortalı biçim yalnız tam sayfa boşlukta |
| **Banner** | `.banner` + `.banner__item`, `.banner__title` | Her bildirim ayrı satır: kalın başlık + açıklama (+ bağlantı); ` · ` ile birleştirme kalktı |
| **StatusList** | `.statuslist` (`dl`) | "Etiket — rozet — açıklama" satırları (Zoho kartı: OAuth bağlantısı / Zoho'ya yazma) |
| **Badge** | `.badge` | 20px hap, 11/600 (700'den), ikon 12 |
| **Disclosure** | `.disclosure` (`details`) | Satır biçimli özet + dönen ok (transform) |

## 4. Rail (A)

- Öğe 40px, yarıçap 10, ikon 18 / çizgi 1.6; üzerine gelme zemini durum katmanında opaklıkla gelir (140 ms, `--ease-out`).
- Etkin hap: aynı yeşil (`--rail-active-bg`, kontrast değişmedi) + yumuşak gölge ve üstte ince iç ışık (`--rail-active-shadow`); yazı 600 korunur.
- Rozet: köşe 6 → hap; daralmışta 2px rail rengi halka korunur (ayrım için).
- Açılma/daralma: genişlik `--dur-slow` + `--ease-in-out` (#61 istisnası); etiket ve kullanıcı bloğu opaklık + 4px kayma ile gelir; ok dönüşü aynı eğri.
- İkonlar: köşeli olanlar yuvarlatıldı (`inbox`, `note`, dişli yay tabanlı, `grid`/`qr` köşe yarıçapı). Yeni ikon eklenmedi; işaret (Mark) değişmedi.

## 5. Ekran başına uygulama

| Ekran | Değişiklik |
| --- | --- |
| Kabuk | Rail (§4); bant öğeleri ayrı satır; Zoho bildirimi sınıflandırılır (`domain/zoho.ts` `zohoNotice`): "Zoho'ya yazma kapalı" başlığı + neden + yöneticide "Zoho ayarları" bağlantısı |
| Ayarlar | Bölüm listesi kart içinde ikonlu, etkin bölüm vurgulu (`aria-current`); kart başlıkları ikonlu; Hazır yanıtlar ve Etiketler formu `Field`/`formgrid`/`formactions`; Zoho kartı iki ayrı durum satırı; İşletme blokları gömük yüzey; Kısayollar `Check`; Bilgi `dl` hizası |
| Zoho kartı | Başlıkta rozet yerine `.statuslist`: **"Bağlantı (OAuth)"** Bağlı/Bağlı değil; **"Zoho'ya yazma"** kapatma anahtarı açık → Durduruldu; sunucu notu varsa → Kapalı + neden; yoksa "Engel bildirilmedi". Bağlıyken "Yeniden bağlan" ikincil, kes düğmesi tehlikeli ikincil; tam genişlik kalktı |
| Parola (Ayarlar, Hattım) | `details` satır biçimli açılır; form ızgarası + eylem satırı |
| Kullanıcılar | Ekle/Düzenle formu: başlık + ızgara + sağa yaslı Vazgeç/Ekle |
| Hatlar | Kart görünümünde ilk düğmenin tam genişliği kalktı; geri kalan ortak CSS'ten |
| Takip, Raporlar | Ortak kart/tablo/boş durum CSS'i (JSX değişmez) |
| Hattım | KPI + eylem satırı + parola kartı aynı ritimde |

## 6. Eski → yeni sınıf

| Eski | Yeni | Not |
| --- | --- | --- |
| `.inlineform` (flex, etiket `flex: 1 1 180px`) | `.inlineform` (blok) + içinde `.formgrid` / `.formactions` | Ad korunur, iç yapı değişir |
| `.settings__check` | `Check` (`.check`) | Ayarlar |
| `.settings__wide` | `.field--full` | |
| `.settings__form` | `.cardsection` | Etiket/Hazır yanıt formları |
| `.zohocard header` + rozet | `.cardhead` + `.statuslist` | Zoho kartı tablo kartı yapısına geçer |
| `.ops__block` kenarlı | `.ops__block` gömük yüzey | Ad korunur |
| `.pwchange summary` | `.disclosure` | `pwchange` adı korunur |
| `.linecard__actions .btn:first-child { flex: 1 }` | kaldırıldı | Tam genişlik yalnız `.btn--block` |
| `.banner` tek metin | `.banner` + `.banner__item` | |

## 7. Doğrulama planı

Statik stil testleri (`styles/styles.test.ts`): belirteçlerin varlığı (hareket, ikon, rail), `.rail` geçişinin belirteçle yazılması, `transition` bildirimlerinde yalnız `transform`/`opacity` (rail `width` istisnası), `.btn--block` dışında `width: 100%` düğme yok, rail kontrast çiftleri. `domain/zoho.test.ts`: `zohoNotice`. Komutlar ve build boyutu: dilim 9 notları. Tarayıcı yok: görsel kontrol **elle yapılmadı**.
