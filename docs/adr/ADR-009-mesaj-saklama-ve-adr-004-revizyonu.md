# ADR-009: Mesaj gövdesi saklama, alan düzeyinde şifreleme, ham payload TTL ve ADR-004 revizyonu
Durum: Taslak (2026-12-06). **`security` incelemesi, hukuk teyidi ve insan onayı gerekli.** Kod ve migration yazılmaz (kural 5). Kaynak kararlar: K5, K7, K13, K14, K15; takip T-14, T-16, T-22. Bağlı ADR'ler: ADR-002 (imha: crypto-shredding VERİLDİ), ADR-004, ADR-006, ADR-007 K3. Rapor v2.1 §13.2, §13.4, §13.5.

Sayısal süreler [ÖNERİ]'dir; saklama süreleri hukuk danışmanıyla belirlenir (K7, T-14: AÇIK) ve burada karara bağlanmaz.

## Bağlam
ADR-004, `messages.content` alanını yazmama kararı verdi: gövde için şifreleme kararı yoktu ve append-only tabloya düz metin yazmak geri alınamazdı. K13 sohbetlerin platformda görünüp yazılmasını zorunlu kıldığı için gövde saklanmalıdır (T-16). Bu sırada gövde bugün **fiilen `webhook_events.payload` içinde düz jsonb** olarak durmaktadır (T-22); yani "mesaj saklanmıyor" ifadesi yanlış bir güvence vermektedir.

Mevcut şema hazırdır: `messages.content text NULL` (rapor §13.2: alan düzeyinde şifreli), `messages.content_hash`, `media_objects.encrypted/retention_until`, `message_revisions.action IN ('redact','correct','legal_erase')`, `webhook_events` (güncellenebilir tablo; `izgi_app`'te UPDATE var) ve `messages`/`message_revisions`/`audit_logs` için UPDATE/DELETE yok (kural 2).

## Karar

### A. Gövde saklanır, yalnızca şifreli
1. `messages.content` doldurulur; **düz metin hiçbir kalıcı tabloya yazılmaz.** Yazılan değer, uygulama katmanında üretilmiş zarf şifreleme çıktısıdır (AEAD, ör. AES-256-GCM; algoritma ve kütüphane seçimi `security` incelemesinde **doğrulanacak**). Şifreleme yalnızca uygulamada yapılır (veritabanı düz metin görmez).
2. **Zarf modeli:** her mesaj/anahtar kapsamı için veri anahtarı (DEK), ana anahtar (KEK) ile sarılır; KEK uygulama ortamı dışındaki gizli yöneticide/KMS'te durur (ADR-007 K3; Türkiye hosting K9). Şifreli değerin başlığı `alg`, `key_ref` (hangi DEK/KEK sürümü), `nonce` taşır. KEK döndürme DEK'leri yeniden sarar, veriyi yeniden şifrelemez.
3. **Anahtar kapsamı (crypto-shredding granülü) bir güvenlik kararıdır:** imha (legal_erase) anahtarı yok ederek yapılacağı için (ADR-002) kapsam, imha birimini belirler. Öneri: **kişi/kayıt bazlı DEK** (`organization + patient` kapsamı; hastası olmayan sohbet için `chat` kapsamı). Gerekçe: K7 talepleri bir ilgili kişiye aittir; sohbet bazlı anahtar aynı sohbetteki başka bir hastanın (K1: paylaşılan numara) mesajlarını da yok eder; mesaj bazlı anahtar milyonlarca anahtar yönetimi getirir. Seçim Açık nokta 2'dedir. Anahtar kapsamı `messages` satırı yazılırken belirlenir ve sonradan değişmez (satır güncellenemez).
4. **`content_hash` düz metnin çıplak özeti olmaz:** kısa mesajlarda sözlük saldırısına ve imha sonrası içerik doğrulamasına açıktır. Hash, ayrı anahtarlı HMAC ile üretilir (anahtar ayrı gizli, imhada yok edilebilir) veya hiç tutulmaz; ikisi arasında karar `security` incelemesindedir (Açık nokta 6). `message_revisions.previous_content_hash` aynı kurala tabidir.
5. **Giden mesajlar:** panelden yazılan gövde gönderimden **önce** şifrelenerek `messages`'a yazılır (`client_message_id` idempotency, mevcut); düz metin yalnızca bellekte ve kanal sağlayıcısına giden istekte bulunur. Taslak (gönderilmemiş) yazı sunucuda saklanmaz (istemcide kalır) veya ayrı kısa ömürlü şifreli depoda tutulur: ürün kararı (Açık nokta 7).
6. **Okuma:** yalnızca `packages/access` onayından sonra, sunucuda çözülür; çözülmüş gövde loglara, hata mesajlarına, kuyruğa (BullMQ işi yalnızca kimlik taşır, ADR-004) ve Zoho'ya gitmez (K13). Çözme her çağrıda `content.view` yetkisi (ADR-006) ve görüntüleme log'una bağlıdır. Zoho'ya yalnızca K5'in isteğe bağlı özet alanları (`write_fields`) gider.
7. **Medya:** aynı ilke; `media_objects.encrypted=true` zorunlu, nesne şifreli, anahtar kapsamı mesajla aynı kişi/kayıt kapsamında, `retention_until` doldurulur. Ayrıntı ve sunum güvenliği ayrı iştir (T-08, T-19 D5); bu ADR yalnızca "şifresiz medya kalıcı depoya yazılmaz" der.
8. **Arama etkisi:** şifreli gövde sunucu tarafı tam metin aramasını imkânsız kılar (T-25 "arama"). Kararlar ayrıdır: şimdilik arama hasta/kayıt/tarih/meta üzerindedir; içerik arama ya uygulama içinde çözerek sınırlı kapsamda ya da bulanık olmayan "blind index" ile yapılır (blind index sızıntı yüzeyi ekler). Karar bu ADR kapsamı dışıdır, Açık nokta 8.

### B. Ham payload (`webhook_events.payload`) TTL ve içerikten arındırma
1. **Ham payload geçici bir tampondur, arşiv değildir.** Amacı: imza doğrula → ham kaydet → 200 sözleşmesi ve yeniden işleme. Kalıcı içerik kaydı yalnızca şifreli `messages`'tadır.
2. **Yazarken koruma:** webhook sıcak yolunda (kural: hızlı 200) KMS çağrısına bağımlı olmamak için, ham gövde **kamu anahtarıyla (asimetrik/sealed zarf) şifrelenir**; yalnızca worker özel anahtarı tutar. Böylece webhook servisi sızsa bile geçmiş payload'ları çözemez. Düz jsonb saklama kaldırılır. Yöntem ve anahtar dağıtımı `security` incelemesinde **doğrulanacak**; geçişe kadar mevcut düz jsonb "geçici istisna" olarak risk kaydında kalır (T-22).
3. **Arındırma (scrub) tetikleyicisi:** olay `processed` olduktan ve türetilen `messages` satırları (gövdesi şifreli) commit edildikten **sonra**. Arındırma = payload'dan kişisel ve içerik alanlarının (mesaj metni, kişi adı, telefon/`wa_id`, konum, medya başlığı/açıklaması, kullanıcı adı) çıkarılıp yalnızca yapısal iskelet ve kimliklerin (olay türü, `wa_message_id`, zaman damgaları, durum kodları) bırakılmasıdır. `webhook_events` satırı kalır, `payload` yerine arındırılmış jsonb yazılır (tablo UPDATE'e açık, kural 2 kapsamı dışında; `messages`/`audit_logs`'a dokunulmaz).
4. **TTL [ÖNERİ]:** `processed` olay: işleme sonrası kısa süre (ör. 7 gün) sonra arındırılır (yeniden işleme/hata ayıklama penceresi). `failed`/`orphan` olay: çözülene kadar korunur ama üst sınırla (ör. 30 gün) sonra arındırılır veya imha kuyruğuna alınır; sınıra gelen orphan operasyonel olarak "yeniden işlenemez" olur (ADR-004 yönetim aracı açığıyla ilişkili). Değerler hukuk ve operasyon kararıdır (Açık nokta 3).
5. **Arındırma işi:** `apps/worker` içinde düzenli iş; idempotent, parti halinde, yalnızca durumu ve yaşı uyan satırlara dokunur; yaptığı sayıyı loglar (içerik loglamadan). Arındırma kaydı `audit_logs`'a toplu olay olarak yazılır (satır başına değil).
6. Aynı kural ADR-008'deki `zoho_owner_events` ham gövdesine de uygulanır.
7. Smoke ve testler yalnızca sahte veriyle çalışır (kural 1); arındırma testi, arındırılmış payload'da telefon/ad/metin desenlerinin kalmadığını doğrular.

### C. Append-only, `message_revisions` ve KVKK imha (legal_erase) ile uyum
1. `messages` ve `message_revisions` UPDATE/DELETE'e kapalı kalır (kural 2, ADR-002). Düzeltme ve redaksiyon **yeni satırdır**; gövde değişikliği için `message_revisions` satırı **şifreli yeni içerik** taşıyabilmelidir (mevcut şemada yoktur: yalnızca `previous_content_hash` var). Bu yüzden revizyon tablosuna şifreli içerik ve `key_ref` kolonları gerekir (taslak migration, aşağıda). Okuma kuralı: bir mesajın görünür gövdesi = en son `correct`/`redact` revizyonu (varsa), yoksa `messages.content`.
2. **`redact`** (ör. yanlışlıkla paylaşılan hassas bilgi): yeni revizyon, görünür içerik maskelenir; **eski gövdenin okunması** erişim kuralına bağlı kalır (denetim için; ADR-006 `audit.view`). Bu bir imha değildir.
3. **`legal_erase`** (K7, KVKK sorumlusu onayı, `approved_by` zorunlu pratikte): içeriği **kullanılamaz** kılma yöntemi **anahtar imhası (crypto-shredding)**'dır (ADR-002 VERİLDİ): ilgili kapsamın DEK'i (ve varsa HMAC anahtarı) yok edilir; `messages` satırı ve şifreli bayt dizisi append-only olarak durur ama okunamaz. `message_revisions` (`legal_erase`) ve `audit_logs` kaydı oluşur. Yasal saklama (legal hold) işaretli kapsamda imha ertelenir (işaretin tutulacağı yer taslak migration'dadır).
4. **Anahtar imhasının gerçekten imha olması şartları:** (a) DEK'in tüm kopyaları (KMS sürümleri, yedekler, anahtar yedekleri) yok edilir; (b) veritabanı yedekleri şifreli veriyi tuttuğundan, imha DEK'in bütün yedeklerinin silinmesine bağlıdır; (c) DEK'ten türeyen önbellekler ve ham payload'lar (B) önceden arındırılmıştır; (d) arama dizinleri/blind index varsa onlar da silinir. İmha sonrası `previous_content_hash`/`content_hash` tutulacaksa çözülemez olması gerekir (madde A-4).
5. **Granül sınırı:** kişi/kayıt bazlı DEK'te tek bir mesajın imhası mümkün değildir (A-3); tek mesaj imhası gerekiyorsa ya mesaj bazlı DEK ya da `redact` kullanılır. Bu karar hukuk talep türleriyle birlikte netleşir (Açık nokta 2).
6. **KVKK imha ile `audit_logs`:** `audit_logs.chat_id/patient_id` bilerek FK'sizdir (şema yorumu) ve içerik taşımaz; imhadan sağ çıkar. Audit `metadata` alanına içerik veya telefon yazılmaz (kontrol testi).
7. **Saklama süresi dolunca otomatik imha:** süre politikası (mesaj, medya, audit) hukuk kararıdır. Mekanizma: süre dolunca KVKK sorumlusu onayına giden imha kuyruğu (otomatik sessiz imha yok); sonuç `legal_erase` revizyonu + audit.

### D. ADR-004'ün neyi değiştirdiği
ADR-004 **silinmez ve yeniden yazılmaz**; üst kısmına "revize edildi" notu eklenir (öneri metin, insan onayıyla):
> **Revize edildi (2026-12-06): madde "messages.content yazılmaz" ve "Risk / açık işler" ilk maddesi ADR-009 ile değişmiştir.** K13 (sohbetler platformda izlenir ve yazılır) gövde saklamayı zorunlu kılar. Diğer tüm maddeler (kanal çözümü, idempotent yazım, FOR UPDATE, süpürücü, hata politikası, log kuralı) geçerlidir.

Değişenler:
| ADR-004 | ADR-009 sonrası |
|---|---|
| Karar madde 9: `content` yazılmaz (NULL) | `content` şifreli yazılır (A); düz metin hiçbir yerde kalıcı değil |
| Risk 1: `messages.content` şifreleme yöntemi AÇIK, içerik yalnızca `webhook_events.payload`'da düz | Şifreleme yöntemi karara bağlandı (taslak, onay bekler); payload şifreli ve TTL'li, içerikten arındırılır (B) |
| "Mesaj gövdesi saklanmaz" ilkesi (K5 gerekçesi) | Kalktı; K5'in yalnızca "Zoho'ya yalnızca özet" kısmı geçerli (platform içinde gövde var, Zoho'da yok) |
Değişmeyenler: worker'ın yalnızca `webhook_events.id` taşıyan iş sözleşmesi; log'da içerik/hata mesajı yok; `messages` için `ON CONFLICT DO NOTHING`; tek transaction.

**Worker etkisi (kodlanırken):** mesaj insert'i şifreleme adımını aynı transaction'da yapar; anahtar erişilemezse transaction geri alınır ve iş yeniden denenir (içerik düz yazılmaz, mesaj atlanmaz). `source_ref` yalnızca kaynak olayı gösterir.

### E. Mevcut verinin durumu
Faz 1'de yazılan `messages` satırlarında `content` NULL'dur ve **append-only olduğu için sonradan doldurulamaz.** Bu satırlar yalnızca sahte test verisidir (kural 1, T-03/T-05); geçmişe dönük doldurma yapılmaz. Gerçek veri gelmeden önce bu karar teyit edilir. Gerekirse geçmiş gövde, yeni revizyon türüyle (`correct`) eklenebilir ama payload TTL'i dolmuşsa kaynak yoktur (Açık nokta 9; "geçmiş mesaj göçü" K Faz-0 açık maddesidir).

## Neden
- Sohbetin platformda görünmesi (K13) gövdeyi zorunlu kılar; "saklamama"nın yerini, geri alınamaz hatayı önleyen şifreleme + imha yolu alır.
- Düz payload'ı bırakmak, şifreli `messages` tablosunu anlamsızlaştırır; güvenlik zayıf halkaya göre ölçülür (T-22).
- Crypto-shredding append-only kuralıyla uyumlu tek imha yoludur: satırı değiştirmeden okunamaz kılar (ADR-002).
- Webhook yolunda asimetrik zarf, "hızlı 200" ve KMS bağımlılığı çelişkisini çözer.

## Alternatifler
- Gövdeyi hiç saklamayıp Zoho/sağlayıcıdan okumak: K13 ile uyumsuz; Meta/QR geçmişi güvenilir okunamaz.
- Veritabanı şeffaf şifreleme (TDE/disk) tek başına: yetkili DB erişimine ve yedeklere karşı koruma vermez; ek olarak kullanılır, yerine geçmez.
- `messages.content` UPDATE ile maskelemek: kural 2 ve ADR-002'ye aykırı; reddedildi.
- Tetikleyici ile satır silme: ADR-002 §5 ile imha yöntemini imkânsız kılar; ertelendi/reddedildi.
- Payload'ı hiç saklamamak: imza sonrası ham kayıt ve yeniden işleme güvencesi (Redis kaynak değildir) kaybolur.
- Payload'ı sonsuza kadar saklamak: KVKK açısından ikinci kontrolsüz içerik deposu.
- Mesaj bazlı DEK: en ince imha, yüksek anahtar/işlem maliyeti; kişi bazlı DEK'in yeterliliği hukuk talebine bağlı.

## Riskler
- Anahtar kaybı = veri kaybı (yedek ve kurtarma prosedürü şart; KEK yedekleme sınavı rapor Faz 4).
- Anahtar yönetimi aracı ve hosting belirlenmedi (ADR-007 açığı); bu ADR onaylanmadan kod başlamaz.
- Kişi/kayıt bazlı DEK: yanlış kayda bağlanmış sohbet (ADR-008) yanlış anahtar kapsamına düşer; kapsam satır yazılırken sabittir ve `patient_id` düzeltilince anahtar değişmez. Hasta eşleşmesi belirsizken yazılan mesajlar için varsayılan kapsam `chat`'tir; kayıt bağlanınca imha granülü karışabilir. Çözüm yöntemi (kapsam eşlemesi tablosu) `security` incelemesinde.
- Çözme maliyeti ve toplu okuma: sohbet listesi ve widget için performans; önbelleğe çözülmüş içerik konmaz.
- Arama (T-25) ve raporlama içerik üzerinde sınırlanır.
- Arındırma yanlışlıkla gerekli kimliği silerse yeniden işleme bozulur: yalnızca `processed` ve commit sonrası satırlar arındırılır; `failed/orphan` daha uzun tutulur.
- Hukuk: CEO ve CRM ekibinin geniş içerik erişimi (K15), çalışan/hasta aydınlatması, saklama süresi, yurt dışı aktarım (Zoho/Meta tarafı) teyit bekler (K7, K14). Bu ADR hukuk sonucunu varsaymaz.
- Geçiş penceresi: onay ve uygulama arasında düz payload riski sürer (T-22). Kısa vadeli azaltma: Faz 2 koduna kadar gerçek veri alınmaması (kural 1).

## Açık noktalar (ürün sahibi / hukuk; [AÇIK] olanda varsayım yapılmaz)
1. **[AÇIK] Saklama süreleri** (mesaj, medya, audit, ham payload; K7/T-14). Ham payload için öneri 7 / 30 gün onay bekler.
2. **[AÇIK] İmha granülü:** kişi/kayıt bazlı mı, sohbet bazlı mı, mesaj bazlı mı DEK? Hukuk talep türü (tek mesaj mı, tüm kişi mi) bilinmeli.
3. **[AÇIK] `failed/orphan` payload'ların üst yaşı** ve yeniden işleme politikası (ADR-004 açığı).
4. **[AÇIK] Anahtar yönetimi aracı ve hosting** (KMS/HSM veya gizli yöneticisi; Türkiye K9).
5. **[AÇIK] Hukuk teyidi:** geniş içerik erişimi, aydınlatma, yurt dışı aktarım, legal hold süreci.
6. **[AÇIK] `content_hash`:** HMAC mı, hiç tutmama mı; imha sonrası bütünlük kanıtı ihtiyacı var mı?
7. **[AÇIK] Gönderilmemiş taslak** sunucuda şifreli tutulsun mu?
8. **[AÇIK] İçerik arama** gerekli mi, gerekirse hangi yöntemle (sınırlı çözme, blind index)?
9. **[AÇIK] Faz 1 test mesajları** (content NULL): doldurulmadan mı kalacak; geçmiş mesaj göçü (Faz-0 açık maddesi) yapılacak mı?
10. **Doğrulanacak:** AEAD kütüphane/algoritma seçimi, asimetrik zarf şeması, KMS gecikmesi ve kullanılabilirliği; Meta ve Zoho tarafında içerik saklama sürelerinin KVKK analizi.

## Etkilenen dosyalar ve tablolar
- Belge: `docs/adr/ADR-004-worker-ve-outbox-supurucu.md` (yalnızca "revize edildi" notu eklenecek, öneri metni yukarıda; bu ADR onaylanınca ayrı commit), `docs/karar-kaydi.md` (K5 notu, K7), `docs/takip.md` (T-16, T-22, T-14), `docs/adr/ADR-002` (crypto-shredding ile ilişki notu), `docs/api/openapi.yaml` (çözülmüş içerik yalnızca yetkili yanıtlarda).
- Mevcut tablolar, **değişmeden**: `messages` (content doldurulur, şema aynı), `message_revisions`, `audit_logs`, `media_objects`, `webhook_events` (payload içeriği arındırılır).
- Taslak migration listesi (**yazılmadı**; insan onayı sonrası):
  - `0008_message_encryption_columns`: `messages` için `content_key_ref text NULL`, `content_alg text NULL` (şifreli değer başlığında taşınmıyorsa); `content_hash` anlamının değişmesi için yorum/kısıt.
  - `0009_message_revisions_content`: `message_revisions` için şifreli `new_content text NULL`, `new_content_key_ref`, `new_content_alg` (yalnızca `correct`/`redact` için); CHECK: `legal_erase` içerik taşımaz.
  - `0010_webhook_payload_protection`: `webhook_events` için `payload_enc bytea NULL`, `payload_scrubbed_at timestamptz NULL`; `payload` NOT NULL kısıtının kaldırılması veya arındırılmış iskeletle doldurulması (kısıt kararı); arındırma sorgusu için `(status, received_at)` dizini zaten var.
  - `0011_encryption_keys_and_retention`: anahtar kapsamı kayıt tablosu (`data_key_refs`: kapsam türü/kimliği, KMS sürüm referansı, durum `active|destroyed`, `destroyed_at`) (anahtar **materyali** tabloda tutulmaz); `legal_holds` (kapsam, neden, bitiş); `retention_policies`.
  - Not: numaralar ADR-008 taslaklarıyla çakışmasın diye 0005–0007 ADR-008'e ayrıldı; gerçek sıra onay sırasına göre verilir.
  - `izgi_app` yetkileri ve `messages`/`message_revisions` için UPDATE/DELETE yasağı **korunur**.
- Kod (yazılmaz, Faz 2): `packages/crypto` (zarf şifreleme, anahtar sağlayıcı arayüzü; yeni paket → ADR/yapı onayı), `apps/worker` (şifreli insert, arındırma işi), `apps/webhook` (payload şifreleme), `packages/access` (içerik çözme kapısı), `packages/database` (sorgu katmanı).
