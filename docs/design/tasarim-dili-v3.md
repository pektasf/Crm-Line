# İZGİ tasarım dili v3

Durum: uygulandı (2026-12-11), dilimler 1–8 (PR #83, #84, #88, #89 ve dilim 8 temizlik PR'ı). Dayanak: K46, K47, `docs/adr/ADR-022-tasarim-dili-v3.md` (karar ve "Alınan kararlar" S2–S15). Belirteç mimarisi (üç katman, kaskad) ADR-017'dedir ve değişmedi. Davranış ve erişilebilirlik kuralları `docs/design/tasarim-sozlesmesi.md`'de geçerlidir; renk, yüzey ve ölçüde çelişki olursa bu belge ve ADR-022 geçerlidir. v2 (`tasarim-dili-v2.md`) hareket, ikon ve form kalıpları için geçerli kalır.

**Kapsam yalnız görünüm.** Uç, migration, `services/api.ts`, iş kuralı değişmedi. Doğrulama borcu (tarayıcıda elle kontrol, axe, Lighthouse) §9'da.

## 1. İlkeler

1. **Kutusuz.** Kart gölgesiz (`--shadow-card: none`), tek ince kenar; kutu içinde kutu yok. Bölümler ince çizgi ve 11px büyük harf etiketle ayrılır.
2. **Nötr yüzey.** Çerçeve/sayfa gray-50 (`--bg`), ikincil panel zinc-50 (`--surface-2`: liste, çekmece, tablo başlığı), ray, üst çubuk, tuval ve tablolar beyaz (`--surface`).
3. **Birincil ile vurgu ayrıdır.** `--primary` (zinc-900) **dolu yüzeydir**: birincil düğme, dolu hap, giden balon, marka karosu. `--accent` (indigo-600) **göstergedir**: bağlantı, odak, seçim şeridi, okunmamış, ray etkin öğesi. Biri ötekinin yerine kullanılmaz (statik test).
4. **Durum renkleri anlam taşır, süs değildir:** amber dikkat/iç not, rose kopuk, emerald bağlı noktası, kırmızı kritik. Anlam her zaman renk + ikon + metin.
5. **Yoğun gövde:** gövde 12px (`--fs-sm`), kök 14 kalır; uzun metin sayfası (Kılavuz) 14px.

## 2. Belirteç özeti (`apps/web/src/styles/tokens.css`)

| Belirteç | Değer | Kullanım |
| --- | --- | --- |
| `--bg` | gray-50 `#f9fafb` | Çerçeve, sayfa, gömük yüzey |
| `--surface` / `--surface-2` | beyaz / zinc-50 | Ray, üst çubuk, tuval, tablo / liste, çekmece, tablo başlığı, satır üzerine gelme |
| `--hover` | zinc-100 | Üzerine gelme, nötr rozet, gelen balon |
| `--border` / `--border-soft` / `--border-strong` | zinc-200 %80 / zinc-100 / zinc-300 | Süs ayırıcı / ray içi / ikincil kenar |
| `--border-input` | zinc-450 `#8b8b94` | Girdi kenarı (≥3:1) |
| `--text` / `--text-2` / `--muted` | zinc-900 / zinc-600 / zinc-550 | Metin; zinc-400/500 soluk metin olmaz |
| `--primary` / `--on-primary` | zinc-900 / beyaz | Dolu düğme, dolu hap, giden balon, marka karosu |
| `--accent` / `--accent-weak` / `--accent-line` | indigo-600 / indigo-50 / indigo-200 | Bağlantı, odak, seçim, okunmamış, ray etkin |
| `--caution*`, `--caution-solid`, `--note-text` | amber (t50/t200/t600/t700/t800/t950) | Bekleme ≥15 dk, iç not kabı, "Not bırak" (amber-700) |
| `--warn`, `--danger`, `--info` | pas / kırmızı-700 / mavi-800 | Hat/bağlantı sorunu / kritik / bilgi (v2'den aynen) |
| `--status-ok` / `--status-off` | emerald-500 / rose-500 | Durum noktası (metinle birlikte) |
| `--bubble-out-*` / `--bubble-in-*` | zinc-900 + beyaz / zinc-100 + zinc-900 | Balonlar; giden okundu işareti indigo-300 |
| `--focus` / `--focus-on-dark` | `--accent` / indigo-300 | Odak halkası; koyu zeminde (giden balon) |
| `--brand-bg` / `--rail-brand-bg` | `--primary` | Marka karosu (ray, Giriş), gölgesiz |
| `--fs-sm` / `--fs-title` | 12 / 18 | Gövde / görünür sayfa başlığı |

Ham palet (`--p-*`) yalnız `tokens.css`'te; hat tonu (`.line-tone-*`) ve etiket rengi (`.tag--*`) ayrı paletlerdir, korunur (S14).

## 3. Ölçüler

| Öğe | Değer | Belirteç |
| --- | --- | --- |
| Ray (açık / daralmış / ≤760) | 232 / 64 / 56 px | `--rail-w-open`, `--rail-w`, `--rail-w-narrow` |
| Ray öğesi | 32px (dokunmada 40), ikon 16, yarıçap 8 | `--rail-item-h(-touch)`, `--rail-icon`, `--rail-item-radius` |
| Üst çubuk | 52px | `--topbar-h` |
| Sohbet listesi | 330px; satır Sıkı 88 / Rahat 108 | `--list-w`, `--chatrow-h(-comfy)` |
| Çekmece | 300px | `--drawer-w` |
| Tuval mesaj sütunu | 672px | `--thread-max` |
| Bölme başlığı | 56px | `--pane-head-h` |
| Düğme | `.btn` 36px, yazı 12/500 (form alanlarıyla aynı hiza); üst çubukta kompakt 32 | `--btn-h` |

## 4. Bileşen kuralları

- **Ray:** beyaz zemin, sağda ince kenar. Etkin öğe indigo-50 zemin + indigo-700 metin/ikon + 3px indigo-600 sol şerit (S2; zemin farkı tek başına 3:1 vermediği için şerit şart). Rozetler: nötr, etkinde indigo-100, bekleme amber, uyarı rose. Marka karosu zinc-900 (S13). Hat seçici kartı rayda (`.railpick`, ≥761px).
- **Üst çubuk:** solda kırıntı (etkin hat süzgeci kaldırılabilir çip `.crumbchip`), sağda arama/palet, yöneticide "Yeni hat bağla (QR)" (Hatlar'daki "Hat aç" alanına götürür, S10), hat sağlığı, canlı/kopuk.
- **Hat seçici:** tek süzgeç kaynağı (`useLineFilter`); ray kartı, liste düğmesi (≤760) ve palet aynı değeri yazar. Palette hat seçimi gelen kutusunu o hatta süzer, "Tüm hatlar" eylemi süzgeci kaldırır (S11, yönetici).
- **Liste:** zinc-50 panel, avatarsız satır, seçili satır beyaz + indigo şerit. Üç hap: Tümü / Okunmamış / Bekleme uyarısı (15 dk, K38); "Bana atanan" / "Atanmamış" süzgeç penceresinde (S3). Etkin hap dolu `--primary`. Satırda hat: ton noktası + ad (S14).
- **Balonlar:** giden zinc-900 beyaz metin, gelen zinc-100; iç not tuvalde amber kart. Telefon numarası tuvalde ve başlıkta yok, yalnız çekmecede (S7).
- **Composer:** üstte iki sekme "İç not" (yöneticide "Temsilciye fısıltı (iç not)") ve "Müşteriye yaz"; varsayılan Not (S4, S5). Not kabı amber-50 zemin + amber-600 kenar + dolu amber-700 düğme (S12); yanıt kabı beyaz, zinc-900 düğme, kitle metni "Müşteriye gider" indigo. Yöneticide "Müdahale et" akışı aynen (ADR-012).
- **Çekmece:** 300px, zinc-50, iki sekme Özet / Kişi ve geçmiş (S6); bölümler çizgiyle ayrılır, telefon ve tarih mono 11px.
- **Sayfalar:** görünür başlık `.pagehead` (18px, sıkı harf aralığı) Takip, Hatlar, Kullanıcılar, Raporlar'da; Hattım, Ayarlar, Kılavuz'da gizli `h1` kalır (S9). Tablo başlığı `--surface-2`, satır üzerine gelme `--row-hover`.
- **Radar (Takip):** menü adı "Takip", görünür başlık "Ekip ve hat radarı" (S8). Kutusuz özet şeridi (`.radarstrip`) + hat radarı tablosu (`.radar__table`). **Eylem yok** (sözleşme §5.1-1): "QR yenile" bilerek konmadı; bağlantılar yalnız Kullanıcılar, Hatlar ve gelen kutusu süzgecine gider.

## 5. Eski → yeni sınıf özeti

| Eski | Yeni | Not |
| --- | --- | --- |
| Takip `.stats` + `Kpi` ×4 | `.radarstrip` + `.radar`, `.radar__table` | KPI kartı Hatlar, Kullanıcılar, Raporlar, Hattım'da kalır |
| Gizli `h1.sr-only` (Takip, Hatlar, Kullanıcılar, Raporlar) | `h1.pagehead__title` | Statik test: sayfa başına tek `h1` |
| Koyu ray bileşen belirteçleri (`--rail-*` yeşil/obsidiyen) | Aynı adlar, beyaz ray değerleri | Ad değişmedi, değer değişti |
| Liste başı hat düğmesi (tek yer) | `.railpick` (ray) + liste düğmesi (≤760) | Aynı süzgeç |
| — | `.crumbchip` | Kırıntıda etkin hat süzgeci |

Ayrıntılı eşleme dilim PR açıklamalarındadır; kaldırılan sınıfların geri gelmemesi `styles.test.ts` "tutarlılık" bölümünde korunur.

## 6. Kontrast güvenceleri

`apps/web/src/styles/styles.test.ts` "kontrast belirteçleri (WCAG 2.x)" her çifti belirteçten çözüp ölçer (metin 4.5, bileşen/kenar 3). v3'te eklenenler: `--on-primary`/`--primary`, `--muted`/`--surface-2`, `--accent`/`--bg` ve `--surface-2`, ray etkin öğesi (`--rail-active-fg` 7.06, şerit beyaza 6.3), not kabı (`--caution-bg` üstünde metin, kenar, odak), "Not bırak" (5.0), `--note-text`, giden balon meta/okundu, `--focus-on-dark`/`--primary`, marka karosu (17.7 / 16.9). Ayrıca: v3 ölçüleri, birincil/vurgu ayrımı (`.btn--primary`, etkin `.seg__btn`, giden balon `--primary`; `--focus` `--accent`), tek görünür `h1` (S9), gölgesiz kart ve nötr marka karosu (S13).

## 7. Kapsam dışı

Pipeline, Kişiler, Otomasyonlar, Departman, hat devri, AI özellikleri: referansta olsa da veri/uç/karar olmadığı için çizilmedi (sözleşme §0-1). Kapsam değişikliği ürün sahibi kararı ister.

## 8. Sonraya bırakılanlar

- Kopuk hatta radardan Hatlar'a "QR göster" bağlantısı (eylem değil, yönlendirme; fikir havuzu §2-A).
- Gerçek tarayıcıda görsel doğrulama ve a11y otomasyonu (Playwright + axe; fikir havuzu §2-A).
- Kullanılmayan ham palet (kum, yeşil, pas) temizliği: dilim 8 kapsamında, sonuç o PR'da.

## 9. Doğrulama borcu

Yapılmadı: gerçek tarayıcıda elle kontrol (iki rol; 390/760/1024/1440 px), tam klavye akışı, `prefers-reduced-motion`, %200 yakınlaştırma, axe, Lighthouse. Kontrast ve yapı yalnız statik testle güvencede. Takip: `docs/takip.md` T-35.
