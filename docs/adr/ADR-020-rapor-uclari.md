# ADR-020: Rapor uçları `/api/reports/*` (dilim 7a, salt okunur)

Durum: ÖNERİLDİ (2026-12-11). Dayanak: K39, K42, ADR-011, ADR-016 (§3, ilk yanıt süresi tanımı), ADR-009 (saklama), `docs/design/tasarim-sozlesmesi.md` §7.2, §9-5. Kapsam: yalnız `apps/sandbox`, yerel, gerçek hasta verisi yok (K34). **Migration: gerekmez** (gerekçe ve tetikleyici aşağıda). Kod bu ADR ile yazılmaz.

## Karar

1. **Yalnız veride bulunan ve hesaplanabilen iki kart için iki uç** eklenir; ikisi de salt okunur `GET`, yalnız sayım/zaman döndürür, **mesaj metni, telefon, chat_id, kişi adı okunmaz ve dönmez**:
   - `GET /api/reports/volume?days=7|30`: Europe/Istanbul takvim günü başına gelen/giden mesaj sayısı. Yanıt: `{ days: [{ date: "YYYY-MM-DD", received, sent }], since }`. Gün listesi `generate_series` ile **boş günler dahil** üretilir (sıfırlı gün çizilebilsin). `since`: örgütün en eski mesajının günü (`min(sent_at)`); istemci bu günden önceki günleri "veri yok" gösterir, 0 olarak göstermez (kurulumdan önceki günleri 0 diye yorumlamamak için). `days` beyaz liste: yalnız 7 veya 30; başka değer 400.
   - `GET /api/reports/first-response`: son 7 günde ilk yanıt süresi dağılımı. Yanıt: `{ windowDays: 7, buckets: { under15m, from15to60m, over60m }, total, medianSec }`. Bekleme dönemi ve "ilk yanıt" tanımı **ADR-016 §3 ve `activity.ts` `firstResponse()` ile birebir aynıdır** (dönemi başlatan gelen mesaj, ondan sonraki ilk giden mesaj; telefondan yazılan yanıt dahil). Fark: ortalama yerine dönem başına süre kovalara dağıtılır; kova sınırları `wait-levels.ts` tek kaynağındaki 15/60 dk sabitleridir (yeni eşik eklenmez). Dönem tanımı iki yerde çoğalmasın diye ortak bir saf SQL parçası/fonksiyon olarak çıkarılır, mevcut ortalama testleri korunur.
2. **Kapsam dışı (çizilmez, uç yazılmaz):** SLA uyum yüzdesi (hedef süre ve hedefe bağlı geçmiş yok, ürün kararı yok) ve "haftalık eğilim" (sözleşme §7.2). Günlük hacim 30 gün zaten gün gün görünür; ek eğilim hesabı yazılmaz. Kişi bazlı ilk yanıt dökümü de **yoktur**: ADR-016 "performans değerlendirme aracı değildir" ve "kullanıcının mesajı = hattın mesajı, kimin yazdığı kaydedilmez" der; kişi kıyası yalnız mevcut `users/activity` ucundaki 7 günlük ortalamayla kalır.
3. **Veri kapsamı:** örgütün tüm hatları toplu (`organization_id = ORG_ID`). Hat veya kullanıcı filtresi bu ADR'de yoktur; gerekirse ayrı karar.
4. **Yetki:** yönetici dışına 403 `{ code: "forbidden" }`, anonim 401. `app.ts` `ADMIN` kümesine **iki yol birlikte** eklenir; eklenmezse uç her oturumlu kullanıcıya açık kalır (`ADMIN` yol listesidir). `Cache-Control: no-store` mevcut kancadan gelir. Danışman rapor ucu görmez (K36; MyLine A1 ayrı).
5. **Hesap yeri:** `COUNT … GROUP BY` ve `percentile_cont` ile veritabanında; uygulamada mesaj satırı çekilip sayılmaz. Sorgular `activity.ts` biçiminde `sql` şablonuyla, yeni dosyada (öneri `reports.ts`, saf birleştirme + `createReportsStore(db)`).
6. **Sınırlar (güvenlik):** `days` ve sabit pencereler dışında kullanıcı girdisi yoktur (SQL enjeksiyonu yüzeyi yok; parametre yine `sql` ile bağlanır). Yanıt boyutu sabittir (en çok 30 gün satırı + 3 kova). Yük koruması: istemci sayfa açılışında ve elle yenilemede çağırır, sürekli yoklama yok; gerekirse sunucuda 30–60 sn bellek içi önbellek (kalıcı değil) eklenir.
7. **OpenAPI:** sandbox uçları `docs/api/openapi.yaml` taslağında yer almaz (bulut mimarisi taslağı); bu uçlar oraya eklenmez, tipler `apps/sandbox/src/api-types.ts` içinde yaşar.

## Neden

- Plan §7.2 yalnız bu iki kartın mevcut istemci durumundan çıkarılamadığını söyler (geçmiş mesaj dağılımı sunucuda); diğer tüm kartlar (§7.1) `state`/`useActivity` ile uçsuz hesaplanır, onlara uç yazılmaz.
- Yalnız sayım döndürmek mesaj içeriği erişimini ve KVKK yüzeyini artırmaz; `activity.ts` ile aynı gizlilik sınıfındadır.
- İlk yanıt tanımının tek yerde durması, Kullanıcılar ekranındaki ortalama ile Raporlar'daki dağılımın birbiriyle çelişmesini önler.

## Alternatifler

- **İstemcide hesaplamak (mesaj listesini çekip saymak):** mesaj içeriği/akışı istemciye yüklenir, boyut büyük, yetki yüzeyi geniş; reddedildi.
- **Özet/rollup tablosu veya materialized view:** migration + yenileme işi + saklama kararı ister; sandbox veri hacmine gereksiz; yalnız ölçüm kötü çıkarsa ayrı ADR.
- **Tek uç `/api/reports` (hepsi bir arada):** bir kart hata verince hepsi düşer; sözleşme kartların bağımsız hata durumunu ister (§7). İki uç tercih edildi.
- **SLA yüzdesi ve haftalık eğilim:** hedef süre tanımı ve sürüm bazlı geçmiş yok; sahte kesinlik üretir; sözleşme kapsam dışı (K39 "gelişmiş analitik yalnız taslak").
- **Kullanıcı bazlı dağılım:** performans değerlendirme riski (ADR-016) ve hattın mesajı = kullanıcının mesajı yaklaşımı güvenilir kişi ayrımı vermez; reddedildi.

## KVKK ve kural etkisi

- Yanıt toplu sayıdır: kişi, numara, sohbet, mesaj metni yok. Gerçek veri yok (kural 1, K34). Gerçek hasta verisiyle kullanım için K1 ve hukuk teyidi öncesi kapalıdır (AGENTS.md çıkış kapısı).
- Kural 2: `messages` ve `audit_logs` yalnız okunur; UPDATE/DELETE yok. Kural 3: migration yok. Kural 4: yetki sunucuda yol listesinden. Kural 9: yok (dış bilgi kullanılmaz).
- Salt okunur uçlar audit satırı yazmaz (`users/activity`, `ops` ile aynı); yönetici okumalarının denetlenmesi isteniyorsa ayrı karar (soru 2).
- Mimari ilkeler: chat_id kalıcıdır ve dönmez; chat ≠ hasta (sayım hasta değil mesaj/dönem düzeyindedir); sahiplik geçmişi ve Zoho merge etkilenmez (sayım `chats.channel_id`/`organization_id` üzerindendir, sahip kullanılmaz).

## Migration

**Migration: gerekmez.** Gerekçe: `messages(direction, sent_at, chat_id)` ve `chats(organization_id, channel_id)` mevcut. **Tetikleyici:** `messages` üzerinde tek başına `sent_at` aralığı taraması yavaşsa (`messages_chat_sent_at_idx` `(chat_id, sent_at DESC)` olduğu için örgüt geneli zaman aralığı sorgusuna doğrudan yaramaz) bir `(sent_at)` veya `(direction, sent_at)` indeksi gerekebilir. O durumda **yeni dosya** olarak ayrı PR + insan onayı gerekir (kural 3, "migration'ı otomatik çalıştırma"); bu ADR onu önceden onaylamaz. Ölçüm eşiği öneri: yerel 30 gün sorgusu 500 ms üzeri veya sorgu planı seq scan gösterirse.

## Riskler

- **Performans:** 30 günlük `GROUP BY` ve ilk yanıt `LATERAL` + `NOT EXISTS` sorgusu mesaj sayısıyla büyür; ilk yanıt penceresi 7 günle sınırlı (mevcut sorguyla aynı sınıf). İndeks yok; ölçüm test planında, çare yukarıdaki migration tetikleyicisi veya önbellek.
- **Geriden tamamlanan mesajlar (`backfill.ts`)** `sent_at` ile geçmiş güne yazılır; günlük hacim sonradan değişebilir ve ilk yanıt süresi sapar (ADR-016 aynı sınırı kabul eder). Arayüz "yaklaşık" der; performans aracı değildir.
- **`sent_at` WhatsApp'ın verdiği zamandır**, sunucu saati ve sunucu saat dilimi sapmaları gün sınırında kayma yaratabilir; gün sınırı `AT TIME ZONE 'Europe/Istanbul'` ile DB'de hesaplanır (DB saat diliminden bağımsız).
- **Veri yok ile sıfır karışması:** `since` alanı bu yüzden zorunlu; kurulumdan önceki günler 0 çizilmez.
- **Telefondan gidenler** `out` sayımına ve ilk yanıt süresine dahildir (kimin yazdığı kaydedilmez). Raporlar hat/panel "ekip performansı" olarak değil mesaj hacmi olarak sunulur.
- **Küçük örnek:** `total` az iken medyan/dağılım yanıltır; arayüz `total` düşükse (ör. < 5) uyarı notu gösterir (öneri).
- **Yetki açığı riski:** iki yolun `ADMIN` listesine eklenmemesi; test kilitler. Listeye `/api/reports/*` joker desteği yoktur, yollar tek tek eklenir.
- **Tanım çoğalması:** ilk yanıt SQL'i iki yerde farklı evrilirse Kullanıcılar ile Raporlar çelişir; ortak parça + ortak test (karar 1).
- **Sandbox kapsamı:** bulut mimarisindeki raporlama (`docs/rapor/` v2.1) ve çok kiracılı saklama kararları bu ADR'de çözülmez; K17 çok kiracılığına geçişte sorgular `organization_id` ile zaten süzülür ama yetki modeli ADR-006 ile yeniden değerlendirilir.

## Test planı (önce test, sonra kod)

- Saf birleştirme (`reports.test.ts`): gün listesi boş günlerle tamamlanır; `since` öncesi işaretlenir; kova sınırları (tam 15 dk ve tam 60 dk hangi kovaya düşer, sabitler `wait-levels.ts`'ten); medyan çift/tek sayıda.
- Gerçek PostgreSQL entegrasyon testi (`activity` deseni, sahte veri): Istanbul gün sınırı (23:59/00:01 +03), `in`/`out` ayrımı, başka örgüt verisinin dışlanması, `days=7` ve `30` pencere kenarı, ilk yanıt tanımının `activity.firstResponse()` ile aynı örnekte aynı süreyi vermesi (çelişki testi).
- Rota: anonim 401; danışman 403 `forbidden` (her iki uç); yönetici 200; `days=1`, `days=abc`, `days=7&x` → 400 / yok sayma; `Cache-Control: no-store`.
- Gizlilik: yanıt anahtar beyaz listesi (telefon, chat_id, metin, ad yok); sorgularda `body`/mesaj metni sütunu seçilmediği kod incelemesi/regex testiyle sabitlenir.
- Performans: yerel sahte veride (örn. 50 bin mesaj) iki sorgunun süresi PR'a yazılır; eşik aşılırsa migration önerisi ayrı ADR/PR.
- Arayüz (`domain/reports.ts` saf): hata/boş durumlar (sohbet yok, uç hatası kart bazında).

## Sorular (ürün sahibine)

1. İlk yanıt dağılımı yalnız mevcut 15/60 dk eşiklerini kullanır (yeni eşik yok). Daha ince kova (ör. <5 dk) istenir mi? Önerilen: hayır, eşikler tek kaynakta kalsın.
2. Yönetici rapor okumaları audit'e yazılsın mı? Önerilen: hayır (mevcut salt okunur yönetici uçlarıyla tutarlı); gerçek veri aşamasında ADR-007 kapsamında yeniden bakılır.
3. Hat/kullanıcı filtresi gerekir mi? Önerilen: şimdilik yok (hat başına kart mevcut veriyle çizilir).
