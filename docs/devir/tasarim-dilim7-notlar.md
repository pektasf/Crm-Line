# Tasarım dilimi 7 notları (Raporlar, `#/reports`)

## Yapılanlar
- `domain/reports.ts` + `reports.test.ts` (önce test): bekleme kovaları (sunucu 15/60 dk eşikleri), KPI, hat başına, kullanıcı kıyası, günlük hacim (`since` öncesi "veri yok"), ilk yanıt dağılımı (örnek < 5 uyarısı).
- `components/ui/BarRow.tsx` (SVG `width` özniteliği, değer metni her zaman yazılı), `components/reports/ReportsPage.tsx`, `reports.css`, `state/use-reports.ts` (açılışta ve elle yenilemede çağrı, yoklama yok).
- Rota `reports` (`route.ts`, `nav.ts`, `pages*.ts`, `App.tsx`); `viewAllowed` danışmanı reddeder. Kartlar bağımsız: biri hata verirse diğerleri çizilir.
- Durumlar: yükleniyor (kart iskeleti, `aria-busy` + gizli metin), hata (`EmptyState alert` + Yeniden dene), boş ("Henüz sohbet yok", "Henüz mesaj yok", "Yanıtlanan dönem yok"), çevrimdışı (`page--stale`).

## Ölçüm (gzip, `--filter @izgi/web build`)
| | app.js | app.css |
| --- | --- | --- |
| Sonra | 100,62 kB (ham 335,14 kB) | 9,83 kB (ham 47,27 kB) |
| Önce (baz `feat/rapor-uclari`) | 97,35 kB | 9,62 kB |

Hedef (dilim 8): ana paket ≤ 85 kB; bölme `IZGI_SPLIT=1` ile, bugün tek paket.

## Kontrast (WCAG 2.x, hesaplandı; yeni renk yok)
| Çift | Oran |
| --- | --- |
| `--accent` dolgu / `--hover` iz | 9,40 |
| `--caution` dolgu / `--hover` iz | 6,28 |
| `--danger` dolgu / `--hover` iz | 5,49 |
| `--hover` iz / beyaz kart | 1,18 (iz süstür; anlamı dolgu + değer metni taşır) |

Renk tek başına anlam taşımaz: her çubukta etiket ("<15 dk", "15–60 dk", "60 dk+") ve değer metni vardır; svg `aria-hidden`.

## Açık noktalar (karar verilmedi)
1. "Etkin danışman" tanımı: sözleşme netleştirmiyor; ortalama askıda olmayan ve verisi olan tüm kullanıcılardan alındı (yönetici dahil olabilir). Doğrulanacak.
2. Günlük hacim satırı: sözleşme "gün başına yatay satır" der, gelen/giden ayrımını belirtmez; tek çubuk gelen+giden toplamı, değer metni ikisini ayrı yazar. Ayrı iki çubuk istenirse tasarım kararı.
3. İlk yanıt dağılımı kartı sözleşme tablosunda yok (yalnız §7.2 metni); bekleme dağılımının yanına `split` içinde konuldu, kova tonları bekleme kartıyla aynı.
4. G + harf kısayolu Raporlar için tanımlanmadı (sözleşmede yok); komut paletinde sayfa olarak görünür.
5. Elle kontrol (tarayıcı: iki rol, 1440/1199/760 px, klavye, reduced-motion, %200, axe/Lighthouse) bu çalışmada yapılmadı.
6. Kullanıcı kıyasında "Bekleyen" sütunu `waitingChats` (takip ucu); hat kapsamlı sayı notu yalnız gön./alın. altında.
