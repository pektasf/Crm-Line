# ADR-010: QR / bağlı cihaz kanal mimarisi (çok hatlı, çok kiracılı)
Durum: TASLAK (2026-12-06). **Ürün sahibi kararı, `security` incelemesi ve hukuk teyidi gerekli.** Kod ve migration yazılmaz (kural 3, 5); QR kodu T-23 + bu ADR + hukuk teyidi olmadan başlamaz (K12). Bağlı: K8, K12–K21, ADR-002, 005–009. Girdi: `docs/dogrulama/qr-kanal-dogrulama.md`, `qr-urunleri-kamuya-acik-yontemler.md`.

Etiketler: **[ÖNERİ]** onay bekler; **[AÇIK]** varsayım yapılmaz; **[D]** kaynakta doğrulandı, **[İ]** ikincil, **[?]** doğrulanamadı (kural 9). Sayılar öneridir, test hattında ölçülür. Hukuki görüş değildir.

Uyum notu: `docs/rapor/` altında dosya yok (T-28b; rapor §10.2 "QR yalnızca izleme" K13/K14 ile geçersiz). `docs/api/openapi.yaml` hat/oturum uç noktası içermiyor. ADR-007 0015–0017 numaraları ayrılı; bu ADR **0018'den** başlar. ADR-007 K4 "karantina, grup/status alınmaz" önerisi K18 ile **reddedildi**, ADR-007 revize edilmeli.

## 1. Kanal-bağımsız çekirdek
**İlke:** çekirdek (`chats`, `messages`, erişim, audit, Zoho) yalnızca normalize olay/komut bilir; Meta/WAHA farkı adaptörde kalır. `chat_id` bizim UUID'mizdir, kalıcıdır; chat ≠ hasta; Zoho merge `chat_id`'yi değiştirmez. Dış kimlikler (wamid, jid, LID, telefon) opak `kanal_ref`.

Zarf: `olay_id`, `channel_id`, `adapter_kind`, `alindi_ts` (bizim saat), `kaynak_ts` (istemci, güvenilmez), `gecmis` (bool).

| Olay (adaptör → çekirdek) | Ana alanlar |
|---|---|
| `mesaj_geldi` | `chat_ref`, `kanal_mesaj_id`, `gonderen_ref`, `grup_mu`, tür, metin?, medya[]?, yanıt? |
| `mesaj_gitti` | **`kaynak`: `platform`\|`telefon`\|`bilinmiyor`** (DB: `device`, ADR-007 ile aynı), `komut_id?` |
| `teslim_durumu` | bekliyor<sunucu<cihaz<okundu<oynatıldı; `hata` ayrı; yalnızca ileri |
| `oturum_durumu` | durum (3.1), neden?, `kisit_bitis?`, `qr_gerekli`; son geçerli kazanır |
| `gecmis_senkron` | parça no, ilerleme, `son_parca`, mesajlar (`gecmis=true`: bildirim ve Lead üretmez) |
| diğer | `grup_degisti`, `grup_uyesi_degisti`, `mesaj_duzenlendi/silindi` (yeni satır, kural 2), `kisit_uyarisi`; `durum_paylasimi` yer ayrılmış, **[AÇIK]** (4.4) |

Komutlar: `mesaj_gonder`, `hat_baslat/durdur/cikis`, `qr_iste`, `gecmis_iste`, `medya_getir`; PostgreSQL outbox'tan (`channel_commands`) akar, `apps` birbirini çağırmaz. Sözleşme: at-least-once, sırasız; tekilleştirme `(channel_id, kanal_mesaj_id)` ve `(channel_id, olay_id)`. Webhook: imza/HMAC → ham kaydet → 200 → kuyruk; geçersiz imzalı gövde saklanmaz (ADR-007 K7). WAHA HMAC `X-Webhook-Hmac` SHA-512 [D]; TimelinesAI imza belgelemiyor [D: sayfada yok].

**Mevcut kod:** Meta Cloud API **ikincil adaptör** olur (`apps/webhook` Meta imza, `meta-payload.ts`, `meta-media-client.ts`); çıktısı normalize olaya çevrilir. Faz 1 smoke 31/31 taşıma sonrası **regresyon kapısıdır**. Yeni paket önerisi `packages/channel-core` (tipler + adaptör uyum test takımı; yapı onayı gerekir). Medya: `ObjectStorage`/`transferMedia` kalır, kaynak `MediaFetcher` arayüzü olur; T-19 sertleştirmeleri QR medyasına da uygulanır.

**Meta'ya özgü kolonların soyutlanması** (expand/contract; mevcut migration değişmez):

| Bugün (`0001_core.sql`) | Hedef |
|---|---|
| `channels.meta_waba_id`, `meta_phone_number_id` | `channel_adapter_refs(channel_id, kind, ref jsonb)` (sırsız); eski kolonlar sonra kalkar |
| `channels.type`, `status` (değer listesi yok) | `adapter_kind` ayrı; `status` CHECK (3.1) |
| `channels.phone_e164 UNIQUE` (küresel) | `(organization_id, phone_e164)` + aktif hat kısmi tekilliği; aynı numaranın iki tenant'ta aktif olması **[AÇIK]** |
| `messages.wa_message_id UNIQUE` (küresel) | `messages.channel_id` + `UNIQUE (channel_id, channel_message_id)` (QR id'leri küresel tekil değil [?]) |
| `messages.direction` yalnız in/out | `origin` (`inbound\|platform\|device\|unknown`), `gecmis`, `sender_ref`, `channel_seq` |
| `message_delivery_events.wa_message_id` | `channel_message_id` + `rank` |
| `contacts.wa_id` tek kimlik | `contact_identities(kind: wa_id\|lid\|jid\|phone)`; `contacts_identity_chk` gevşer |
| `webhook_events.source CHECK ('meta','waha')` | CHECK kalkar, `adapter_kind` |
| `chats UNIQUE(channel_id, contact_id)`, `contact_id NOT NULL` | `chats.kind` (`direct\|group`), `external_chat_ref`; grup için `contact_id` NULL + CHECK |

## 2. QR bağlama seçenekleri (yan yana)
**A** hazır ürün (TimelinesAI vb.), **B** WAHA (kendi barındırma), **C** Baileys doğrudan, **D** whatsapp-web.js, **E** Evolution API. Hiçbiri WhatsApp tarafından desteklenmez [D]; kısıtlama riski hepsinde hesapta kalır (K16, T-23 [D 1.2–1.4]; sınıflandırma [?], hukuk).

| Ölçüt | A | B WAHA | C Baileys | D wweb.js | E Evolution |
|---|---|---|---|---|---|
| Lisans | Ticari, DPA [İ] | Apache-2.0 [D]; Core/Plus kapsamı [?] | SPDX yok, README MIT [D]; LICENSE teyit | Apache-2.0 [D] | Apache + marka/ticari koşullar [D]; SaaS'ta engel olabilir |
| Bakım / güvenlik | Satıcı; sessiz kırılmayı kabul eder [D]; denetim [?] | Aylık sürüm, motor değişince payload değişir [D]; advisory yok [D]; NOWEB→Baileys etkisi [?] | v7.x, haftada 3 sürüm; **12/2026: 6 advisory (3 yüksek) + CVE-2026-48063 kritik** [D] | Aylar arası, Chromium [D]; advisory yok [D] | 2.3.8 [D], Baileys tabanlı; etkisi [?] |
| KVKK/veri yeri | AB/ABD, alt işleyen [?]; sağlık verisi satıcıdan geçer, m.9 | Türkiye'de barındırılır (K9); sorumluluk bizde | Aynı | Aynı | Aynı; telemetri [D] |
| Operasyon/maliyet | Düşük yük; koltuk başı ~$28–49/ay + API kotası [D] | Orta; lisans ücretsiz, altyapı+mühendislik | **Yüksek** (`creds.update`, yama) | Yüksek (Chromium) | Orta-yüksek |
| Tenant izolasyonu (K17) | Satıcının koltuk modeli; K15/audit yeniden kurulur | Hat başına oturum/birim mümkün [D] | Biz kurarız | Hat başına süreç | Çok örnek |

**ÖNERİ ([AÇIK], karar ürün sahibinde):** ilk adaptör **B (WAHA, kendi barındırma, Türkiye)**, hat başına yalıtılmış birim, yalnızca webhook/HTTP; adaptör sınırı motor/ürün değişimine izin verir. Nedenler: sağlık verisi yurt dışı satıcıya akmaz (K9, K7), K15/K17 modeli korunur, olay+HMAC modeli belgeli [D]. A yalnızca **sahte veriyle** kıyas için denenebilir. C operasyon/güvenlik yükü, D kaynak yükü, E lisans belirsizliği nedeniyle önerilmez. WAHA motoru (NOWEB/GOWS/WEBJS), ücretsiz sürümde çoklu oturum ve Baileys yamaları **doğrulanmadan** kesinleşmez. Tespit atlatma (proxy döndürme, insan taklidi gecikmesi, desteğe gerçeği gizleme) kapsam dışıdır.

**Tenant izolasyonu:** her tenant'ın her hattı için ayrı oturum ve ayrı birim (konteyner), ayrı şifreli depolama, ayrı HMAC sırrı; ağ politikasıyla yalnız çekirdek ingest'e çıkış; birimler birbirini ve uygulama DB'sini göremez. Hat başına birim mi, tenant başına çok oturum mu **[AÇIK]** (ikincisi izolasyonu zayıflatır; ilk seçim hat başına, maliyet pilotta ölçülür).

## 3. Oturum yaşam döngüsü
**3.1 Durumlar:** `provisioning → qr_bekliyor → bagleniyor → calisiyor ⇄ koptu`; ayrıca `kisitli` (timelock), `senkron_askida`, `cikis_yapildi` (loggedOut, insan müdahalesi), `iptal`. WAHA STOPPED/STARTING/SCAN_QR_CODE/WORKING/FAILED [D] bu kümeye eşlenir. Geçişler `channel_session_events`'e (INSERT-only), önemlileri audit'e yazılır. Geçici kopmada geri çekilmeli otomatik bağlanma; `cikis_yapildi`'da otomatik QR döngüsü yok; `kisitli`'da yeniden eşleme yok (kısıtı sıfırlamaz [D, WAHA]).

**3.2 Bağlama ve yetkiler:** ADR-006'da yalnız `channel.link` var; **`channel.manage` (başlat/durdur, sağlık, envanter, limit ayarı) ve `channel.revoke` (çıkış, iptal, kill switch) eklenmeli** (ADR-006 revizyonu). Varsayılan yalnız CEO; Admin tavanında açıkça verilirse. Hepsi step-up MFA (WebAuthn, K21), verme/alma audit'te. QR ve telefon-numarasıyla eşleme kodu **taşıyıcı kimlik bilgisidir**: `channel_link_sessions` (talep eden, hedef hat, TTL öneri 2 dk, tek kullanım, onay); QR yalnızca talep eden oturumda gösterilir, görüntü/log/depoya yazılmaz; yeniden bağlama da `channel.link`'tir. İkinci kişi onayı (ADR-007 K4) korunur [ÖNERİ].
**[AÇIK] çelişki:** K19 "owner = hattı bağlayan danışman", ADR-007 K4 "yalnız CEO/Admin bağlar". Öneri: yetkili başlatır, **hat sahibi** (`channels.owner_user_id`) atanır ve QR'ı kendi telefonuyla okutur; K19 owner'ı bu alandan türer.

**Oturum sırrı** hattın tam erişim anahtarıdır ("SSH özel anahtarı gibi", Baileys [D]). Uygulama DB'sinde düz yok; hat başına ayrı anahtarla şifreli secret deposunda (seçim ADR-009 açık nokta 4/D-5), DB'de yalnız `channel_secrets.secret_ref` (ADR-007 0017); okuma yalnız ilgili birim kimliğine açık ve audit'li; loga/kuyruğa/yedeğe düz girmez. **WAHA oturumu kendi deposuna yazar (yerel birim/PostgreSQL/MongoDB), şifreleme belgelenmemiş [?]:** depo uygulama DB'sinden ayrı, hat başına, şifreli birimde (anahtar secret deposundan) olmalı; "sır DB dışında" iddiası bu test edilmeden kanıtlanmış sayılmaz.

**3.3 Cihaz envanteri ve 14 gün:** en fazla 4 bağlı cihaz + birincil telefon; birincil telefon ~14 günde bir açılmalı [D; sayfalar 14/30 gün veriyor, insan teyidi]; bağlı cihaz bir yıla kadar geçmişi görmeyebilir [D]. Platform yalnız **kendi** cihazını bilir (`channel_devices`: etiket, `linked_at`, son olay); hattaki **başka** cihazların programatik listesi **[?]** (ADR-007 K4); doğrulanana kadar hat sahibine dönemlik "Bağlı Cihazlar'ı kontrol et" görevi. 14 gün sayacı **sezgiseldir** (telefon etkinliği gözlenemez [?]; vekil: telefondan giden mesaj/onay): gün 10 hatırlatma, 12 uyarı+CEO/Admin, 14 "kopma riski" [ÖNERİ]; sinyal yoksa "bilinmiyor" gösterilir.

**3.4 Kopma, iptal, kill switch:** alarm: uzun `koptu`, `cikis_yapildi`, `kisitli`, art arda gönderim hatası, 14 gün, tanımsız cihaz şüphesi (alıcı: hat sahibi, CEO/Admin, güvenlik). **İptal** (`channel.revoke`): adaptör çıkış (WAHA Logout kimliği siler [D]) → birim/depolama silinir, anahtar imha → `secret_ref` iptal → audit; hat sahibine "telefondan cihazı kaldır" bildirimi (doğrulanamaz [?]); iptal geçmiş mesajları imha etmez (ADR-009). **Kill switch** katmanları: hat gönderimi, hat, tenant, platform operatörü. Durdurma tek kişiyle (`revoke` veya `manage` + step-up), yeniden açma ikinci kişiyle. Otomatik tetik: timelock, hata oranı, limit ihlali, çıkış olayı. Hedef komut→durma < 5 sn [ÖNERİ, ölçülür].

## 4. Geçmiş, medya, gruplar, mesaj güvenilirliği
**4.1 Geçmiş:** sınırlıdır (resmî eşik [?]; TimelinesAI sohbet başına ~50 [İ]; Baileys parça parça, `syncFullHistory` bellek/süre artırır [D]; grup öncesi geçmişi gelmeyebilir [İ]). `gecmis=true` mesajlar bildirim/SLA/okunmadı üretmez, **Lead akışını tetiklemez** (5.3), idempotent yazılır; yarım senkron "eksik geçmiş" işaretlenir. Beklenen geçmiş miktarı **[AÇIK]**.

**4.2 Medya:** hemen S3'e alınır (WAHA yerel medya varsayılan 180 sn [D]); indirilemeyen `indirilemedi` durumuyla modellenir, mesaj yine kaydedilir; sunum ve şifreleme T-19 D5 ve ADR-009'a tabidir.

**4.3 Gruplar (K18 alınır):** `chats.kind=group`; Lead yok, Zoho'ya eklenmez (K19), yalnız platformda görünür; chat owner hat sahibi (K20, erişim yine izin∩kapsam). Üyeler `chat_group_participants`, gönderen `sender_ref`; **[ÖNERİ]** üye telefonları şifreli, üyeden contact/Lead türetilmez. Aynı grubu iki hat görürse **her hat için ayrı satır**; çapraz tekilleştirme **[AÇIK]** (kopya ve imha etkisi).

**4.4 Status:** K18/T-29'da **[AÇIK]**; karar gelene kadar `durum_paylasimi` kodlanmaz, davranış varsayılmaz. Test hattında yalnız "adaptör bu olayı veriyor mu" gözlemi (sahte veri).

**4.5 Telefondan giden mesajlar:** çok cihazlı hatta telefondan yazılanlar `mesaj_gitti` olarak yansır [D mantık]. Çekirdek platform komutlarını `komut_id`/`client_message_id` ile eşler; eşleşmeyen giden `telefon`. Eko komut yanıtından önce gelebilir: eşleşmeyen giden olay kısa uzlaştırma penceresinde (öneri 10 sn) `channel_events`'te bekler; emin olunamazsa `unknown` (append-only, sonradan UPDATE yok, kural 2). Platform yetkisi/hız sınırından geçmez; sayaçlara girer, `sender_user_id` NULL, audit `actor_type=device`. Gizli numaralı (LID) sohbette panelden yazılamayabilir [D].

**4.6 Sıra, tekrar, kayıp:** görüntüleme `kaynak_ts` + `channel_seq`; gelen `UNIQUE (channel_id, channel_message_id)` + `ON CONFLICT DO NOTHING`; teslim yalnız ileri. Giden `client_message_id` benzersiz; **sonucu belirsiz gönderim otomatik yeniden denenmez** (`gonderim_belirsiz`, insana gösterilir). Kayıp tespiti (WhatsApp'ta sıra numarası yok, kopukken kaçanı kesin bilemeyiz): (1) kopma aralıkları `channel_gaps`; yeniden bağlanınca `gecmis_iste(aralik)` + sayım karşılaştırması; (2) sessizlik uyarısı; (3) test hattında iki sahte numara arası kanarya, kayıp oranı ölçümü; (4) kapanmayan boşluk panoda **boşluk işareti** (T-25). "Kayıp yok" yalnız ölçülen aralık için iddia edilir.

## 5. K19 akışı (kaydı olmayan numara)
**5.1 Sıra (birebir sohbet).** **İlke (ürün sahibi düzeltmesi):** izgi **kendi mükerrer aramasını yapmaz**; yeni Lead oluşturulunca Zoho mükerrer denetimini kendi içinde yapar, izgi kaydı içeri aktarır ve Zoho'nun **döndürdüğü `record_id`'yi** sohbete bağlar.
1. Mesaj gelir, `chat_ref` yeni: `contacts` + `chats` + `chat_owners` (owner = hat sahibi, 3.2; K20 owner history kaynağı `hat_baglama`). Mesaj hemen kaydedilir (K18).
2. Lead oluşturma **outbox işi** olur (ADR-005 lease/çitleme); `(organization_id, contact_id)` için tek aktif iş (kendi çift iş üretimimizi önler; Zoho denetiminin yerini tutmaz). Owner = hat sahibi (`users.zoho_user_id`); ad WhatsApp görünen adı/yer tutucu; zorunlu alanlar **doğrulanacak** (T-02).
3. Zoho yanıtındaki `record_id` `chat_patient_links`'e yazılır. Zoho numarayı mevcut kayda eşlerse dönen id mevcut kaydın id'sidir ve sohbet ona bağlanır (K19 örneği: yeni Lead eski Lead'in altına eklenir). **Doğrulanacak (kural 9, sandbox):** Zoho'nun API ile oluşturmada mükerrer denetimini yapıp yapmadığı, yanıt biçimi (yeni kayıt mı, mevcut id mi, hata mı; `duplicate_check_fields`/Upsert ve şirket ayarına bağlılığı), alan ve telefon biçimi duyarlılığı. Doğrulanana kadar bu akış **kodlanmaz**.
4. Sohbet `crm_review=bekliyor` ("CRM onayı bekleyen"): CRM `yeni` / `mevcutla_birlestir` / `spam` der. Birleştirmede master ID kalır, silinen kaydın bağı `merge_relink` ile taşınır; **`chat_id` değişmez** (ADR-008). `spam`: sohbet silinmez (K18), varsayılan görünümden çıkar; Zoho tarafı **[AÇIK]**.
5. Eşzamanlı iki mesaj/hat: tek aktif iş kısıtı çift isteği engeller; Zoho çift oluşturursa CRM kuyruğuna düşer.

**5.2 Lead hız sınırı:** [ÖNERİ, pilotta ayarlanır] hat başına günde 25, saatte 8 yeni otomatik Lead; tenant başına günde 100. Aşılınca mesaj yine kaydedilir, Lead "toplu onay bekleyen" kuyruğuna düşer (sessiz atma yok), CEO/Admin ve CRM'e alarm; sayaç `lead_creation_log`'dan; eşiği düşürmek serbest, yükseltmek CEO + step-up.

**5.3 Dışarıda kalanlar ([AÇIK]):** grup (Lead yok); **geçmiş senkron sohbetleri** (bağlamada yüzlerce eski sohbet Lead seline dönmesin: `gecmis_bekliyor`, Lead yalnız yeni mesajla veya CRM toplu onayıyla); **LID/telefonu çözülemeyen** kişi (`kimlik_cozulemedi` kuyruğu); dahili numaralar (`internal_numbers` istisna [ÖNERİ]); yalnız danışmanın yazdığı (giden) numara için Lead; "onay bekliyor" Zoho alanı, kuyruğu görecek rol, sınır değerleri (K19).

## 6. Hız sınırı ve numara koruma (K16)
- **Gönderim kapısı (çekirdekte, adaptörden önce):** yetki (ADR-006) → "yalnız mevcut sohbet" → hız sınırı/günlük tavan (yetkiden bağımsız) → kill switch → adaptör. Toplu/kampanya, şablon ve yeni numaraya ilk mesaj yok (`chat.send_new` ayrı, ADR-006 8).
- "Mevcut sohbet" tanımı **[AÇIK]** (öneri: karşıdan son N günde en az bir mesaj; telefondan başlatılan sayılır mı?).
- Limitler [ÖNERİ, ölçülür]: hat başına eşzamanlı 1 gönderim, asgari aralık (~2 sn API örneği [D, TimelinesAI]), saatlik/günlük tavan, kısa sürede çok farklı kişiye yanıt eşiği. Rastgele gecikme/insan taklidi yok.
- Yeni hat ısınması [ÖNERİ]: ilk günlerde platform gönderimi kapalı, yalnız izleme (satıcı rehberleri [İ]); süre ölçülür.
- Sinyaller: timelock/capping (463/475, `FIRST/SECOND_WARNING` [D, WAHA]), hata oranı, kopma sıklığı → otomatik gönderim duraklatma; timelock'ta yeniden eşleme yok. Kısıtı yalnız WhatsApp kaldırır [D].
- **Sıra (K16):** ayrı **boş test hattı** (kural 7, sahte veri) → pilot hat → ana hat en son. Hat kaybı için yedek hat **[AÇIK]**; SaaS'ta risk müşteri sözleşmesinde yazılmalı (hukuk).

## 7. Faz sırası önerisi ve test kanıtı
`docs/yol-haritasi.md` **değiştirilmedi**; aşağıdakiler güncelleme önerisidir. Kural 5 ve K14 ("önce izleme, sonra kontrollü gönderim, ayrı kapı") korunur.

| Aşama | İçerik | Kapı kanıtı |
|---|---|---|
| G1 koşulları | T-05, T-02, T-19 kalanları | takip.md |
| 2A Çekirdek soyutlama | `channel-core`, şema 0018–0019, Meta adaptöre taşınır | Uyum takımı + smoke 31/31, kayıp 0, çift 0 |
| 2B QR izleme (yalnız boş test hattı) | adaptör sandbox, oturum döngüsü, secret deposu, sağlık, geçmiş/medya/grup, izolasyon | 7.1 testleri; `security`; hukuk teyidi |
| 3 Erişim/audit/devir + K19 | ADR-006..009, Lead akışı, CRM kuyruğu | Yetki/IDOR/append-only; Lead sınırı |
| 4 Kontrollü gönderim | kapı, hız sınırı, kill switch, widget | gönderim testleri; test hattında sinyal gözlemi |
| Pilot | pilot hat, sonra ana hat | ≥%99,5 aktarım, ölçülen aralıkta kayıp 0, yetkisiz erişim 0 |

**7.1 Test planı (yalnız sahte veri, kural 1):** (1) adaptör uyum takımı: aynı olay dizisi Meta fixture, sahte adaptör, QR adaptörü; sürüm değişiminde payload anlık görüntüsü; (2) tekilleştirme: sırasız/eşzamanlı oynatma → tek satır (T-07); (3) oturum: geçişler, çıkışta otomatik QR yok, timelock'ta yeniden eşleme yok; (4) kayıp: kopma enjeksiyonu + sayım, kanarya oranı, boşluk işareti; (5) sırlar: DB/log/kuyruk/yedekte materyal yok, WAHA depo şifreleme; (6) yetki: `channel.*`/step-up/kullanılmış kod reddi; (7) izolasyon: birimler arası ağ/kimlik, RLS çapraz okuma; (8) gönderim: limit, mevcut-sohbet kuralı, kill switch gecikmesi, belirsiz gönderimde yeniden deneme yok; (9) K19: tek aktif Lead işi, sınır aşımında mesaj var/Lead kuyrukta, grup ve geçmiş sohbet Lead üretmez, dönen id sohbete bağlanır, merge sonrası `chat_id` değişmez; (10) Zoho mükerrer davranışı sandbox'ta doğrulanıp `docs/dogrulama/`'ya yazılır.

## 8. Taslak migration listesi (yazılmadı; insan onayı sonrası; numaralar öneridir)
ADR-007 `0017_qr_secrets_and_ingest` (channel_secrets, channel_link_sessions, device_ingest_events, `origin`) bu ADR ile örtüşür; tekrar açılmaz, kapsamı buna göre netleşir.
- `0018_channel_abstraction`: `channel_adapter_refs`; `channels.adapter_kind`, durum CHECK; telefon tekilliği; `webhook_events.source` CHECK kaldırılır; Meta kolonları kullanımdan çıkar.
- `0019_message_identity_ordering`: `messages.channel_id`, `channel_message_id`, `UNIQUE(channel_id, channel_message_id)`, `gecmis`, `sender_ref`, `channel_seq`; `message_delivery_events` genel kimlik + `rank`; `contact_identities`; `message_type` değer listesi.
- `0020_chat_kind_groups`: `chats.kind`, `external_chat_ref`, grup için `contact_id` NULL + CHECK; `chat_group_participants`.
- `0021_channel_sessions_lifecycle`: `channel_sessions`, `channel_session_events` (INSERT-only), `channel_devices`, `channel_gaps`, `channel_health`; birim/depolama referansları (sırsız).
- `0022_channel_commands_send_guard`: `channel_commands` (idempotency, `gonderim_belirsiz`), `channel_events`, gönderim defteri, hız sınırı ayarları, kill switch durumu (yazma dar kimlikten, ADR-007 K0), `internal_numbers`.
- `0023_crm_review_lead_guard`: `chat_crm_review`, `lead_creation_log`, Lead sınırı ayarları, `kimlik_cozulemedi`/`gecmis_bekliyor` durumları (arama sonucu tablosu yok: izgi arama yapmaz).
- Yeni tablolarda `izgi_app` en az yetki; adaptör yalnız dar ingest yolundan yazar (`izgi_ingest`). `messages`/`audit_logs` UPDATE/DELETE yasağı korunur.

Etkilenen belgeler (yazılmadı): ADR-006 (`channel.manage/revoke`), ADR-007 (K4 karantina reddi), ADR-008 (K20 `auto` ↔ varsayılan `suggest`; K19), ADR-009 (grup üyesi verisi), `openapi.yaml` (hat, bağlama, sağlık, cihaz, kill switch, CRM onay), `karar-kaydi.md` (K8 notu), `yol-haritasi.md`, `takip.md` (T-23, T-29f).

## Neden, alternatifler, riskler
**Neden:** kanal-bağımsız çekirdek, QR kanalının kırılgan olabileceği (K16) gerçeğine tek önlemdir; kendi barındırma sağlık verisinin yurt dışına gitmesini ve K15/K17 modelinin satıcıya uydurulmasını önler; sırrın DB dışında olması hat klonlamayı azaltır; limit yetkiden bağımsızdır, çünkü yetki ban riskini azaltmaz (K15); mükerrer denetimini Zoho'ya bırakmak şirketin mevcut davranışını (K19) yeniden uygulamaz.
**Alternatifler:** hazır ürün birincil (hızlı; ama veri yurt dışı olabilir, doğrusal maliyet, kilitlenme); Baileys doğrudan ve Evolution reddedildi; Cloud API/coexistence birincil (+90 [?], geçmiş 180 gün, grup yok [D], K12'ye aykırı) ikincil kalır; tek paylaşımlı gateway K17'ye aykırı; sırrı uygulama DB'sinde şifreli tutmak reddedildi; izgi'nin kendi Zoho aramasıyla Lead öncesi eşleştirme ürün sahibince reddedildi.
**Riskler:** WhatsApp koşullarına aykırılık ve hat kısıtlaması (K16 kabul; SaaS'ta müşteriye ve platform şirketine yansır); sessiz protokol kırılması, kütüphane açıkları (WAHA alt motoru Baileys ise advisory'ler geçerli olabilir [?]); hat başına birim maliyeti ve orkestratöre yetkili denetleyicinin yüksek değerli hedef olması (ayrı `security` incelemesi); 14 gün sayacı sezgisel; telefondan gidenler kontrol edilemez; Zoho mükerrer davranışı doğrulanmadı, geçmiş sohbetler/LID Lead selini veya boşluğu doğurabilir.

## 9. Açık sorular ve hukuk teyidi
**Ürün sahibi ([AÇIK]):** (1) Seçenek B (WAHA) kabul mü; A yalnız sahte veriyle kıyas için mi? (2) Hat bağlama yetkisi: danışman mı CEO/Admin mi; hat sahibi atama; ikinci kişi onayı. (3) Hat başına birim mi, tenant başına çok oturum mu? (4) Status; saklama/imha (T-29b); aynı grubun iki hatta tekilleştirilmesi. (5) "Mevcut sohbet" tanımı/N; telefondan başlatılan sohbet; pilotta platform gönderimi ve ısınma süresi. (6) Lead sınırı değerleri; geçmiş sohbetler, LID, yalnız-giden için Lead; `spam` sonucu; "onay bekliyor" Zoho alanı/rolü. (7) Hat kaybı yedeği; hosting ve secret/KMS aracı (K9, D-5). (8) Aynı numaranın iki tenant'ta olması.

**Doğrulama kapanışı (kural 9):** Zoho API'de Lead oluşturmada mükerrer denetimi ve yanıt biçimi (K19); WAHA lisans/Core-Plus, ücretsiz çoklu oturum, motor, oturum şifrelemesi; Baileys yamalarının WAHA/Evolution'a etkisi; başka bağlı cihazların listelenmesi; QR yenileme süresi; geçmiş sınırları; WhatsApp Business Policy sağlık hükmü tam metni; coexistence +90.

**Hukuk teyidi:** (1) QR üçüncü taraf bağlamanın WhatsApp koşullarına göre sınıflandırılması ve SaaS sağlayıcının sorumluluğu; (2) KVKK: şirket=veri sorumlusu/platform=işleyen sözleşmesi (K17), sağlık verisi (m.6), yurt dışı aktarım (m.9; A seçilirse kritik); (3) grup üyeleri, hasta olmayan üçüncü kişiler, çalışanın kişisel yazışması (K14 ↔ K18), çalışan aydınlatması/yazılı onayı, izleme ilkeleri (Kurul 2026/2035 [İ], resmî metin teyidi); (4) saklama, imha, legal hold; (5) müşteri sözleşmesinde hat kısıtlama/kayıp riski ve SLA dili; (6) otomatik Lead oluşturmanın hasta/üçüncü kişi verisi açısından dayanağı; (7) Evolution lisansı (yeniden açılırsa).
