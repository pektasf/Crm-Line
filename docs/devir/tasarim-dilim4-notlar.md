# Tasarım dilimi 4: Hatlar, notlar

Dal: `feat/tasarim-4-hatlar` (taban `feat/gonderim-siniri-ucu`). Dayanak: tasarım sözleşmesi §4, §3.11, §3.12; ADR-019.

## Build boyutu (`@izgi/web build`, uygulama sonrası)

| Dosya | Boyut | gzip |
| --- | --- | --- |
| `dist/app.js` | 329.43 kB | 99.72 kB |
| `dist/app.css` | 47.35 kB | 9.83 kB |
| `dist/index.html` | 0.51 kB | 0.30 kB |

Yeni bağımlılık yok. Eklenenler: `domain/lines.ts`, `ui/BarRow.tsx`, `lines/LineGaps.tsx`, `ui.css` (BarRow) ve `lines.css` ek kuralları.

## Kontrast (çubuk dolgusu, WCAG göreli parlaklık hesabı)

| Dolgu | Zemin `--hover` (#efece6) | Beyaz kart |
| --- | --- | --- |
| `--accent` #1b4332 | 9.40 | 11.08 |
| `--caution` #7a4b00 | 6.28 | 7.41 |
| `--danger` #b91c1c | 5.49 | 6.47 |

Hepsi bileşen eşiğinin (3:1) üstünde. Kritik durum renkle yetinmez: değer metni, `Sınırda` rozeti ve `alert` ikonu birlikte verilir. CSP: çubuk genişliği SVG `width` özniteliğiyle, satır içi stil yok.

## Uygulananlar

Sahip bağlantısı ("Sahibi: Ad" → `#/users`, kullanıcısızda "Ortak hat"); "Son görülme" kalktı; "Bugün gön./alın." başlığına `title`; gönderim çubuğu sütunu/kart satırı (`GET /api/sending/limits`, <%80 nötr, %80-99 dikkat, %100 kritik); "Ayrıntı" satırı ile son 3 kopukluk (aynı anda bir satır, yalnız açılınca istek); durumlar: boş, süzgeç boş, yükleniyor (iskelet), hata ("Kopukluk bilgisi alınamadı." + Yeniden dene; sınır ucu alınamadı uyarısı + Yeniden dene), çevrimdışı (`page--stale`), kritik (Sınırda).

## Açık noktalar

1. **Sütun başlığı:** sözleşme "Bugün gönderim" diyor; ADR-019 §5 pencere kayan 24 saat ve yalnız panelden gidenler olduğu için başlığın değişmesi gerektiğini söyler (soru 1). Uygulanan: "Son 24 sa. gönderim", çubuk etiketi "Son 24 sa. panelden gönderim". Ürün sahibi onayı gerekir; sözleşme metni güncellenmeli.
2. Sınır ucu alınamayınca sözleşmede durum tanımı yok. Uygulanan: hücrede "—" + sayfada tek `inlinealert` "Gönderim sınırı bilgisi alınamadı." + Yeniden dene.
3. Hatta ait sınır satırı uçta yoksa hücre "—".
4. Kopukluk türü etiketleri (`line` → "hat", `panel` → "panel") ve boş durum metni "Kayıtlı kopukluk yok." sözleşmede yok; tahmin edildi.
5. Sınır verisi 30 sn'de bir yenilenir (ADR "mevcut yoklama" der, sıklık belirtmez).
6. QR süresi dolunca durum (§9-2) hâlâ doğrulanmadı; değişiklik yok.

## Doğrulama

`pnpm typecheck` ve `test` kökte `apps/webhook`, `apps/worker`, `packages/database` için `pg`/`kysely` modülleri bu çalışma kopyasında kurulu olmadığından başarısız (dilimden bağımsız; web/sandbox typecheck, eslint, prettier, web testleri ve build temiz; 759 test geçti).
