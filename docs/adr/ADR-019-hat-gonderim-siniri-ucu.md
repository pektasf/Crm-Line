# ADR-019: Hat başına gönderim sınırı ucu (dilim 4a, salt okunur)

Durum: ÖNERİLDİ (2026-12-11). Dayanak: K41, K32 (gönderim sınırları), K16, ADR-011, ADR-016, `docs/design/tasarim-sozlesmesi.md` §4-4, §6, §9-3, §9-4. Kapsam: yalnız `apps/sandbox`, yerel, gerçek hasta verisi yok (K34). **Migration: gerekmez** (gerekçe aşağıda). Kod bu ADR ile yazılmaz; uygulama ayrı PR'dır.

## Karar

1. **Çubuk `sentToday` ile çizilmez.** `sentToday` (`activity.ts` `today()`) takvim günü (Europe/Istanbul) içinde hattın **tüm** giden mesajlarını sayar: panelden gidenler ve telefondan elle gönderilenler dahil. Gönderim sınırı ise yalnız **paneldeki gönderim kapısını** (`sender.ts`) bağlar. Telefondan gönderilen mesaj sınırı tüketmez ve kapıdan geçmez. Bu iki sayı farklı şeyi ölçer; "62 / 100" gibi bir çubukta ikisini karıştırmak, kapı hâlâ açıkken "sınırda" ya da kapı "limit" derken çubuğun boş görünmesine yol açar. `sentToday` Hatlar'da "Bugün gön./alın." olarak kalır (§4-3).
2. **Tek doğruluk kaynağı kapının kendi sayaçlarıdır.** `createSender` zaten hat başına gönderim zamanlarını tutar (`counters`, kalıcı: `data/send-counts.json`) ve sınırı bunlarla uygular. Uç aynı verilerden **salt okunur** türetilir; ikinci bir sayaç, DB sayımı veya önbellek yazılmaz.
3. **`Sender` arayüzüne salt okunur bir okuma eklenir** (öneri adı `usage()`): hat kimliği → gönderim zamanlarından hesaplanan özet. Okuma sayaç dizisini **değiştirmez** (budama yapmaz; süzerek sayar), `busy`/kilit durumunu etkilemez, kapıyı açıp kapatmaz.
4. **Uç:** `GET /api/sending/limits` (öneri; `ADMIN` kümesine eklenir). Yanıt (yalnız sayı ve zaman, kimlik olarak yalnız hat kimliği):
   - `limits`: `{ perHour, perDay, minGapMs }` (`LIMITS` sabitinden; `maxLength` de verilebilir).
   - `enabled`: gönderim kapısı açık mı (`sender.enabled()`), kapatma anahtarı açıkken `false`.
   - `lines[]`: her hat için `{ lineId, sentLastHour, sentLast24h, remainingHour, remainingDay, nextSlotAt }`. `remaining*` = `max(0, limit - sayı)`; `nextSlotAt` = sınır dolduysa en eski kaydın düşeceği an (ISO), yoksa `null`. Hiç gönderimi olmayan hat 0 ile döner (tüm hatlar listelenir; hat listesi `lines` deposundan alınır, sayaç anahtarı olmayan hat için sıfır).
5. **Sayım penceresi kayan 24 saattir, "bugün" değildir.** Kapı `now - t < 86_400_000` ile süzer; sınır takvim gününe bağlı değildir. Arayüz metni bu yüzden "Son 24 saatte panelden gönderim" olmalıdır; sözleşmedeki "Bugün gönderim" başlığı **değişmelidir** (soru 1). Telefondan gidenler çubuğa girmez; sütun başlığına/yardım metnine "yalnız panelden" yazılır. İstenirse hat başına ayrı ve etiketli ikinci sayı (`sentToday`) yan yana gösterilebilir ama aynı çubukta toplanmaz.
6. **Yetki:** yönetici dışına 403 (`{ code: "forbidden" }`). `ADMIN` kümesi yol listesidir (`app.ts`); yeni yol eklenmezse uç **her oturumlu kullanıcıya açık kalır**. Bu nedenle test zorunludur (aşağıda). Anonim: 401. Yanıt `Cache-Control: no-store` (genel `onRequest` kancası zaten ekler).
7. **Danışman** hat sınırını bu uçtan görmez (K36, A1 açık nokta §9-6). Danışmana kalan hak göstermek ayrı karar ister.
8. **OpenAPI:** `docs/api/openapi.yaml` bulut mimarisinin taslağıdır ve sandbox uçlarını içermez (örn. `/api/users/activity`, `/api/ops` yok). Bu uç da oraya eklenmez; tür tanımı `apps/sandbox/src/api-types.ts` (veya `activity-types.ts`) içinde yaşar ve arayüz aynı tipi içe alır.

## Neden

- Kapı, sınırı panel gönderimlerine uygular; çubuğun amacı yöneticiye "bu hat panelden daha kaç mesaj gönderebilir" sorusunu doğru yanıtlamaktır (K32 sınırları, K16 numara kısıtlama riski). Yanlış sayı, ya yanlış güvence ya gereksiz alarm üretir.
- Sayaç zaten diskte ve kapı kararı onunla verilir; aynı veriyi okumak "iki gerçek" riskini ortadan kaldırır (tasarım planı: "tek doğruluk kaynağı").
- DB'den yeniden sayım mümkün değildir: `messages` tablosunda mesajı panelin mi telefonun mu gönderdiği kaydedilmez (ADR-011, ADR-016 §3).

## Alternatifler

- **`sentToday / perDay` hesaplamak (yalnız arayüz):** reddedildi. Telefondan gidenler dahil olduğu için sınırı olduğundan çok gösterir; ayrıca takvim günü ile kayan 24 saat farklıdır (§9-3, §4-4 zaten "sentToday ile hesaplanmaz" diyor).
- **`messages`'a "panelden mi" sütunu ekleyip DB'den saymak:** migration + append-only tablo + geriye dönük veri yok. Gereksiz; ayrıca sayaç yine kapının sayacı olurdu.
- **Sınırı yalnız hata metninden öğretmek ("limit" yanıtı):** yönetici sınır dolmadan göremez; reddedildi.
- **Uç `/api/lines` yanıtına alan eklemek:** danışman da `/api/lines` çağırır (`linesFor`); alanın danışmandan süzülmesi unutulursa sızar. Ayrı, yalnız yönetici ucu daha güvenli.
- **SSE ile anlık yayın:** gereksiz; çubuk Hatlar sayfasının mevcut yoklamasıyla yenilenir.

## KVKK ve kural etkisi

- Yanıtta telefon numarası, chat_id, mesaj metni, kişi adı yoktur; yalnız hat kimliği ve sayılar. Gerçek veri yok (kural 1, K34).
- `messages` ve `audit_logs`'a yazma/güncelleme yok (kural 2). Uç salt okunur; **audit satırı yazılmaz** (mevcut salt okunur yönetici uçları `/api/users/activity`, `/api/ops` ile aynı).
- Kural 3: yeni migration yok. Kural 4: yetki sunucuda, yol listesinden. Mimari ilkeler (chat_id kalıcı, chat ≠ hasta, sahiplik tarihçeli, erişim hesaplanır, Zoho merge chat_id'yi değiştirmez) etkilenmez; uç sohbetle ilgili değildir.
- Hukuk teyidi gerekmez (kişisel veri işlenmiyor); yine de sınır sayaçlarının kalıcı dosyası sandbox yedeğine girmez (ADR-016 O3), değişmez.

## Migration

**Migration: gerekmez.** Veri `data/send-counts.json` (`json-file.ts`) içinde mevcuttur; DB'ye dokunulmaz.

## Riskler

- **Sayaç dosyası kaybolur/silinirse** hatlar 0 görünür ve kapı da sınırı unutur (mevcut risk; uç bunu büyütmez ama gizlemez). Dosya bozuksa `json-file.ts` açılışta hata verir (sessiz sıfırlanmaz).
- **Başarısız gönderim de sayılır:** kapı zamanı gönderimden önce yazar (yarıda kapanırsa aşılmasın diye). Çubuk "gönderilen" değil "kapıdan geçen deneme" sayısını gösterir; metin bunu abartmamalı.
- **Hat kimliği eşleşmesi:** sayaç anahtarı `lineOf(target)` = WAHA oturum adı (`to.session`), hat listesindeki `id` ile aynı olduğu **doğrulanacak** (`main.ts` `lineOf`, `lines` deposu). Farklıysa uç yanlış hatta 0 gösterir; entegrasyon testi bunu yakalar.
  - **Doğrulandı (kod okuyarak, uygulama PR'ı):** sayaç anahtarı `lineOf(target)` = `to.session` = `channels.session_name` (`main.ts`, `store.ts` `lines()` `session`); hat `id` ise `channels.id` UUID'sidir ve **farklıdır**. Uç sayaçları `line.session` ile okur, yanıtta `lineId = line.id` verir; `usage()` sayaç anahtarı (oturum adı) alır. Test: `app.test.ts` (id `hat`, oturum `default`).
- **Çok kopya/sunucu:** sayaç tek süreç/tek dosyadır. Birden çok sandbox kopyası aynı numarayı kullanırsa sayı eksik görünür (ADR-016 aynı sınırı kabul eder).
- **`ADMIN` listesine eklemeyi unutmak** yetki açığıdır (yukarıda); test bunu kilitler.
- **Sınırlar bulut sürümünde farklıdır** (WhatsApp Cloud API kalite katmanları ayrı bir konudur, **doğrulanacak**, `docs/dogrulama/`); bu ADR yalnız sandbox kapısını kapsar. Cloud kanalı için aynı uç adı/anlamı varsayılmaz.
- **Metin/ölçü uyuşmazlığı:** sözleşme §4-4 ve §6 satırı "Bugün gönderim" ve "Gönderim sınırları" diyor; kayan 24 saat gerçeği yansıtmazsa yanıltır (soru 1).

## Test planı (önce test, sonra kod)

- Birim (`sender.test.ts`): `usage()` boş hat için 0; 24 saat sınırında (`t = now - 86_400_000` düşer, bir ms önce kalır); saat penceresi; `remaining*` negatif olmaz; `nextSlotAt` doğru; `usage()` çağrısı dizileri değiştirmez ve sonraki `send` davranışını etkilemez.
- Rota (yönetici dışı): anonim 401; danışman 403 `forbidden`; yönetici 200; `Cache-Control: no-store`.
- Şekil: yanıtta telefon, chat_id, metin alanı yok (JSON anahtar beyaz listesi testi); tüm hatlar listelenir, sayaçsız hat 0.
- Entegrasyon: kapı ile sayaç tutarlılığı (30. gönderimden sonra `remainingHour = 0` ve kapı `limit` döner); kapatma anahtarı açıkken `enabled: false`; sayaç anahtarı = hat `id` eşleşmesi.
- Arayüz saf fonksiyon testi (`domain/`): ton eşikleri (<%80 neutral, %80–99 caution, %100 danger), `remainingDay = 0` iken "Sınırda".

## Sorular (ürün sahibine; yanıt gelmeden başlık/metin sabitlenmez)

1. Çubuk başlığı "Bugün gönderim" yerine "Son 24 saatte panelden gönderim" olarak değiştirilsin mi? (Önerilen: evet; sınır takvim gününe değil kayan 24 saate bağlı.)
2. Telefondan gönderilenleri ayrıca göstermek ister misiniz (ayrı, etiketli "Bugün toplam giden", çubuğa katılmadan)? Önerilen: hayır, Hatlar'daki "Bugün gön./alın." yeterli.

## Not (2026-12-11, K45)

- Gönderim sınırı metni (saatte 30, günde 100, hat başına) Hatlar yardım kartında ve kullanım kılavuzunda `sender.ts` `LIMITS`'ten üretilir (`domain/lines.ts` `SENDING_RULES`; test sunucu sabitiyle karşılaştırır). Sayılar elle yazılmaz.
- Arşivlenmiş (kaldırılmış) hat `/api/sending/limits` listesinde ve gönderim hedeflerinde yer almaz (`lines()` ve `replyTarget` arşivi dışlar); o hattın sohbetine yanıt `no_target` döner.
