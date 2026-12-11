# ADR-021: Danışmanın kendi sohbetlerini görmesi ve yanıtlaması (sandbox)

Durum: ONAYLANDI (2026-12-11, ürün sahibi; açık sorular 1-8 aşağıdaki "Kapanan sorular" bölümüyle kapandı, madde metinleri bu kararlara göre güncellendi). **Kritik alan (erişim/yetki, audit, WhatsApp gönderimi): birleştirmeden önce insan gözden geçirmesi şart (AGENTS.md).** Dayanak: K43 (ürün sahibi sözlü kararı, 2026-12-11), K15, K27, K36, K38, ADR-006, ADR-011, ADR-015, ADR-016, ADR-020, `docs/design/tasarim-sozlesmesi.md` §8-4 ve §9-6. Kapsam: yalnız `apps/sandbox` ve `apps/web`, yerel, gerçek hasta verisi yok (K34). **Migration: gerekmez.** Uygulama: `apps/sandbox/src/chat-access.ts` (+ testler), PR `feat/danisman-erisim`.

**Güncelleme (2026-12-11, güvenlik sertleştirmesi, PR `fix/sandbox-sertlestirme-b7`):** (a) K44: yönetici içerik okuması da `chat.open` yazar (kullanıcı+sohbet başına dakikada bir); `GET /api/chats/:id/info` her rolde `chat.info` yazar (dakikada bir). Karar 5'teki "yönetici okuması sonra" bununla kapandı. (b) B13: okundu işareti `GET /api/state?read=1` yerine `POST /api/chats/:id/read` (aynı sahip kuralı, Origin denetimi); GET artık durum değiştirmez. (c) B14: kullanıcı başına en çok 6 açık SSE bağlantısı, aşınca en eskisi kapanır. (d) B7: `app.ts` rota sınıfları (`PUBLIC`, `ADMIN`, `USER`) kayıtlı tüm rotaları kapsar; sınıfsız rota rolden bağımsız 403 alır.

## Bağlam (mevcut durum, kod okundu)

- `apps/sandbox/src/app.ts` `ADMIN` kümesi içerik uçlarını yöneticiye kilitler: `/api/events`, `/api/media/:id`, `/api/chats/:id/{avatar,history,info}`, `/api/reply`, `/api/reply-file`, hat, kullanıcı, ops, Zoho, kapatma anahtarı uçları. Süzgeç yol bazlıdır (`request.routeOptions.url`), rolü `onRequest` kancası denetler.
- Danışman için `/api/state` yalnızca `lines` döner (kendi hattı: `l.userId === user.id`); `chats`, `messages`, `tags` boştur (K36-1, A1).
- Zaten var olan parçalar: `store.listChats(userId)` hat sahibine göre süzer; `notes-routes.ts` `ADMIN` dışındadır ve kendi erişim kuralını uygular (ADR-015): erişim sohbetin **mevcut sahibine** (`chat_owners`, `valid_to IS NULL`) bağlıdır; sahip yoksa hat danışmanı yedektir; eski sahip 404 alır; hattı kendisinin olup sahibi başkası olan danışman yazmada 403 `not_owner` alırdı (K43 ile kalktı, devirde 404). Danışman sohbet kimliğini bilmediği için bu uçlara fiilen ulaşamaz.
- **Boşluk (açılmadan önce kapanmalı):** `GET /api/media/:id` yalnız `mediaOf(id)` bakar, sohbet erişimi denetlemez (bugün yalnız `ADMIN` koruması vardır). `POST /api/reply*` yalnız `chatOf(id)` varlığına bakar, kullanıcı-sohbet ilişkisine bakmaz. `/api/state` yönetici dalı `tagIdsByChat()` ve `ownerHistory` süzmez. `zohoNote`, `backfillNote`, `firstTransfer`, `syncError` (Zoho hata metni) genel durum bilgisidir. Bu uçlar `ADMIN`'den çıkarılırsa her danışman her sohbeti okur ve yazar: açma işlemi tek başına yapılamaz, aşağıdaki merkezî erişim kuralıyla birlikte yapılır.

## Karar

1. **Tek erişim kuralı (tek yer, tüm uçlar aynısını çağırır).** `access(user, chatId)` işlevi (öneri: `chat-access.ts`; `notes-routes.ts` içindeki mevcut `access` oraya taşınır, davranışı değişmez) üç değer döner: `none`, `read`, `send`.
   - Yönetici: her sohbet `send`.
   - Danışman `read`: sohbetin **mevcut sahibi** (chat_owners, valid_to IS NULL, kullanıcı sahipli) kendisi; sahip kaydı yoksa (veya ekip sahipliyse) sohbetin **hattı** (`channels.owner_user_id`) kendisi. Devir sonrası eski sahip erişimi **anında** kaybeder (404); eski notları silinmez.
   - Danışman `send` = `read` (karar 2): devredilmiş sohbette yeni sahip başkasının hattında da yazar (devri yönetici yaptığı için serbest). Mesaj sohbetin **hattının** numarasından gider; hat kovası (saatte 30 / günde 100) ortaktır; audit danışmanın kimliğiyle yazılır. Üç değerli tür (`none/read/send`) ileride ayrılırsa çağıranlar değişmesin diye korunur; bugün işlev yalnız `none` ve `send` döner.
   - Hattı olmayan (`userId` boş, "Ortak hat") sohbeti yalnız yönetici görür (sahip kaydı olsa bile).
2. **Açılan uçlar (danışman, yalnız `read`/`send` kapsamındaki sohbet):**

   | Uç | Danışman | Kural |
   | --- | --- | --- |
   | `GET /api/state` | açılır | `chats = listChats(user.id)` + sohbet sahibi süzgeci (madde 1); `messages` yalnız `read` sohbet; `tags` listesi aynı, `tagIds` yalnız görünür sohbetler; `lines` mevcut davranış (kendi hat) |
   | `GET /api/events` (SSE) | açılır | madde 5 |
   | `GET /api/media/:id` | açılır | medya -> mesaj -> sohbet zinciriyle `read`; yoksa 404 |
   | `GET /api/chats/:id/avatar` | açılır | `read`; yoksa 404 |
   | `GET /api/chats/:id/info` (telefon) | açılır | `read`; yoksa 404. Danışman zaten kendi hattında numarayı görür; (karar 4) |
   | `GET /api/chats/:id/history` (sahip geçmişi) | açılır | `read`; yoksa 404. Meslektaş adlarını ve zamanları taşır; (karar 4) |
   | `GET/POST /api/chats/:id/notes`, `PUT/DELETE /api/chats/:id/tags/:tagId` | zaten `ADMIN` dışı | mevcut `reach/access` kuralı, merkezî işleve bağlanır; davranış aynı kalır |
   | `POST /api/reply`, `POST /api/reply-file` | açılır | `send`; yok: `no_target` (madde 3). `not_owner` 403 kalktı (send = read) |
   | okundu (`state?chat=&read=1`) | açılır | yalnız `send` sahibi `markRead` yapar (mevcut: `userId` boş veya eşit); yönetici izlemesi sayacı sıfırlamaz (değişmez) |
   | `GET /api/canned`, `POST/DELETE /api/canned` | zaten açık | değişmez (kişisel; ortak yanıtı yalnız yönetici) |

3. **Hata kodu: sızıntı ayrımı.**
   - Sohbet var ama kullanıcı için `none`: **404** (boş gövde). Sohbet kimlikleri UUID'dir; var/yok ayrımı verilmez (mevcut `notes-routes` ve `media/avatar` deseni). Bu, başka hattın sohbetine erişimde 403 değil 404 demektir.
   - **403 yalnızca iki durumda:** (a) yol yönetici-yalnız (`ADMIN`, rol denetimi, yolun varlığı sır değil), (b) şimdilik yok: `read` ile `send` ayrışmadığı için `not_owner` 403 kalktı (ADR-015'teki eski davranışın yerine devirde hat sahibi 404 alır). `/api/reply` ve `/api/reply-file` bugün 200 + `{result:"no_target"}` döner (sonuç gövdede); danışman için erişimsiz sohbet de aynı `no_target` olur, 404 ile karıştırılmaz ve "yok" ile "erişimin yok" ayırt edilmez.
   - Erişim kontrolü dosya/medya okumadan, WAHA çağrısından ve DB'de içerik sütunu açmadan **önce** yapılır (zamanlama farkı sızıntısı en aza iner).
4. **Yönetici-yalnız kalanlar (değişmez, `ADMIN`):** Takip (`/api/users/activity`), Kullanıcılar (`/api/users*`, `reset-password`; kendi parolası `/api/password` mevcut), Raporlar (`/api/reports/*`, ADR-020), Ayarlar ve gönderim sınırı (`/api/sending`, `/api/sending/limits`, ADR-019), Hatlar yönetimi (`/api/lines*`, QR, bağlan/kes, `gaps`), `/api/ops`, `/api/kill-switch`, `/api/owner-sync`, Zoho durum/bağlan/kes, `POST /api/tags`, `PATCH /api/tags/:id`, ortak hazır yanıt. Danışmanın kendi hat durumu `/api/state.lines` içinde kalır.
5. **Canlı olaylar ve yoklama (SSE, `/api/state`).** Mevcut SSE gövdesi yalnızca `data: change` taşır, veri yoktur ve her olayda istemci `/api/state`'i yeniden çeker. Bu yüzden: (a) `/api/events` danışmana açılır **yük taşımadan** kalır (kimlik, hat, sohbet, sayaç eklenmez); (b) içerik sızıntısı yoktur çünkü her yenileme madde 2'nin süzgecinden geçer; (c) kalan sızıntı **zamanlama meta verisidir**: danışman başka hatta bir şey olduğunu "değişti" sinyalinden çıkarabilir. Kabul edilir (sandbox, küçük ekip). Sıkılaştırma: `changes.notify(lineId?)` ile olayı yalnız ilgili hattın ve yöneticilerin bağlantısına yollamak; ilk dilimde yapılmaz (karar 6). Yoklama yedeği (SSE kopunca) aynı `/api/state` ucunu çağırır, ayrı yetki yolu yoktur. Askıya alınan kullanıcının oturumu kapanır; açık SSE bağlantısı da oturum süresi dolunca/yenilenince kesilmelidir (test, madde Test planı).
6. **Sızdırılmaması gerekenler (danışman yanıtlarında):** WAHA oturum adı ve ham `session`, token/anahtar/HMAC, içerik şifreleme anahtarı, Zoho OAuth belirteçleri ve bağlantı bilgisi, başka hattın QR'ı, `syncError` ham hata metni (genel "Zoho'ya yazılamadı" ile sınırlanır; ham metin yalnız yönetici), `zohoNote`/`backfillNote`/`firstTransfer` (genel durum; yönetici), kullanıcı e-postaları ve rolleri (`/api/users`), başka danışmanın kişisel hazır yanıtları.
7. **WhatsApp ve Zoho yetkisi.**
   - **WhatsApp gönderimi:** K32 kapıları aynen geçerli ve kullanıcıdan bağımsız: kapalı başlar, kapatma anahtarı, yalnız karşıdan mesaj almış birebir sohbet, elle tek tek, hat başına saatte 30 / günde 100. Sayaç **hat başınadır**: danışman ve yönetici aynı kovayı tüketir; danışman limiti aşarsa yönetici de gönderemez (bilinçli, K16 numara koruması yetkiden bağımsızdır). Genel `sending` açma/kapama anahtarı yöneticidedir; danışman yalnız durumunu salt okunur görür.
   - **Zoho:** danışman Zoho'ya hiçbir ayar uç noktası kullanamaz; Lead açma, alan yazma, sahip senkronu sistem işleridir (kullanıcı yetkisiyle değil, K19/K24/K40), danışmanın yanıtı Zoho'ya mesaj olarak aktarılmaz (K5/K13/K40). Lead bağlantısı (`leadUrl`) yalnız bağlantıdır; Zoho'daki erişim Zoho'nun kendi yetkisinden gelir, platform yetkisi Zoho'ya geçmez (kural 4).
   - **Sahip değişimi (K36-5, K20):** Zoho'da Lead sahibi değişirse `chat_owners` yeni satır olur; erişim madde 1'e göre **anında** yeniden hesaplanır (istek başına, önbellek yok). Eski sahip kapanış anından sonra sohbeti, mesajları, medyayı, notları ve etiketleri görmez (404). Yeni sahip sohbetin **tüm geçmişini ve eski ekip notlarını** görür (ADR-015, "sonraki sahipler eski notları görür"); `admin` görünürlüklü notlar yalnız yöneticide kalır. Eski sahibin yazdığı notlar silinmez ve yazar adıyla kalır. Eski sahibin açık oturumundaki ekran bir sonraki yoklamada/SSE'de boşalır; ekranda kalan önceden çekilmiş veri tarayıcıda kalabilir (tarayıcı önbelleği `no-store`, kabul edilen sınır).
8. **Audit ve KVKK.**
   - Mevcut audit korunur: `message.send`, `message.send_file`, `note.create`, `chat.tag_add/remove`. Bunların hepsi artık danışman kimliğiyle de yazılır.
   - **Yeni:** (a) `chat.open` danışman bir sohbetin içeriğini açtığında, (kullanıcı, sohbet) başına en çok 10 dk'da bir (bellek içi sınır; audit zinciri şişmesin, hash zinciri tek yazar); yönetici okumaları bugünkü gibi yazılmaz (ADR-020 ile tutarlı), ancak (karar 5) bunun yönetici için de istenip istenmediği. (b) `access.denied` danışman başka hattın/sahibin sohbetine kimlik vererek eriştiğinde (404 veya `not_owner` 403), kullanıcı başına dakikada en çok 1; sohbet kimliği `chat_id` olarak yazılır, ancak metin ve telefon yazılmaz. `audit_logs.action` serbest metindir (0001'de CHECK yok), **migration gerekmez**; `audit` işlevi `chat_id`'yi (UUID) zaten alır.
   - **KVKK:** danışmanın okuması, sağlık verisi içeren sohbetin çalışan tarafından görülmesidir; K14/K18 politikası (çalışan aydınlatması/yazılı onayı) ve hukuk teyidi (K31: ertelendi) bu ADR ile **karşılanmış sayılmaz**. Yalnız sahte veri (kural 1, K34); gerçek hasta verisi, pilot ve dağıtım K1 ve hukuk teyidi öncesi kapalıdır. Danışmanın erişimi **en az yetki**: yalnız kendi sohbeti, yönetici içeriğine (admin notu) kapalı. Hedef çok kullanıcılı ürünün rolleri (K27: takım lideri kapsamı, KVKK sorumlusu, ADR-006 MFA/WebAuthn) bu ADR'de **uygulanmaz**; gerçek veri öncesi ADR-006 gerekir (ADR-013/016 ile aynı sınır).
   - Kural 2: `messages` ve `audit_logs` yalnız okunur/eklenir; UPDATE/DELETE yok. Not silinmez.
9. **Arayüz (`apps/web`).** Danışman rail'i: Gelen kutusu, Hattım (MyLine), Hazır yanıtlar/ayar olarak yalnız kendi parolası; **Takip, Kullanıcılar, Raporlar, Ayarlar (sistem), Hatlar yönetimi rail'de gizlenir** (gizleme yardımcıdır, güvenlik 403/404 ile sunucudadır). Gelen kutusu danışmanda hat süzgecini ve "Hat" sütununu göstermez (tek hat, sahibi kendisi); sahibi/geçmiş çekmecesi mevcut davranışı korur. Yönetici-yalnız eylemler (genel gönderim anahtarı, admin notu, "Müdahale et" şeridi) danışmanda çizilmez; danışmanda mod çubuğu doğrudan Not/Yanıt olur ("Müdahale et" yönetici başkasının hattına girerken gereken onay adımıdır). `send` yoksa (devir sonrası yeni sahip) yanıt alanı kapalı ve "Bu sohbet başka bir hattan yürüyor; yanıt için yönetici" gibi bir metin gösterilir (söz dizimi ayrı karar). **MyLine yeniden rolü:** gelen kutusu geldiğinde MyLine "hat durumu + bekleyen sayısı + parolam + çıkış" özet sayfasına döner (KPI: hat durumu ve kendi `waitingChats`, §8-4 ve A1 çözülür); mesaj içeriği MyLine'da gösterilmez, içerik yalnız Gelen kutusundadır. Sözleşme §8-4 ve §9-6 bu ADR onaylanınca güncellenir (ayrı docs PR).

## Neden

- Ürün sahibi kararı (K43): kullanıcılar kendi sohbetlerini görmeli. Yöneticinin tüm hatları izlediği MVP amacı (K35) değişmez; danışmanın kendi işini yapabilmesi ve yanıtlayabilmesi ürünün ikinci yarısıdır (K36-1, K35 "danışman arayüzü sonraki aşamada").
- Erişimi tek merkezî işleve bağlamak, `ADMIN` listesinden çıkarılan her yolun unutulmuş bir sohbet denetimi yüzünden sızdırmasını önler (bugünkü `media` ve `reply` boşluğu tam bu sınıftan).
- 404, var/yok sızıntısını önler; 403 yalnız zaten bilinen şey için kullanılır (ADR-015 deseni).
- SSE'yi yük taşımadan bırakmak, içerik yolunu tek süzgece (`/api/state`) indirger.
- Sahip değişiminde ADR-015 kuralını tutmak notlar, sohbet ve etiketler arasında tutarlı tek mantık verir.

## Alternatifler

- **Yalnız hat sahibi (`line.userId`), sahip kaydını yok saymak:** daha basit, ancak K36-5 (Lead sahibi değişince sohbet sahibi değişir) ile çelişir: eski sahip yeni sahibin sohbetini görmeye devam eder, yeni sahip göremez; ADR-015 (eski sahip 404) bozulur. Reddedildi; (karar 1) ile ürün sahibine soruldu; (b) seçildi.
- **Danışmana tüm uçları açıp `ADMIN` listesini silmek:** reddedildi, sohbet bazlı denetim eksik uçları açar.
- **Satır düzeyi güvenlik (RLS) ile erişimi veritabanına taşımak:** gerçek veri/çok kiracı aşaması için doğru, ancak migration ve `izgi_app` rol/oturum tasarımı gerektirir; sandbox kapsamı dışı, ADR-006 ile ele alınır.
- **403 ile erişimsiz sohbeti bildirmek:** hata ayıklamayı kolaylaştırır, ama sohbet varlığını sızdırır; reddedildi.
- **SSE olaylarını hat bazında süzmek hemen:** daha az meta veri sızıntısı, ama `Changes` yayıncısı ve testler büyür; sonraya.
- **Danışmana ayrı panel/uygulama (Zoho widget, K35):** hedef ürün; bu ADR sandbox panelinde aynı kuralı yürütür, widget aynı erişim servisine bağlanır (kural 4).

## Riskler

- **Yetki açığı (yüksek):** `ADMIN` listesinden çıkarılan her yol sohbet denetimi taşımazsa danışman başka hattı okur/yazar. Önlem: madde 1'in merkezî işlevi + her uç için "başka hat" testi + `app.ts` `ADMIN` satırlarının değiştiği yolların listesi PR'da. Üç doğrulanmış açık: medya, reply, `tagIds`.
- **Başkasının numarasından yazmak:** devir sonrası yeni sahip başkasının hattında da yazar (karar 2). Numara kısıtlama riski o hattın kovasını paylaşan herkese yayılır; audit "kim yazdı" belirsizliğini giderir (danışmanın kimliğiyle yazılır).
- **Hat başına tek gönderim kovası:** yönetici ve danışman aynı limiti tüketir (K16 numara koruması); danışman kovayı doldurursa yönetici "Müdahale et" yapamaz.
- **Meta veri sızıntısı:** SSE "değişti" sinyali ve `count`/sıra farkları başka hattın hareketini ima eder (karar 6).
- **Eski sahip ekranında kalan veri:** devir sonrası tarayıcıdaki mevcut sayfa bir sonraki yenilemeye kadar eski mesajı gösterir; sunucu tarafı kapanır, istemci önbelleği kapatılamaz.
- **`chat.open` audit hacmi:** sıklık sınırı (10 dk) ve zincir yazarının tek olması gerekir; sınır bellektedir, yeniden başlatmada sıfırlanır (kabul).
- **Devir sırasında yarış:** `chat_owners` kaydı kapanırken uçuştaki istek eski sahibe yanıt verebilir; istek başına hesaplama ile pencere tek isteğe iner.
- **Hattı olmayan sohbet:** danışmana görünmez; yönetici dışında kimse sahiplenemez (§9-7 karar bekler).
- **Danışmanın yönetici notu/diğer notu sızıntısı:** `listNotes(chatId, includeAdmin)` bayrağı `user.role === 'admin'` ile verilir; refaktörde yanlışlıkla `true` dönmemesi testle kilitlenir.
- **K27/K15 ile örtüşme:** takım lideri, CEO, KVKK sorumlusu rolleri ve içerik görme yetkisi ayrımı (rapor §13.2) sandbox'ta yoktur; bu ADR iki rolle (`admin`, danışman) sınırlıdır.
- **Gerçek veri riski:** bu açılış gerçek hastada KVKK yükümlülükleri doğurur (K14/K18/K31); kapalıdır.

## Test planı (önce test, sonra kod)

- **Erişim işlevi (saf, `chat-access.test.ts`):** yönetici `send`; sahip=danışman `read`+`send` (kendi hattı); sahip=danışman ama hat başkasında `read` ama `send` yok; sahip başkası, hat danışmanın: `none`; sahip yok, hat danışmanın: `read`+`send`; hat yok: danışman `none`. Eski sahip (`valid_to` dolu) `none`.
- **Rota, başka hat (her açılan uç için ayrı):** danışman A, sohbet B: `state?chat=B` `messages` boş ve `chats` B'yi içermez; `media/:id` (B'nin medyası) 404 ve gövde boş; `avatar`, `info`, `history`, `notes` GET/POST, `tags` PUT/DELETE 404; `reply`/`reply-file` `no_target` ve gönderim kapısı **çağrılmaz** (sahte gönderici sayacı 0); yanıt gövdelerinde B'nin metni, telefonu, `session` adı yok.
- **Admin değişmez:** yönetici her sohbette mevcut yanıtları alır (anlık görüntü karşılaştırması); `ADMIN` kümesi eşit olmalı değil, **yalnız bu ADR'de açılan yollar** farklı olmalı (küme farkı testi: açılmayanlar hâlâ danışmana 403: `users`, `users/activity`, `ops`, `kill-switch`, `owner-sync`, `lines/connect|disconnect|qr|gaps`, `sending`, `sending/limits`, `reports/*`, Zoho üç uç, `POST /api/tags`, `PATCH /api/tags/:id`).
- **Devir:** sohbet danışman A'dan B'ye geçer: A anında 404 (state, medya, not, etiket, reply); B önceki `team` notlarını ve geçmiş mesajları görür, `admin` notlarını görmez; B başka hattaysa da yazar (mesaj hattın numarasından gider, audit B'nin kimliğiyle); hat sahibi A devirde 404 alır.
- **Okundu:** danışman kendi sohbetini açınca `markRead`; yönetici başkasının sohbetini açınca sayaç değişmez (mevcut test korunur); danışman başkasının sohbetinde `read=1` ile sayaç değişmez.
- **SSE:** danışman bağlantısı açılır, gövde yalnız `retry`, `data: change` ve `: canli` satırları içerir (kimlik/hat/sayaç yok, regex testi); askıya alınan kullanıcının açık SSE'si kapanır; oturumsuz 401.
- **Sızıntı (token/anahtar):** danışmana dönen hiçbir yanıtta `token`, `secret`, `key`, `session`, `refresh`, `hmac`, `authorization` anahtarları yok (yanıt anahtar beyaz listesi); `syncError` ham metni yok; sunucu logu çağrılarında metin/telefon yok (`logError` yalnız kod).
- **Audit:** danışman gönderimi `message.send` yazar ve kimliği danışmandır; aynı sohbeti 10 dk içinde ikinci açınca ikinci `chat.open` yazılmaz; `access.denied` dakikada 1; `audit_logs` UPDATE/DELETE yolu yok (mevcut kısıt testi).
- **Gönderim kapıları:** danışman K32 sınırlarını aşamaz (saatte 30 / günde 100, kapalı başlar, kapatma anahtarı açıkken gönderemez); yönetici ve danışman aynı hat kovasını paylaşır.
- **Arayüz (`apps/web`):** danışman rail'i yalnız izinli öğeleri gösterir; yönetici-yalnız sayfaya doğrudan gidiş 403'te güvenli boş duruma düşer; `send` yoksa yanıt alanı kapalıdır; MyLine içerik göstermez.
- **Gizlilik taraması:** yeni kodda sahte veri dışında telefon/ad yok (kural 1).

## Migration

**Gerekmez.** Gerekçe: `channels.owner_user_id`, `chat_owners` (tarihçeli, `valid_to`), `chat_notes.visibility`, `audit_logs.action` (serbest metin) mevcut; `listChats(userId)` hazır. Medya -> sohbet zinciri mevcut `messages`/`message_media` bağlarıyla çözülür (**doğrulanacak:** `mediaOf` sorgusu sohbet kimliğini veriyor mu; vermiyorsa yeni sorgu, şema değil). Erişim için `chat_owners (chat_id) WHERE valid_to IS NULL` sorgusu her istekte çalışır; yavaşsa indeks gerekir, o durumda **yeni dosya + ayrı PR + insan onayı** (kural 3; bu ADR onu önceden onaylamaz).

## Uyum kontrolü

- `docs/rapor/` v2.1 §13.2 ("içerik görme ayrı yetki"): bu ADR danışmana yalnız kendi sohbet içeriğini verir; CEO istisnası (K15-4) ve takım lideri kapsamı (K27) sandbox'ta yoktur. Kural dışı bir genişleme olarak değil, "sahip kendi sohbetini görür" ilkesi olarak okunur; hukuk/KVKK teyidi bekler.
- `docs/karar-kaydi.md`: K36-1 ("danışman yalnız hat durumunu görür; gelen kutusu yöneticidedir") **K43 ile kısmen değişir** (danışman kendi sohbetlerini görür; gelen kutusu hâlâ yöneticide **tam**dır). K36-2 gruplar MVP dışı; K36-5 sahip değişimi; K37 "Müdahale et" yönetici içindir; K38 iç not görünürlüğü; K15 gönderim yetkisi görme yetkisinden ayrıdır (burada `read` ve `send` ayrılmıştır); K35 widget hedefi sürer.
- `packages/database/migrations/`: şema değişmez; `chat_owners` tek güncel sahip kısıtı (kısmi tekillik) erişim hesabının dayanağıdır, **doğrulanacak** (0001-0006).
- `docs/api/openapi.yaml`: sandbox uçları bu taslakta yoktur (ADR-020 §7); eklenmez. Taslaktaki `owner` kapanınca erişim düşer (K2) ilkesiyle uyumludur.
- Mimari ilkeler: chat_id kalıcı UUID, yanıtta başkasının chat_id'si dönmez; chat ≠ hasta (erişim sohbete, hastaya değil); sahiplik tarihçeli (`chat_owners`); erişim hesaplanır (istek başına, saklanan izin yok); Zoho merge `chat_id`'yi değiştirmez ve erişim kuralı Lead kimliğine değil sohbete bağlıdır.

## Kapanan sorular (ürün sahibi kararı, 2026-12-11)

1. **Kendi sohbetlerim:** danışmanın kendi hattına bağlı sohbetler; devredilmişse mevcut sahibi (`chat_owners`, `valid_to IS NULL`) esastır, sahip kaydı yoksa hat sahibi. Devirde eski sahip anında 404, eski notlar silinmez.
2. **Devir sonrası gönderim:** yeni sahip başkasının hattında da yazabilir (`send` = `read`); numara hattın, kova ortak (K32/K16 kapıları aynen), audit danışmanın kimliğiyle.
3. **"Müdahale et":** danışmanda yok; kendi sohbetinde doğrudan Not/Yanıt. Danışman notu bırakır, yönetici okur; admin notu danışmana kapalı (ADR-015 aynen). "Müdahale et" yönetici içindir. Genel gönderim anahtarı yöneticidedir; danışman yalnız durumunu görür, kapalıyken "yönetici açtığında" uyarısı çıkar.
4. **Telefon ve sahip geçmişi:** kendi sohbetinde görünür.
5. **`chat.open` audit:** danışman için evet (10 dk sınırlı); yönetici okuması sonra (ADR-007).
6. **SSE:** hat bazında süzülmez, yük taşımaz. Kalp atışında oturum yeniden denetlenir (askıya alınan/süresi dolan kullanıcının bağlantısı kapanır).
7. **Hattı olmayan sohbet:** yalnız yönetici.
8. **Gönderim kovası:** ortak (hat başına).

## Önceki açık sorular (tarihçe; yukarıda kapandı) [KAPANDI]

S1. Hat mı, sahip mi? "Kendi chatlerim" = (a) yalnız kendi **hattımdaki** sohbetler mi (sahip kaydı yok sayılır), yoksa (b) **sahibi olduğum** sohbetler mi (Zoho'da Lead sahibi bana geçince başkasının hattındaki sohbet de bana görünür, benim hattımdan başkasına geçen kaybolur; ADR-015 ve K36-5 ile uyumlu)? Önerilen: (b), sahip kaydı yoksa hat. Yanıt: (b).
S2. Başkasının hattındaki devredilmiş sohbette yeni sahip yazabilsin mi (o kişinin WhatsApp numarasından gider)? Önerilen: hayır, yalnız okuma/not; yazmayı yönetici yapar.
S3. Danışmanın kendi sohbetinde "Müdahale et" benzeri bir adım istenir mi? Önerilen: hayır (kendi sohbeti), yönetici için kalır.
S4. Danışman kendi sohbetinde karşı tarafın telefon numarasını ve sahip geçmişini (meslektaş adları) görebilsin mi? Önerilen: numara evet, sahip geçmişi evet (yalnız kendi sohbeti).
S5. Danışmanın sohbet açma olayı (`chat.open`) audit'e yazılsın mı; yönetici okumaları da yazılsın mı (bugün yazılmıyor)? Önerilen: danışman evet (10 dk sınırlı), yönetici sonra (ADR-007).
S6. SSE "değişti" sinyali hat bazında süzülsün mü (başka hattın hareket zamanı ima edilir)? Önerilen: ilk dilimde hayır, sandbox'ta kabul.
S7. Hattı olmayan ("Ortak hat") sohbetleri kim görür? Önerilen: yalnız yönetici (§9-7).
S8. Danışman hat sahibi iken yönetici hat kovasını (saatte 30) doldurursa danışman gönderemez; hat kovası ortak mı kalsın, kişi başına ayrı kota mı? Önerilen: ortak (numara koruması hatta bağlıdır, K16).
