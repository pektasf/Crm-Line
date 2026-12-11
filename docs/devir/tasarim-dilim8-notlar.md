# Tasarım dilimi 8: cila, notlar

Dal: `feat/tasarim-8-cila` (taban `feat/tasarim-sozlesme`; #53, #54, #57/4a, #56, #58, #59 birleştirilmiş entegrasyon). Dayanak: sözleşme §8, §10; ADR-017, ADR-021.

## Entegrasyon

Birleştirme sırası: #53 (#54 onu içerir), `feat/gonderim-siniri-ucu` (4a ve dilim 4 birlikte), `feat/rapor-uclari`, `feat/tasarim-7-raporlar`, `feat/danisman-erisim` (c68404a). Çözülen çakışmalar:

| Dosya | Çözüm |
| --- | --- |
| `lines/LinesPage.tsx`, `lines.css` | Zoho kartı Ayarlar'da kaldı (#54); dilim 4'ün `ZohoCard` içe aktarımı ve `.lines-integration` kuralı atıldı, `LineGaps` korundu |
| `sandbox/api-types.ts` | `SendingLimitsView` ve rapor görünüm tipleri birlikte |
| `ui/BarRow.tsx` | İki imza birleşti: `pct` (rapor) veya `sent`/`limit` (hat), `tone`, `muted`, `hideLabel` |
| `route.ts`, `nav.ts`, `shortcuts.ts`, `App.tsx` | `View` = inbox, follow, lines, users, reports, settings, myline; NAV sırası Kullanıcılar, Raporlar, Ayarlar, (danışman) Hattım; sayfa seçimi `guardView` ile; Zoho dönüş yönlendirmesi yalnız yöneticide; kapatma şeridi bağlantısı `#/settings` (ops) |
| `sandbox/app.ts` | İçe aktarmalar birleşti; `ADMIN` kümesinde `/api/sending/limits`, `/api/reports/volume`, `/api/reports/first-response` yönetici-yalnız |

Danışman erişim mantığına (`chat-access.ts`, `access.ts`, `ADMIN` dışındaki kurallar) dokunulmadı. Eklenen testler: `agent-access.test.ts` danışmanın üç yeni yolda 403 aldığını doğrular; `nav.test.ts` yönetici menüsü altı öğe.

## Build boyutu (`@izgi/web build`, tek paket)

| Dosya | Önce (entegrasyon) | Sonra (dilim 8) | gzip önce | gzip sonra |
| --- | --- | --- | --- | --- |
| `app.js` | 357 206 B | 358 019 B | 104 651 B | 104 908 B |
| `app.css` | 51 097 B | 51 687 B | 10 378 B | 10 378 B |

(gzip -9; Vite'ın raporu 106.27 kB verir, farklı sıkıştırma düzeyi.) Entegre uygulama bugün gzip hedefini (ana paket ≤ 85 kB) aşıyor.

`IZGI_SPLIT=1` ölçümü: ana paket 300.56 kB, gzip 93.46 kB; ek parçalar toplamı gzip yaklaşık 21.4 kB. Yani bölmeyle bile hedefler (85 / 15 kB) tutmuyor. `IZGI_SPLIT` varsayılan yapılmadı: sunucu (`apps/sandbox/src/main.ts`) `assets/*.js` sunmuyor, bu yeni backend değişikliği ister (kapsam dışı).

## Kontrast tablosu (WCAG 2.x, `styles/styles.test.ts` ile otomatik doğrulanır)

| Ön | Zemin | Oran | Eşik |
| --- | --- | --- | --- |
| `--text` | `--surface` | 17.74 | 4.5 |
| `--text` | `--bg` | 16.56 | 4.5 |
| `--text` | `--hover` | 15.05 | 4.5 |
| `--text-2` | `--hover` | 8.74 | 4.5 |
| `--muted` | `--surface` | 6.13 | 4.5 |
| `--muted` | `--bg` | 5.72 | 4.5 |
| `--muted` | `--hover` | 5.20 | 4.5 |
| `--on-accent` | `--accent` | 11.08 | 4.5 |
| `--accent` | `--surface` | 11.08 | 4.5 |
| `--accent` | `--accent-weak` | 9.52 | 4.5 |
| `--warn` | `--warn-bg` | 6.56 | 4.5 |
| `--warn` | `--surface` | 7.31 | 4.5 |
| `--danger` | `--danger-bg` | 5.91 | 4.5 |
| `--danger` | `--surface` | 6.47 | 4.5 |
| `--caution` | `--caution-bg` | 6.76 | 4.5 |
| `--info` | `--info-bg` | 7.30 | 4.5 |
| `--on-caution` | `--caution-solid` | 7.41 | 4.5 |
| `--bubble-out-fg` | `--bubble-out-bg` | 11.08 | 4.5 |
| `--bubble-out-meta` | `--bubble-out-bg` | 6.99 | 4.5 |
| `--border-input` | `--surface` | 3.40 | 3 |
| `--border-input` | `--bg` | 3.18 | 3 |
| `--caution-strong` | `--surface` | 3.64 | 3 |
| `--accent` | `--hover` (çubuk) | 9.40 | 3 |
| `--danger` | `--hover` (çubuk) | 5.49 | 3 |
| `--caution` | `--hover` (çubuk) | 6.28 | 3 |
| `--focus` | `--surface` | 11.08 | 3 |
| `--focus` | `--bg` | 10.34 | 3 |
| `--focus-on-dark` | rail `#0e1512` | 10.96 | 3 |

Hepsi eşiğin üstünde; yeni renk eklenmedi.

## Uygulananlar (sözleşme §8)

1. Erişilebilirlik: `<main id="main">` bölgesi ve "İçeriğe geç" düğmesi (hash yönlendirmeyi bozmamak için bağlantı değil düğme; odağı `main`e taşır); statik testler: ikonlu düğmelerde `aria-label`, `img alt`, tıklanan div/span'da `role`, outline kapatma yalnız bir istisnada (`overlay.css` iletişim kutusu tuvali). Rol bazlı kısayol yardımı.
2. Hareket: `prefers-reduced-motion` kuralı (`responsive.css`) testle sabitlendi; JS kaydırmaları zaten `prefersReducedMotion()` denetler.
3. Performans: ikincil yoklamalar (oturum 30 sn, gönderim sınırı 30 sn, eşleme 5 sn) yeni `state/use-poll.ts` ile gizli sekmede durur, görünür olunca hemen çalışır. Ana durum yoklaması zaten gizliyken seyrekleşiyordu.
4. MyLine: boş durum `EmptyState`, "Çıkış" düğmesi eklendi (KPI ×2, Parolam kartı, gizli `h1` zaten vardı); mesaj içeriği yok. §9-6 (A1) ADR-021 ile çözülü: sayı `state.chats`'tan, yeni uç yok.
5. Kısayol: `G R` Raporlar, `G A` Ayarlar, `G M` Hattım eklendi; yardım penceresi yalnız rolün gidebileceği sayfaları listeler.
6. Tutarlılık: 10/14 px boşluklar `--space-3` / `--space-4`; `.badge--bad` kalktı (ZohoCard `badge--warn`); kullanılmayan `.warnmark`, `.notes__form` silindi.

### Eski → yeni sınıf

| Eski | Yeni |
| --- | --- |
| `.badge--bad` | `.badge--warn` |
| `.warnmark`, `.notes__form` | silindi (kullanılmıyordu) |
| (yok) | `.skiplink`, `.app__content`, `.myline__actions` |
| `padding/gap: 10px` / `14px` | `var(--space-3)` / `var(--space-4)` |

## Açık noktalar

1. Spacing eşlemesi (10 → 12, 14 → 16) sözleşmede belirtilmedi; yukarı yuvarlandı. Görsel kontrol (özellikle gelen kutusu, kullanıcı satırları) gerekir.
2. `G R / A / M` harfleri sözleşmede yok; tahmin edildi, onay gerekir.
3. axe 0 ihlal ve Lighthouse ≥ 95, %200 yakınlaştırma ve elle klavye akışı bu ortamda çalıştırılamadı (tarayıcı yok); yerine statik testler. Elle doğrulama gerekir.
4. Build hedefi (≤ 85 kB) tutmuyor; bölme sunucu değişikliği ister (yukarıda).
5. DB testleri: ortak test DB'si kirli (kullanıcı var), `store.integration.test.ts` iki testi `auth.setup` kilidi yüzünden düşüyor; kod değişikliğinden bağımsız, DB silinmedi.
