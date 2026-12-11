# Tasarım aşama 2: uygulama notları

Dal: `feat/tasarim-4-referans` (taban `9308a3b`). Kaynak: `docs/devir/tasarim-asama1.md` (9 madde onaylı; ayarlar: satır varsayılanı 86px "Sıkı", 104px "Rahat"; görünür sayfa başlığı yok, gizli `h1` var; dilim 4a ucu bu aşamada yok).

Kapsam: yalnız `apps/web` belirteç, CSS ve JSX. Yeni backend ucu, migration, `services/api.ts` ya da iş kuralı değişikliği yok. Eklenen domain fonksiyonları yalnız görünüm hesabı yapar ve testlidir (`domain/shell.ts`: `railBadges`, `lineStatusTone`, `readDensity`, `readLinesView`, `filterLines`; `domain/thread.ts`: `noteSlots`).

## Commit'ler

| Commit | İçerik |
| --- | --- |
| `afd27e1` | Aşama 1 belgesi |
| `43116e5` | Belirteçler + kabuk: dolu etkin hap, marka karosu, rail rozetleri ve alt kullanıcı bloğu, 52px üst çubuk, ayrı kapatma şeridi, çevrimdışı boş durum |
| `2e06160` | Gelen kutusu: süzgeç penceresi + çipler, avatarsız satır (86/104px), 64px başlık, 768px sütun, dolu giden balon, tuvalde iç not kartı, sekmeli çekmece, composer |
| `aa4f32f` | Takip ve Hatlar: KPI kartı, tablo kartı (`datatable`), hat durumu rozeti, araç çubuğu, QR satırı, kart görünümü, Entegrasyon bölümü |

## Aşama 1'in "kodda doğrulanacak" 4 noktası

| Nokta | Kodda bulunan | Tasarım kararı |
| --- | --- | --- |
| Mesaj yükleniyor sinyali | `state/use-live-state.ts` sohbet değişince `messages`'ı `[]` yapar; sohbet başına yükleniyor bayrağı yok. `messages.length === 0 && count > 0` saklama (retention) yüzünden güvenilir değil. | Tuval iskeleti **çizilmedi**. Mesaj yoksa ve `count === 0` ise "Bu sohbette henüz mesaj yok." Yükleniyor bayrağı için ayrı karar gerekir (**doğrulanacak**). |
| `useActivity` hata / boş ayrımı | `{ rows, failed, reload }` döner; `failed` ayrı. | Takip > Kullanıcılar: `failed && !rows` → uyarı boş durumu + "Yeniden dene" (`reload`); veri yoksa ayrı boş durum. |
| `sentToday` kapsamı | `apps/sandbox/src/activity.ts` hattın sohbetlerinde günün başından beri **tüm** giden/gelen mesajları sayar (telefondan gönderilenler dahil), yalnız panelden gönderileni değil. | "Bugün gön./alın." sütunu bu anlamla kullanıldı. Dilim 4a günlük sınır çubuğu bu sayıyla **çizilmez** (ayrı uç gerekir, aşama 2 dışında). |
| QR süresi dolunca durum | `/api/lines/:id/qr`, WAHA QR vermezse 404 döner; durum WAHA'dan gelir (FAILED yeniden başlatılır, STOPPED işlenir). QR zaman aşımından sonra WAHA'nın hangi durumu bildirdiği dış davranıştır. | QR görseli yüklenemezse (`onError`) "QR alınamadı" + "Yeniden dene" (`connectLine`); 5 sn yenilemede hata bayrağı sıfırlanır. Zaman aşımı sonrası durum **doğrulanacak** (WAHA). |

## Sınıf adları: eski → yeni

Mevcut sınıflar korundu; değişen ya da kaldırılanlar:

| Eski | Yeni | Not |
| --- | --- | --- |
| `.linetag` (Takip tablosu) | `.linepill` + `line-tone-N` | Gelen kutusuyla aynı hat çipi; `.linetag` kuralı kaldırıldı |
| `.stat`, `.stat--bad` | `.kpi`, `.kpi--danger/caution/warn/neutral` (`components/ui/Kpi.tsx`) | `.stats` kapsayıcısı korundu, `.stats--3` eklendi |
| `.qr` (Hatlar) | `.qrpanel`, `.qrpanel__code`, `.qrpanel__steps`, `.qrpanel__fail`; tabloda `.qrrow` | |
| `.list__sub`, `.list__filters` | `.list__top` (arama + hat seçici + `.filterbtn`), `.filtermenu`, `.fchips/.fchip` | Durum/sahip/etiket seçimi süzgeç penceresine taşındı |
| `.details__who` | `.details__lead`, `.card__head`, `.card__meta`, `.details__body` | Çekmece sekmeli |
| `.rail__btn[aria-current]::before` (sol çizgi), `--rail-indicator` | Dolu etkin hap (`--rail-active-bg`) | |
| `.composer--reply` üst renkli çizgi | Kaldırıldı (sınıf JSX'te duruyor) | Mod ayrımı hap + kutu rengiyle |
| Durum metni / `badge--ok/bad` (hat) | `LineStatus` (`.linestatus` + `badge--ok/caution/info/neutral/warn`) | Eşleme `lineStatusTone` |

Yeni sınıflar (özet): `rail__tile/__foot/__avatar/__user/__name/__role/__logout`, `topbar__keys`, `banner--danger`, `page--center`, `page--stale`, `filterbtn(__count)`, `filtermenu(__field)`, `fchip(__text/__x)`, `fchips(__clear)`, `skel--field`, `chatrow__unread`, `thread__title/__column/__none/__details-label`, `notecard(__head/__text)`, `msg__failed`, `details__body/__error/__lead/__phone`, `card__head/__meta`, `badge--info/--warn`, `kpi*`, `split`, `cardhead`, `tablecard__scroll`, `datatable` (`.num`, `.act`), `cell-clip`, `cell-sub`, `linepill--btn`, `toolbar(__tabs/__search/__view)`, `inlinealert`, `numwait`, `linecard__meta`, `lines-integration`, `avatar--sm`.

## Derleme boyutu (`pnpm --filter @izgi/web build`)

| Dosya | Önce (`9308a3b`) | Sonra (`aa4f32f`) | Fark |
| --- | --- | --- | --- |
| `app.css` | 32.04 kB (gzip 7.35) | 46.12 kB (gzip 9.60) | +14.08 kB (gzip +2.25) |
| `app.js` | 305.86 kB (gzip 93.88) | 324.26 kB (gzip 98.17) | +18.40 kB (gzip +4.29) |
| `index.html` | 0.51 kB | 0.51 kB | 0 |

Artışın kaynağı: süzgeç penceresi/çipler, çekmece sekmeleri, tuvalde not kartları, Hatlar araç çubuğu + kart/tablo ikili görünümü ve QR satırı, KPI/tablo kartı stilleri.

## Kontrast (WCAG 2.x, hesaplanmış)

Metin için eşik 4.5, bileşen/kenar için 3.0. Saydam renkler zeminle karıştırılarak hesaplandı.

| Çift | Ön | Zemin | Oran |
| --- | --- | --- | --- |
| Rail etkin hap metni | `#ffffff` | `#2b7a50` | 5.25 |
| Rail etkin hap / rail zemini (bileşen) | `#2b7a50` | `#0e1512` | 3.53 |
| Rail etiket (mist-300) / rail | `#c9d3cd` | `#0e1512` | 12.06 |
| Rail rozet bekleyen | `#0e1512` | `#f2c46d` | 11.36 |
| Rail rozet hat uyarı | `#0e1512` | `#f4c7b8` | 12.08 |
| Rail rozet nötr | `#c9d3cd` | beyaz %10, rail üstü | 9.27 |
| Rail rozet etkin hapta | `#ffffff` | siyah %20, green-650 üstü | 7.27 |
| Marka karosu | `#0e1512` | `#95d5b2` | 10.96 |
| `--muted` / beyaz | `#5b6270` | `#ffffff` | 6.13 |
| `--muted` / `--bg` | `#5b6270` | `#f8f7f4` | 5.72 |
| `--muted` / `--hover` | `#5b6270` | `#efece6` | 5.20 |
| `--muted` / seçili satır | `#5b6270` | `#e6f0ec` | 5.27 |
| `--text-2` / `--hover` (etiket çipi) | `#374151` | `#efece6` | 8.74 |
| Girdi kenarı / beyaz (bileşen) | `#8f8b80` | `#ffffff` | 3.40 |
| Girdi kenarı / `--bg` (bileşen) | `#8f8b80` | `#f8f7f4` | 3.18 |
| Giden balon metni | `#ffffff` | `#1b4332` | 11.08 |
| Giden balon saat | `#b7d4c7` | `#1b4332` | 6.99 |
| Giden balon okundu tiki | `#95d5b2` | `#1b4332` | 6.56 |
| Hap sekme etkin metni | `#ffffff` | `#1b4332` | 11.08 |
| Hap sekme sayacı (beyaz %80) | — | `#1b4332` | 7.71 |
| "Notu kaydet" düğmesi | `#ffffff` | `#7a4b00` | 7.41 |
| `--caution` / `--caution-bg` | `#7a4b00` | `#fdf4dc` | 6.76 |
| `--danger` / `--bg` | `#b91c1c` | `#f8f7f4` | 6.04 |
| `--danger` / `--danger-bg` | `#b91c1c` | `#fef2f2` | 5.91 |
| `--warn` / `--warn-bg` | `#9a3412` | `#fdf0ec` | 6.56 |
| `--info` / `--info-bg` | `#1d4e89` | `#e8f0f9` | 7.30 |
| `--text` / beyaz | `#111827` | `#ffffff` | 17.74 |

Önceki sorunlar ve çözümü: `--muted` `#6b7280` seçili/hover zeminde 4.5 altındaydı → `#5b6270`. Etiket çipinde amber metin (3.64) yerine `--text-2` + renkli nokta (renk tek başına anlam taşımaz). Devre dışı düğmeler (soluk "Notu kaydet") WCAG kapsamı dışıdır.

## Doğrulama

- `npx --yes pnpm@12.25.1 typecheck`: geçti (tüm paketler).
- `... exec eslint apps packages`: hata yok.
- `... exec prettier --check apps docs`: geçti.
- `... test`: 58 dosya geçti, 7 atlandı (veritabanı gerektiren); 757 test geçti, 51 atlandı.
- `... --filter @izgi/web build`: geçti (boyutlar yukarıda).
- CSP: JSX'te `style={…}` yok, CSS'te `data:` ya da dış font yok. Bileşen CSS'inde ham `--p-*` kullanımı yok (ADR-017).
- Görsel denetim: geçici bir düzenekle (uydurma veri, depoya girmedi) Edge headless ekran görüntüsü alındı: 1440 ve 1100 genişlikte gelen kutusu (rail kapalı/açık, çevrimdışı + kapatma anahtarı), Takip, Hatlar; 420 genişlikte gelen kutusu ve Hatlar (kart görünümü zorunlu). Bulunan tek taşma (`.page > *` kuralının gizli `h1` genişliğini ezmesi) düzeltildi.

## Sapmalar ve açık noktalar

- **Hat seçici** süzgeç penceresinin içine alınmadı; liste başında yalnız ikonlu ayrı düğme olarak kaldı (mevcut `LinePicker` klavye davranışı korunsun diye). Seçili hat süzgeç çipinde görünür.
- **Çekmece** iki sekmeli (Özet / Kişi ve geçmiş); son seçilen sekme oturum içinde korunur. Notlar tek abonelikle (`useNotes`) hem tuvale hem çekmeceye gider.
- **Takip "Bağlı hat" KPI'ı** ve Hatlar KPI'ında değişim yüzdesi / eğilim yok (geçmiş veri yok).
- **Günlük gönderim sütunu** (dilim 4a) çizilmedi; uç için architect ADR'si gerekir.
- **Tuval iskeleti** çizilmedi (yükleniyor sinyali yok, yukarıda).
- **QR zaman aşımı sonrası durum**: WAHA davranışı, doğrulanacak.
- Gerçek tarayıcıda klavye ve ekran okuyucu ile uçtan uca deneme yapılmadı (süzgeç penceresi odak dönüşü, sekme ok tuşları, QR satırı `aria-expanded`); bir sonraki gözden geçirmede denenmeli. `prefers-reduced-motion` genel kuralı yeni animasyonları da (`view-enter`, `drawer-enter`, `pop-enter`) kapatır.
