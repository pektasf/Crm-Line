# ADR-010: QR / bağlı cihaz kanal mimarisi (çok hatlı, çok kiracılı)
Durum: TASLAK, revize (2026-12-06; K23/K24 işlendi). **Ürün sahibi kararı, `security` incelemesi ve hukuk teyidi gerekli.** Kod ve migration yazılmaz (kural 3, 5); QR kodu T-23 + bu ADR + hukuk teyidi olmadan başlamaz (K12). Bağlı: K8, K12–K24, ADR-002, 005–009. Girdi: `docs/dogrulama/qr-kanal-dogrulama.md`, `qr-urunleri-kamuya-acik-yontemler.md`.

Etiketler: **[ÖNERİ]** onay bekler; **[AÇIK]** varsayım yapılmaz; **[D]** kaynakta doğrulandı, **[İ]** ikincil, **[?]** doğrulanamadı (kural 9). Sayılar öneridir, test hattında ölçülür. Hukuki görüş değildir.

Uyum: `docs/rapor/` altında dosya yok (T-28b; rapor §10.2 "QR yalnızca izleme" K13/K14 ile geçersiz). `docs/api/openapi.yaml` hat/oturum uç noktası içermiyor. Ortak sözlük: `messages.origin` ∈ `platform|device|unknown`; `chats.chat_kind` ∈ `direct|group`; mesaj tekilliği `(channel_id, channel_message_id)`; Lead idempotency `(organization_id, contact_id)`. Migration aralıkları: ADR-008 0005–0011, ADR-009 0012–0016, ADR-006 0017–0020, ADR-007 0021–0025, **ADR-010 0026–0031**.

## 1. Kanal-bağımsız çekirdek
**İlke:** çekirdek (`chats`, `messages`, erişim, audit, Zoho) yalnızca normalize olay/komut bilir; Meta/WAHA farkı adaptörde kalır. `chat_id` bizim UUID'mizdir, kalıcıdır; chat ≠ hasta; Zoho merge `chat_id`'yi değiştirmez. Dış kimlikler (wamid, jid, LID, telefon) opak `kanal_ref`.

Zarf: `olay_id`, `channel_id`, `adapter_kind`, `alindi_ts` (bizim saat), `kaynak_ts` (istemci, güvenilmez), `gecmis` (bool).

| Olay (adaptör → çekirdek) | Ana alanlar |
|---|---|
| `mesaj_geldi` | `chat_ref`, `kanal_mesaj_id`, `gonderen_ref`, `chat_kind`, tür, metin?, medya[]?, yanıt? |
| `mesaj_gitti` | **`origin`: `platform`\|`device`\|`unknown`**, `komut_id?` |
| `teslim_durumu` | bekliyor<sunucu<cihaz<okundu<oynatıldı; `hata` ayrı; yalnızca ileri |
| `oturum_durumu` | durum (3.1), neden?, `kisit_bitis?`, `qr_gerekli`; son geçerli kazanır |
| `gecmis_senkron` | parça no, ilerleme, `son_parca`, mesajlar (`gecmis=true`: bildirim ve kayıt açma üretmez) |
| diğer | `grup_degisti`, `grup_uyesi_degisti`, `mesaj_duzenlendi/silindi` (yeni satır, kural 2), `kisit_uyarisi`. **Status olayı alınmaz (K23):** adaptör gelse bile çekirdek düşürür, saklamaz |

Komutlar: `mesaj_gonder`, `hat_baslat/durdur/cikis`, `qr_iste`, `gecmis_iste`, `medya_getir`; PostgreSQL outbox'tan (`channel_commands`) akar, `apps` birbirini çağırmaz. Sözleşme: at-least-once, sırasız; tekilleştirme `(channel_id, kanal_mesaj_id)` ve `(channel_id, olay_id)`. Webhook: imza/HMAC → ham kaydet → 200 → kuyruk; geçersiz imzalı gövde saklanmaz (ADR-007 K7). WAHA HMAC `X-Webhook-Hmac` SHA-512 [D]; TimelinesAI imza belgelemiyor [D].

**Mevcut kod:** Meta Cloud API **ikincil adaptör** olur (`apps/webhook`, `meta-payload.ts`, `meta-media-client.ts`); çıktısı normalize olaya çevrilir. Faz 1 smoke 31/31 taşıma sonrası **regresyon kapısıdır**. Yeni paket önerisi `packages/channel-core` (tipler + adaptör uyum takımı; yapı onayı gerekir). Medya: `ObjectStorage`/`transferMedia` kalır, kaynak `MediaFetcher` olur; T-19 sertleştirmeleri QR medyasına da uygulanır.

**Meta'ya özgü kolonların soyutlanması** (expand/contract; mevcut migration değişmez):

| Bugün (`0001_core.sql`) | Hedef |
|---|---|
| `channels.meta_*` | `channel_adapter_refs(channel_id, kind, ref jsonb)` (sırsız) |
| `channels.type`, `status` | `adapter_kind` ayrı; `status` CHECK (3.1) |
| `messages.direction` yalnız in/out | `origin` (giden için; gelen NULL), `gecmis`, `sender_ref`, `channel_seq`, `channel_id`, `channel_message_id` |
| `message_delivery_events.wa_message_id` | `channel_message_id` + `rank` |
| `contacts.wa_id` tek kimlik | `contact_identities(kind: wa_id\|lid\|jid\|phone)`; `contacts_identity_chk` gevşer |
| `webhook_events.source CHECK` | CHECK kalkar, `adapter_kind` |
| `chats UNIQUE(channel_id, contact_id)`, `contact_id NOT NULL` | `chat_kind`, `external_chat_ref`; grup için `contact_id` NULL + CHECK |

**Küresel UNIQUE'ler:** `channels.phone_e164`, `messages.wa_message_id`, `users.email`, `users.zoho_user_id` küresel tekilliği tenant/kanal kapsamına çekilir (K24-4); tanım ADR-006 (users) ve ADR-009 (mesaj/kanal) migration'larındadır, burada tekrarlanmaz. Mesaj tarafı ADR-010 sözlüğüne uyar: `(channel_id, channel_message_id)`. Aynı numaranın iki tenant'ta aktif olması **[AÇIK]**.

## 2. QR bağlama seçenekleri (yan yana)
**A** hazır ürün (TimelinesAI vb.), **B** WAHA (kendi barındırma), **C** Baileys doğrudan, **D** whatsapp-web.js, **E** Evolution API. Hiçbiri WhatsApp tarafından desteklenmez [D]; kısıtlama riski hepsinde vardır (K16, T-23; sınıflandırma [?], hukuk).

| Ölçüt | A | B WAHA | C Baileys | D wweb.js | E Evolution |
|---|---|---|---|---|---|
| Lisans | Ticari, DPA [İ] | Apache-2.0 [D]; Core/Plus kapsamı [?] | SPDX yok, README MIT [D] | Apache-2.0 [D] | Apache + marka/ticari koşullar [D] |
| Bakım / güvenlik | Satıcı; denetim [?] | Aylık sürüm, motor değişince payload değişir [D]; advisory yok [D]; NOWEB→Baileys etkisi [?] | haftada 3 sürüm; **12/2026: 6 advisory (3 yüksek) + CVE-2026-48063 kritik** [D] | Aylar arası, Chromium [D] | 2.3.8, Baileys tabanlı [D]; etkisi [?] |
| KVKK/veri yeri | AB/ABD, alt işleyen [?]; m.9 | Türkiye'de barındırılır (K9); sorumluluk bizde | Aynı | Aynı | Aynı; telemetri [D] |
| Operasyon | Koltuk başı ~$28–49/ay + kota [D] | Orta; altyapı+mühendislik | **Yüksek** (`creds.update`, yama) | Yüksek (Chromium) | Orta-yüksek |

**ÖNERİ ([AÇIK], karar ürün sahibinde):** ilk adaptör **B (WAHA, kendi barındırma, Türkiye)**, yalnızca webhook/HTTP; adaptör sınırı motor/ürün değişimine izin verir. Nedenler: sağlık verisi yurt dışı satıcıya akmaz (K9, K7), K15/K17 korunur, olay+HMAC belgeli [D]. A yalnız **sahte veriyle** kıyas içindir. C operasyon/güvenlik, D kaynak, E lisans nedeniyle önerilmez. Tespit atlatma (proxy döndürme, insan taklidi, desteğe gerçeği gizleme) kapsam dışıdır.

**2.1 WAHA barındırma (K24-2):** **şirket (tenant) başına tek WAHA programı, çok hat (oturum)**; şirketler arası ortak süreç yoktur (izolasyon sınırı = şirket). Hat başına konteyner önerisi **geri çekildi**: maliyet analizinde şirket başına tek program hat başına ~%25–60 daha ucuz görünüyor (kaynaklar üçüncü taraf, **ölçüm gerekir [?]**). Sonuçlar: (a) bir şirketin hatları aynı süreç/bellek/ağı paylaşır, bir hatın çökmesi veya bellek tüketimi komşu hattı etkileyebilir; bu risk kabul edilir, şirket sınırı sert kalır; (b) hat başına ayrı HMAC sırrı, ayrı oturum deposu anahtarı ve oturum adı korunur; (c) **hat başına yönetim**: başlat/durdur/yeniden başlat/çıkış oturum API'siyle, diğer hatları kesmeden; (d) **program sağlık izleme**: süreç canlılığı, bellek/CPU, oturum sayısı, hat başına durum; eşik aşımı alarm, otomatik yeniden başlatma yalnız şirket programı düzeyinde ve audit'li; (e) motor tercihi **NOWEB** (bellek), GOWS/WEBJS alternatif; motor seçimi payload ve güvenlik etkisiyle [?] test hattında kesinleşir; (f) **lisans [?]:** WAHA'nın 2026.6.1'den itibaren çoklu oturumu ücretsiz Core'da sunduğu bildiriliyor; lisans metni doğrulanmadan hat sayısı/maliyet kararına dayanak yapılmaz (kural 9). Hat başına/şirket başına karşılaştırması pilotta ölçülür.

## 3. Oturum yaşam döngüsü
**3.1 Durumlar:** `provisioning → qr_bekliyor → bagleniyor → calisiyor ⇄ koptu`; ayrıca `kisitli` (timelock), `senkron_askida`, `cikis_yapildi` (loggedOut, insan müdahalesi), `iptal`. WAHA STOPPED/STARTING/SCAN_QR_CODE/WORKING/FAILED [D] bu kümeye eşlenir. Geçişler `channel_session_events`'e (INSERT-only), önemlileri audit'e yazılır. Geçici kopmada geri çekilmeli otomatik bağlanma; `cikis_yapildi`'da otomatik QR yok; `kisitli`'da yeniden eşleme yok [D, WAHA].

**3.2 Bağlama akışı ve yetkiler (K23):** (1) CEO/Admin kişiyi e-posta ile **davet eder** (davet yalnız yetkisiz hesap açar; rol/kapsam `grant.manage`, K24-4). (2) Kişi kendi hesabına girer; yönetici **izin verdiyse** `channel.link` **o kişiye verilir** (devretme yok, K15) ve kişi **kendi hattını** QR ile bağlar, Zoho bağlantısını kurar. (3) Hat sahibi (`channels.owner_user_id`) = bağlayan kişi; K19/K20 chat owner bu alandan türer. (4) Step-up MFA/WebAuthn (K21); verme/alma audit'te. **ADR-007 K4 "yalnız CEO/Admin bağlar" ifadesi bu akışla uyumlu hale getirilecek** (yetki yönetici elindedir, uygulayıcı izin verilen kişidir); bu ADR yalnız burada yazar. ADR-006'ya `channel.manage` (başlat/durdur, sağlık, envanter, limit) ve `channel.revoke` (çıkış, iptal, kill switch) eklenmeli; varsayılan yalnız CEO, Admin tavanında açıkça verilirse; hepsi step-up. QR ve eşleme kodu **taşıyıcı kimlik bilgisidir**: `channel_link_sessions` (talep eden, hedef hat, TTL öneri 2 dk, tek kullanım); QR yalnız talep eden oturumda gösterilir, görüntü/log/depoya yazılmaz; yeniden bağlama da `channel.link`'tir. İkinci kişi onayı [ÖNERİ, ADR-007 ile eşgüdüm].

**Oturum sırrı** hattın tam erişim anahtarıdır (Baileys [D]). Uygulama DB'sinde düz yok; hat başına ayrı anahtarla şifreli secret deposunda (ADR-009 açık nokta 4/D-5), DB'de yalnız `channel_secrets.secret_ref` (ADR-007); okuma yalnız ilgili birim kimliğine açık ve audit'li; loga/kuyruğa/yedeğe düz girmez. **WAHA oturumu kendi deposuna yazar, şifreleme belgelenmemiş [?]:** depo uygulama DB'sinden ayrı, hat başına, şifreli birimde (anahtar secret deposundan) olmalı; "sır DB dışında" iddiası test edilmeden kanıtlanmış sayılmaz.

**3.3 Cihaz envanteri ve 14 gün:** en fazla 4 bağlı cihaz + birincil telefon; birincil telefon ~14 günde bir açılmalı [D; 14/30 gün çelişkisi, insan teyidi]; bağlı cihaz bir yıla kadar geçmişi görmeyebilir [D]. Platform yalnız **kendi** cihazını bilir (`channel_devices`); hattaki başka cihazların listesi **[?]**; doğrulanana kadar hat sahibine dönemlik "Bağlı Cihazlar'ı kontrol et" görevi. 14 gün sayacı **sezgiseldir** (vekil: telefondan giden mesaj): gün 10 hatırlatma, 12 uyarı+CEO/Admin, 14 "kopma riski" [ÖNERİ]; sinyal yoksa "bilinmiyor".

**3.4 Kopma, iptal, kill switch:** alarm: uzun `koptu`, `cikis_yapildi`, `kisitli`, art arda gönderim hatası, 14 gün, tanımsız cihaz şüphesi (alıcı: hat sahibi, CEO/Admin, güvenlik). **İptal** (`channel.revoke`): adaptör çıkış (WAHA Logout kimliği siler [D]) → oturum deposu silinir, anahtar imha → `secret_ref` iptal → audit; hat sahibine "telefondan cihazı kaldır" bildirimi; iptal geçmiş mesajları imha etmez (ADR-009). **Kill switch** katmanları: hat gönderimi, hat, tenant, platform operatörü. Durdurma tek kişiyle (`revoke` veya `manage` + step-up), yeniden açma ikinci kişiyle. Otomatik tetik: timelock, hata oranı, limit ihlali, çıkış olayı. Hedef komut→durma < 5 sn [ÖNERİ, ölçülür].

## 4. Geçmiş, medya, gruplar, mesaj güvenilirliği
**4.1 Geçmiş (K23: alınır):** bağlamada geçmiş sohbetler alınır; sınırlıdır (resmî eşik [?]; TimelinesAI ~50/sohbet [İ]; Baileys parça parça, `syncFullHistory` bellek/süre artırır [D]). `gecmis=true` mesajlar bildirim/SLA/okunmadı üretmez, **Zoho kaydı açmaz** (5.3), idempotent yazılır; yarım senkron "eksik geçmiş" işaretlenir. Numaralar Zoho kayıtlarının telefonlarıyla eşleşir (5.3). Beklenen miktar **[AÇIK]**.

**4.2 Medya:** hemen S3'e alınır (WAHA yerel medya varsayılan 180 sn [D]); indirilemeyen `indirilemedi` ile modellenir, mesaj yine kaydedilir; T-19 D5 ve ADR-009'a tabidir.

**4.3 Gruplar (K18):** `chat_kind=group`; Zoho'ya eklenmez, kayıt açmaz (K19/K24), yalnız platformda görünür; chat owner hat sahibi (K20), erişim izin∩kapsam. Üyeler `chat_group_participants`, gönderen `sender_ref`; **[ÖNERİ]** üye telefonları şifreli, üyeden contact/kayıt türetilmez. Aynı grubu iki hat görürse hat başına ayrı satır; çapraz tekilleştirme **[AÇIK]**.

**4.4 Status (kapandı, K23):** WhatsApp Status **alınmaz**; adaptörde kapatılır/düşürülür, saklanmaz, `durum_paylasimi` olayı yoktur. Test: Status olayı hiçbir tabloya yazılmaz.

**4.5 Telefondan giden mesajlar:** çok cihazlı hatta telefondan yazılanlar `mesaj_gitti` olarak yansır [D mantık]. Çekirdek komutları `komut_id`/`client_message_id` ile eşler; eşleşmeyen giden `device`. Eko komut yanıtından önce gelebilir: eşleşmeyen giden olay kısa uzlaştırma penceresinde (öneri 10 sn) `channel_events`'te bekler; emin olunamazsa `unknown` (append-only, UPDATE yok). Platform yetkisi/hız sınırından geçmez; sayaçlara girer, `sender_user_id` NULL, audit `actor_type=device`. LID sohbette panelden yazılamayabilir [D].

**4.6 Sıra, tekrar, kayıp:** görüntüleme `kaynak_ts` + `channel_seq`; `UNIQUE (channel_id, channel_message_id)` + `ON CONFLICT DO NOTHING`; teslim yalnız ileri. Giden `client_message_id` benzersiz; **sonucu belirsiz gönderim otomatik yeniden denenmez** (`gonderim_belirsiz`). Kayıp tespiti: (1) kopma aralıkları `channel_gaps` + `gecmis_iste(aralik)` + sayım karşılaştırması; (2) sessizlik uyarısı; (3) test hattında kanarya; (4) kapanmayan boşluk panoda **boşluk işareti** (T-25). "Kayıp yok" yalnız ölçülen aralık için iddia edilir.

## 5. K19/K24 akışı: kayıt açma (A)
**5.1 İlke:** izgi **arama yapmaz**; Zoho'ya **kayıt verisini iletir**, mükerrer/teyit kuralını **Zoho işletir**, izgi dönen `record_id`'yi sohbete bağlar. Onay kuyruğu/arayüzü izgi'de yoktur (K19; önceki `crm_review` iptal). Yalnız **birebir (`direct`), canlı (`gecmis=false`), gelen-başlatılmış** sohbet kayıt açar; **grup, geçmiş, giden-başlatılmış ve hattın kendi numarası sohbetleri kayıt açmaz** (K24-1).
1. Mesaj gelir, `chat_ref` yeni: `contacts` + `chats` + `chat_owners` (owner = hat sahibi, 3.2; owner history kaynağı `hat_baglama`). Mesaj hemen kaydedilir (K18).
2. Kayıt açma **outbox işi** (ADR-005 lease/çitleme); `(organization_id, contact_id)` için tek aktif iş. Zoho'ya giden alan listesi **sabit**, değerler **kaçışlı** (security Y-5); owner = hat sahibi (`users.zoho_user_id`); ad görünen ad/yer tutucu; zorunlu alanlar **doğrulanacak** (T-02).
3. Zoho yanıtındaki `record_id` `chat_patient_links`'e yazılır; Zoho numarayı mevcut kayda eşlerse dönen id mevcut kaydın id'sidir. **Doğrulanacak (kural 9, sandbox):** API ile oluşturmada Zoho mükerrer denetiminin çalışması, yanıt biçimi (yeni/mevcut/hata; `duplicate_check_fields`/Upsert, şirket ayarı), telefon biçimi duyarlılığı. Doğrulanana kadar akış **kodlanmaz**.
4. Birleştirmede master ID kalır, silinen kaydın bağı `merge_relink` ile taşınır; **`chat_id` değişmez** (ADR-008). Zoho'da silinen/spam kayıt sohbeti silmez (K18).
5. Eşzamanlı iki mesaj/hat: tek aktif iş çift isteği engeller; mükerrer çözümü Zoho'dadır.

**5.2 Lead sınırı [ÖNERİ, pilotta ayarlanır]:** hat başına günde 25, saatte 8; tenant başına günde 100 (K24). Aşılınca mesaj kaydedilir, kayıt açma bekletilir (sessiz atma yok), CEO/Admin'e alarm; sayaç `lead_creation_log`'dan; düşürmek serbest, yükseltmek CEO + step-up.

**5.3 Geçmiş sohbet eşleşmesi (K23):** geçmiş sohbetler **yeni kayıt açmaz**; numara Zoho kayıtlarının telefonlarıyla eşleşirse sohbet o `record_id`'ye bağlanır, eşleşmezse **kayıtsız** kalır. Eşleştirme izgi'nin kendi mükerrer kararı değildir; Zoho arama yoluyla yapılır. **Doğrulanacak:** E.164/boşluk/ülke kodu kuralı, birden çok kayıtla eşleşme (bağlanmaz, `belirsiz` kalır [ÖNERİ]), Zoho arama yolu ve hız limiti. **[AÇIK]:** kayıtsız geçmiş sohbet daha sonra yeni mesaj gelince canlı kayıt açar mı; LID/telefonu çözülemeyen kişi (`kimlik_cozulemedi`); dahili numaralar (`internal_numbers` [ÖNERİ]); "onay bekliyor" Zoho alanı.

## 6. Hız sınırı ve numara koruma (K16)
- **Gönderim kapısı (çekirdekte, adaptörden önce):** yetki (ADR-006) → "yalnız mevcut sohbet" → hız sınırı/günlük tavan (yetkiden bağımsız) → kill switch → adaptör. Toplu/kampanya, şablon ve yeni numaraya ilk mesaj yok (`chat.send_new` ayrı).
- "Mevcut sohbet" tanımı **[AÇIK]** (öneri: karşıdan son N günde en az bir mesaj).
- Limitler [ÖNERİ, ölçülür]: hat başına eşzamanlı 1 gönderim, asgari aralık (~2 sn [D, TimelinesAI]), saatlik/günlük tavan. Rastgele gecikme/insan taklidi yok.
- Yeni hat ısınması [ÖNERİ]: ilk günlerde platform gönderimi kapalı, yalnız izleme; süre ölçülür.
- Sinyaller: timelock/capping (463/475, `FIRST/SECOND_WARNING` [D, WAHA]), hata oranı, kopma sıklığı → otomatik duraklatma. Kısıtı yalnız WhatsApp kaldırır [D].
- **Sıra (K16):** ayrı **boş test hattı** (sahte veri) → pilot hat → ana hat en son. Hat kaybı için yedek hat **[AÇIK]**; SaaS'ta risk müşteri sözleşmesinde yazılmalı (hukuk).

## 7. Faz sırası önerisi ve test kanıtı
`docs/yol-haritasi.md` **değiştirilmedi**; aşağıdakiler öneridir. Kural 5 ve K14 ("önce izleme, sonra kontrollü gönderim, ayrı kapı") korunur.

| Aşama | İçerik | Kapı kanıtı |
|---|---|---|
| G1 koşulları | T-05, T-02, T-19 kalanları | takip.md |
| 2A Çekirdek soyutlama | `channel-core`, şema 0026–0027, Meta adaptöre taşınır | Uyum takımı + smoke 31/31, kayıp 0, çift 0 |
| 2B QR izleme (yalnız boş test hattı) | adaptör sandbox, oturum döngüsü, secret deposu, sağlık, geçmiş/medya/grup, şirket izolasyonu | 7.1; `security`; hukuk teyidi |
| 3 Erişim/audit/devir + K19 | ADR-006..009, kayıt açma akışı | Yetki/IDOR/append-only; Lead sınırı |
| 4 Kontrollü gönderim | kapı, hız sınırı, kill switch, widget | gönderim testleri; sinyal gözlemi |
| Pilot | pilot hat, sonra ana hat | ≥%99,5 aktarım, ölçülen aralıkta kayıp 0, yetkisiz erişim 0 |

**7.1 Testler (yalnız sahte veri, kural 1):** (1) adaptör uyum takımı: aynı olay dizisi Meta fixture/sahte/QR adaptörü; (2) tekilleştirme: sırasız/eşzamanlı oynatma → tek satır; (3) oturum geçişleri, çıkışta otomatik QR yok; (4) kayıp: kopma enjeksiyonu, kanarya, boşluk işareti; (5) sırlar: DB/log/kuyruk/yedekte yok, WAHA depo şifreleme; (6) yetki: `channel.*`/step-up/kullanılmış kod reddi, davetli kişi izinsiz bağlayamaz; (7) izolasyon: şirketler arası ağ/kimlik, RLS çapraz okuma, bir şirket programının çöküşü diğerini etkilemez, program sağlık alarmı; (8) gönderim: limit, mevcut-sohbet, kill switch gecikmesi, belirsizde yeniden deneme yok; (9) kayıt açma: tek aktif iş, sınırda mesaj var/kayıt bekler, grup/geçmiş/giden-başlatılmış/kendi-numara kayıt açmaz, Status yazılmaz, dönen id bağlanır, merge sonrası `chat_id` değişmez; (10) Zoho mükerrer ve telefon eşleşmesi sandbox'ta doğrulanıp `docs/dogrulama/`'ya yazılır.

## 8. Taslak migration listesi (yazılmadı; insan onayı sonrası)
ADR-007'nin 0021–0025 aralığı `channel_secrets`, `channel_link_sessions`, `device_ingest_events`, `origin` konularını kapsar; burada tekrar açılmaz.
- `0026_channel_abstraction`: `channel_adapter_refs`; `adapter_kind`, durum CHECK; `webhook_events.source` CHECK kaldırılır; küresel UNIQUE'lerin kapsamı ADR-006/009 ile (bkz. 1).
- `0027_message_identity_ordering`: `messages.channel_id`, `channel_message_id`, `UNIQUE(channel_id, channel_message_id)`, `gecmis`, `sender_ref`, `channel_seq`; delivery genel kimlik + `rank`; `contact_identities`.
- `0028_chat_kind_groups`: `chats.chat_kind`, `external_chat_ref`, grup için `contact_id` NULL + CHECK; `chat_group_participants`.
- `0029_channel_sessions_lifecycle`: `channel_sessions`, `channel_session_events` (INSERT-only), `channel_devices`, `channel_gaps`, `channel_health`; şirket programı (`channel_hosts`) ve hat referansları (sırsız).
- `0030_channel_commands_send_guard`: `channel_commands`, `channel_events`, gönderim defteri, hız sınırı, kill switch (dar kimlik), `internal_numbers`.
- `0031_lead_guard`: `lead_creation_log` (idempotency `(organization_id, contact_id)`), Lead sınırı ayarları, `gecmis_eslesme` durumu (`kimlik_cozulemedi`, `belirsiz`); izgi'de arama sonucu/onay tablosu yok.
- Yeni tablolarda `izgi_app` en az yetki; adaptör yalnız `izgi_ingest` yolundan yazar. `messages`/`audit_logs` UPDATE/DELETE yasağı korunur.

Etkilenen belgeler (yazılmadı): ADR-006 (`channel.manage/revoke`, users UNIQUE), ADR-007 (K4 bağlama ifadesi, karantina reddi), ADR-009 (grup üyesi verisi, mesaj/kanal UNIQUE), `openapi.yaml` (hat, bağlama, sağlık, kill switch), `karar-kaydi.md` (K8 notu), `yol-haritasi.md`, `takip.md` (T-23, T-29f).

## Neden, alternatifler, riskler
**Neden:** kanal-bağımsız çekirdek QR kanalının kırılganlığına (K16) tek önlemdir; kendi barındırma sağlık verisinin yurt dışına gitmesini önler; sır DB dışında olunca klonlama azalır; limit yetkiden bağımsızdır (K15); mükerrer kararını Zoho'ya bırakmak şirketin mevcut davranışını yeniden uygulamaz (K19/K24); şirket başına tek program maliyet ve işletme yükünü düşürürken izolasyon sınırını şirkette tutar.
**Alternatifler:** hazır ürün birincil (veri yurt dışı, kilitlenme); Baileys doğrudan ve Evolution reddedildi; Cloud API birincil (K12'ye aykırı) ikincil kalır; tek paylaşımlı gateway K17'ye aykırı; hat başına konteyner geri çekildi (maliyet; izolasyon daha güçlü, pilotta yeniden değerlendirilebilir); sırrı uygulama DB'sinde tutmak reddedildi; izgi'nin kendi Zoho aramasıyla eşleştirme reddedildi.
**Riskler:** WhatsApp koşullarına aykırılık ve hat kısıtlaması (K16; SaaS'ta müşteriye yansır); sessiz protokol kırılması ve kütüphane açıkları (NOWEB/Baileys etkisi [?]); şirket programında paylaşılan süreç: bir hattın bellek/çökme sorunu şirketin diğer hatlarını düşürebilir; WAHA lisansı ve oturum şifrelemesi [?]; programı yöneten denetleyicinin yüksek değerli hedef olması (`security`); 14 gün sayacı sezgisel; telefondan gidenler kontrol edilemez; Zoho mükerrer/telefon eşleşmesi doğrulanmadı, yanlış eşleşme sohbeti yanlış kayda bağlar.

## 9. Açık sorular ve hukuk teyidi
**Kapandı (K23/K24):** WAHA barındırma modeli (şirket başına tek program, 2.1), Status (alınmaz), geçmiş sohbet (alınır, kayıt açmaz, telefonla eşleşir), hat bağlama yetkisi (davet + izinli kişi kendi hattını bağlar), kayıt açma (A). Lead sınırı sayıları [ÖNERİ] olarak yazıldı, onay bekler.

**Ürün sahibi ([AÇIK]):** (1) Seçenek B (WAHA) ve motor (NOWEB tercih) kabul mü; A yalnız sahte veriyle kıyas mı? (2) Hat bağlamada ikinci kişi onayı gerekli mi (ADR-007 eşgüdümü)? (3) Lead sınırı 25/8/100 kabul mü? (4) Saklama/imha (T-29b); aynı grubun iki hatta tekilleştirilmesi. (5) "Mevcut sohbet" tanımı/N; telefondan başlatılan sohbet; pilotta platform gönderimi ve ısınma. (6) Kayıtsız geçmiş sohbet sonradan yeni mesajla kayıt açar mı; LID; birden çok kayıtla eşleşme. (7) Hat kaybı yedeği; hosting ve secret/KMS aracı (K9, D-5). (8) Aynı numaranın iki tenant'ta olması.

**Doğrulama kapanışı (kural 9):** Zoho'da API ile oluşturmada mükerrer denetimi, yanıt biçimi, telefonla arama yolu; WAHA lisansı (2026.6.1 sonrası çoklu oturum Core'da ücretsiz mi), motor, oturum şifrelemesi, şirket başına tek program/hat başına konteyner maliyeti ölçümü; Baileys yamalarının WAHA/Evolution'a etkisi; başka bağlı cihazların listesi; QR süresi; geçmiş sınırları; WhatsApp Business Policy sağlık hükmü; coexistence +90.

**Hukuk teyidi:** (1) QR üçüncü taraf bağlamanın WhatsApp koşullarına göre sınıflandırılması ve SaaS sağlayıcı sorumluluğu; (2) KVKK: veri sorumlusu/işleyen sözleşmesi (K17), sağlık verisi (m.6), yurt dışı aktarım (m.9; A seçilirse kritik); (3) grup üyeleri, hasta olmayan üçüncü kişiler, çalışanın kişisel yazışması (K14 ↔ K18), çalışan aydınlatması/onayı (Kurul 2026/2035 [İ], resmî metin teyidi); (4) saklama, imha, legal hold; (5) müşteri sözleşmesinde hat kısıtlama riski ve SLA; (6) otomatik kayıt açmanın hasta/üçüncü kişi verisi açısından dayanağı; (7) Evolution lisansı (yeniden açılırsa).

## Revizyon
| Tarih | Değişiklik |
|---|---|
| 2026-12-06 (ilk) | Taslak: kanal-bağımsız çekirdek, seçenekler, oturum, gönderim kapısı |
| 2026-12-06 (K17–K21) | SaaS, K19 akışı, grup alınır, Lead sınırı önerisi |
| 2026-12-06 (K23/K24) | Hat bağlama = davet + izinli kişi; Status alınmaz (4.4 kapandı); geçmiş sohbet telefon eşleşmesi; kayıt açma A (izgi aramaz); WAHA şirket başına tek program (2.1); `izgi'de CRM onay` ve ADR-008 `suggest` iddiası silindi; sözlük (`origin`, `chat_kind`) ve migration 0026–0031; küresel UNIQUE'ler ADR-006/009'a atıfla; açık sorular yeniden yazıldı; 7.1 ve kolon tablosu kısaltıldı |
