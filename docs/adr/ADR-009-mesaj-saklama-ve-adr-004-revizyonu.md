# ADR-009: Mesaj saklama (kalıcı), alan düzeyinde şifreleme, ham payload TTL, imha ve ADR-004 revizyonu
Durum: Taslak, K17–K21'e göre yeniden yazıldı (2026-12-06). **`security` yeniden incelemesi, hukuk teyidi ve insan onayı gerekli.** Kod ve migration yazılmaz (kural 3, 5). Kaynak kararlar: K5, K7, K13, K14, K15, K17, K18, K19; takip T-14, T-16, T-22, T-28 (f, g), T-29 (b). Bağlı ADR'ler: ADR-002 (crypto-shredding VERİLDİ), ADR-004, ADR-006, ADR-007, ADR-008. Rapor v2.1 §13.2, §13.4, §13.5. Güvenlik bulgusu Y-5, O-6.

Sayısal süreler [ÖNERİ]'dir. **Saklama süreleri politika konusudur** (hukuk danışmanı, K7/T-14); bu ADR süre dayatmaz, mekanizmayı ve süreyi **ayarlanabilir** kılar. **[doğrulanacak]** resmî kaynakla teyitsizdir; **[AÇIK]** olanda varsayım yapılmaz.

## Revizyon notu
| Kaynak | Değişiklik | Durum |
|---|---|---|
| K18 | Tüm trafik (gruplar dahil) **kalıcı** saklanır; karantina/14 gün önerisi (ADR-007 K4) reddedildi. Süre politikadır, imha burada (C). İçeride filtre/gizleme için veri modeli yeri bırakıldı (F). Giden mesaj kaynağı `phone`/`platform` | Kapandı (tasarım); KVKK hukuk bekler |
| K17 | Anahtar hiyerarşisi tenant'a bağlı: **tenant başına KEK**, DEK kapsamı tenant içinde; tüm yeni tablolar tenant'lı (A-2, G) | Kapandı (tasarım) |
| Codex | `zoho_owner_events` ham bildirimleri TTL kapsamında (B-6); **imha birimi** (mesaj/kişi/sohbet), **yedek/WAL**, **legal hold**, **KMS/DEK silme kanıtı** eklendi (C-3..C-8); migration taslak listesi tamamlandı (G); secret materyali DB'ye konmaz (A-9) | Kapandı (tasarım) |
| K19 | Grup ve onay bekleyen sohbetler de aynı saklama/imha kurallarına tabidir; spam işaretli sohbet silinmez, görünürlüğü gizlenir (F-3) | Kapandı |
| K20 | `chat_owner_history` retention'ı audit politikasına bağlandı (C-9) | Kapandı |
| Y-5, O-6 | DEK kapsamı, `content_hash` HMAC/yok, UPDATE ile arındırmanın yedek/WAL izi: C-5, A-4, B-7 | Tasarım; `security` yeniden inceler |

## Bağlam
ADR-004 `messages.content` yazmama kararı verdi; K13 sohbetlerin platformda görünüp yazılmasını zorunlu kılar, dolayısıyla gövde saklanmalıdır (T-16). Bugün gövde **fiilen `webhook_events.payload` içinde düz jsonb** durur (T-22); "mesaj saklanmıyor" yanlış güvencedir. K18 kapsamı genişletir: hat olduğu gibi yansır, gruplar dahil, kalıcı. Bu hâlde saklanan şey sağlık verisi, üçüncü kişi verisi (grup üyeleri) ve çalışanın olası kişisel yazışmasını (K14: şahsi konuşma **politika olarak yasak**, ama teknik denetim değil) içerebilir; bu yüzden şifreleme, erişim ve imha mekanizmaları güçlü, süre ve hukuki dayanak ise politika/hukuk konusudur.

Mevcut şema hazır: `messages.content text NULL`, `content_hash`, `media_objects.encrypted/retention_until`, `message_revisions.action IN ('redact','correct','legal_erase')`, `webhook_events` (güncellenebilir), `messages`/`message_revisions`/`audit_logs` için UPDATE/DELETE yok (kural 2).

## Karar

### A. Gövde saklanır, yalnızca şifreli
1. `messages.content` doldurulur; **düz metin hiçbir kalıcı tabloya yazılmaz.** Değer uygulamada üretilmiş zarf şifreleme çıktısıdır (AEAD, ör. AES-256-GCM; algoritma/kütüphane `security` incelemesinde **doğrulanacak**). Veritabanı düz metin görmez.
2. **Anahtar hiyerarşisi (K17):** platform KMS kökü → **tenant başına KEK** → DEK. Tenant'ın KEK'i başka tenant'ı çözemez; tenant ayrılınca KEK imhası tüm tenant verisini kullanılamaz kılar (tenant çıkış/imha yolu). KEK uygulama ortamı dışında KMS'te/gizli yöneticide durur (ADR-007 K3; Türkiye hosting K9; KMS seçimi Açık 4). Şifreli değer başlığı `alg`, `key_ref`, `nonce` taşır. KEK döndürme DEK'leri yeniden sarar.
3. **DEK kapsamı = imha birimi (güvenlik kararı).** Öneri (hukuk talep türlerine bağlı, Açık 2): **kişi/kayıt bazlı DEK** (`organization + patient`); hastası olmayan sohbet ve **grup sohbeti** için **`chat` kapsamlı DEK**. Gerekçe: K7 talepleri bir ilgili kişiye aittir; sohbet bazlı DEK K1 paylaşılan numarada başkasının mesajını da yok eder; mesaj bazlı DEK milyonlarca anahtar yönetimi getirir. Kapsam satır yazılırken belirlenir ve sonradan değişmez (satır güncellenemez). İmha birimleri ve karşılıkları C-2'dedir.
4. **`content_hash` çıplak özet olmaz:** ayrı anahtarlı HMAC (tenant başına, DEK'ten ayrı, imhada yok edilebilir) veya hiç tutulmaz (Açık 6). `previous_content_hash` aynı kurala tabidir.
5. **Giden mesajlar:** panelden yazılan gövde gönderimden önce şifrelenerek yazılır (`client_message_id` idempotency). Telefondan yazılan mesaj (K18) yansıma olarak aynı yoldan şifreli yazılır ve `origin='phone'` etiketlenir; platform `origin='platform'`. Düz metin yalnızca bellekte ve kanal isteğinde bulunur. Taslak sunucuda saklanmaz (Açık 7).
6. **Okuma:** yalnızca `packages/access` onayından sonra sunucuda çözülür; çözülmüş gövde loglara, hata iletilerine, kuyruğa (BullMQ işi yalnızca kimlik taşır) ve Zoho'ya gitmez (K13). Çözme her çağrıda `content.view` ve görüntüleme audit'ine bağlıdır (çözmeden önce audit yazılır, ADR-007 K3).
7. **Medya:** `media_objects.encrypted=true` zorunlu, anahtar kapsamı mesajla aynı, `retention_until` doldurulur. Sunum güvenliği ayrı iştir (T-08, T-19).
8. **Arama:** şifreli gövde sunucu tarafı tam metin aramayı imkânsız kılar (T-25); şimdilik arama kayıt/tarih/meta üzerinde. İçerik arama kararı Açık 8.
9. **Secret materyali DB'ye konmaz (Codex):** KEK/DEK materyali, HMAC anahtarı, OAuth refresh token, Zoho webhook token'ı, QR oturum sırları, MFA sırları veritabanında düz veya geri çözülebilir saklanmaz. Veritabanında yalnızca `secret_ref`/`key_ref` (gizli yönetici/KMS sürüm işaretçisi) bulunur. Şema incelemesinde "materyal içeren kolon yok" kontrolü yapılır; yedekler bu sayede sırrı taşımaz.

### B. Ham payload TTL ve içerikten arındırma
1. **Ham payload geçici tampondur, arşiv değildir.** İmza doğrula → ham kaydet → 200 → kuyruk. Kalıcı içerik yalnızca şifreli `messages`'tadır.
2. **Yazarken koruma:** webhook sıcak yolu KMS'e bağımlı olmasın diye ham gövde **kamu anahtarıyla (sealed zarf)** şifrelenir; özel anahtar yalnızca worker'dadır. Düz jsonb kalkar. Anahtar dağıtımı **doğrulanacak**; geçişe kadar düz jsonb "geçici istisna" riskidir (T-22). Kamu anahtarı tenant'a özeldir.
3. **Arındırma tetikleyicisi:** olay `processed` ve türetilen `messages` (şifreli) commit edildikten sonra. Arındırma: kişisel/içerik alanları (metin, ad, telefon/`wa_id`, konum, medya açıklaması, kullanıcı adı) çıkarılır; yapısal iskelet kalır (olay türü, `wa_message_id`, zaman, durum). Satır kalır, `payload` arındırılmış jsonb ile değişir, `payload_enc` boşaltılır.
4. **TTL [ÖNERİ]:** `processed` olay 7 gün; `failed/orphan` çözülene kadar, üst sınır 30 gün (sonra arındırma/imha kuyruğu). Değerler politika (Açık 3). K18 kalıcı saklama **mesaj** içindir; ham payload için değil.
5. **Arındırma işi:** `apps/worker`, idempotent, parti halinde, yalnızca durum+yaş uyan satırlara dokunur; sayıyı içeriksiz loglar; toplu olay olarak audit'e yazar.
6. **`zoho_owner_events` (Codex, ADR-008 C-6):** Zoho bildirim ham gövdesi (kayıt kimlikleri, `affected_fields` değerleri, olası kişi adı/e-posta) kişisel veri taşıyabilir; B-2..B-5 kuralları **aynen** uygulanır: sealed zarf, `processed` sonrası 7 gün, `failed` 30 gün üst sınır, `payload_scrubbed_at`. Geçersiz token'lı gövde kalıcı yazılmaz (DoS; ADR-007 K7). Aynı kural QR kanalı ham olayları ve Zoho Lead isteği/yanıt gövdeleri için de geçerlidir.
7. **UPDATE ile arındırmanın izi (O-6):** `UPDATE` PostgreSQL'de eski satır sürümünü `dead tuple` olarak, WAL'da ve yedekte bırakır. Bu yüzden: (a) içerik arındırmadan **önce** sealed zarfla şifreli olduğundan eski sürüm de şifrelidir ve imha C-5'teki yedek kuralına bağlanır; (b) tablo kısa ömürlü partition'lara bölünüp süresi dolan partition DROP edilmesi (UPDATE yerine) [ÖNERİ, `security` incelemesi]; (c) `VACUUM` ve yedek saklama süresi TTL ile uyumlu seçilir (C-5).
8. Test yalnızca sahte veriyle (kural 1); arındırılmış payload'da telefon/ad/metin desenleri kalmadığı doğrulanır.

### C. Append-only, saklama süresi ve KVKK imha
1. **Append-only:** `messages`, `message_revisions`, `audit_logs`, `chat_owner_history` UPDATE/DELETE'e kapalı (kural 2). Düzeltme/redaksiyon yeni satırdır; `message_revisions` şifreli yeni içerik + `key_ref` taşıyabilmelidir (G). Görünür gövde = en son `correct`/`redact` revizyonu, yoksa `messages.content`.
2. **İmha birimi (Codex):** talep türü ve karşılığı:
   | Talep | Birim | Yöntem |
   |---|---|---|
   | Tek mesaj (yanlış paylaşım) | mesaj | `redact` (görünür maske; eski gövde `audit.view`/denetim erişimiyle okunur, imha **değildir**) veya mesaj bazlı DEK varsa DEK imhası |
   | Bir kişi/hasta (ilgili kişi talebi) | kişi/kayıt DEK kapsamı | DEK imhası; o kişinin tüm mesajları + medyası |
   | Bir sohbet / grup | `chat` DEK kapsamı | DEK imhası; sohbetteki başkalarının (K1 paylaşımı, grup üyeleri) mesajları da gider, bu kabul edilmeli (Açık 2) |
   | Tenant ayrılması | tenant KEK | KEK imhası |
   Grup üyesi (üçüncü kişi) talebinde yalnızca o kişinin mesajlarını ayıran birim yoktur: grup `chat` kapsamlıdır; seçenek mesaj bazlı DEK veya `redact` (Açık 2).
3. **`legal_erase` = crypto-shredding (ADR-002):** ilgili kapsamın DEK'i (ve HMAC anahtarı) yok edilir; satır ve şifreli baytlar append-only durur, okunamaz. `message_revisions` (`legal_erase`) + audit oluşur; KVKK sorumlusu onayı (`approved_by`) zorunludur.
4. **Legal hold:** hukuki saklama işaretli kapsamda imha **ertelenir**: `legal_holds` (tenant, kapsam, neden, açan, bitiş). Hold varken (a) `legal_erase`, (b) süre dolum imhası, (c) B-4 payload imhası bu kapsam için durur. Hold açma/kaldırma yalnızca `grant.manage` + step-up, ikinci CEO bildirimi, audit (ADR-006). Hold, imha talebi ile çakışırsa talep bekletilir ve ilgili kişiye hukuk yolu ile yanıt verilir (Açık 5).
5. **Yedek ve WAL (Codex):** DEK imhası veritabanı yedeklerindeki şifreli baytları okunamaz yapar **yalnızca** DEK'in **hiçbir kopyası** (KMS sürümleri, KMS yedeği, anahtar yedek dışa aktarımı, çalışan bellek önbelleği, DR bölgesi) kalmadığında. Kural: (a) DEK **veritabanı yedeğine ve WAL'a asla girmez** (A-9); (b) anahtar yedeği ayrı döngüde, **veri yedeğinden kısa/aynı** saklama süresine sahiptir ve imhada anahtar yedeklerinden de silinir; (c) veri yedekleri kişisel veri taşıdığı sürece saklama penceresi (ör. 35 gün [ÖNERİ]) politika olarak açıkça yazılır; geri yüklenen eski yedek imha edilmiş kapsamı yeniden "canlandıramaz" çünkü DEK yoktur; (d) geri yükleme sonrası **imha defteri** (`data_key_refs.state=destroyed`) yeniden uygulanır; (e) WAL arşivi şifreli ve saklama süresi sınırlıdır; PITR penceresi hukuka bildirilir. KEK/DEK yedekleme sınavı rapor Faz 4.
6. **DEK/KMS silme kanıtı (Codex):** imha "yapıldı" sayılması için: (a) KMS'te anahtar sürümünün **yok etme planlaması/silme** olayı ve bekleme süresi sonrası kesin silme kaydı (sağlayıcı olay günlüğü, [doğrulanacak] sağlayıcı yeteneği); (b) `data_key_refs`'te `state=destroyed`, `destroyed_at`, imha onaylayan ve KMS olay kimliği; (c) **doğrulama testi:** imha sonrası kapsamdaki örnek mesajın çözülemediğinin (deneme + hata kodu) kaydı, audit'e hash'li olarak yazılır (çözülmüş içerik yazılmaz); (d) yedek penceresi dolana dek "kısmi imha" durumu açıkça izlenir (`destroyed`, `backups_expired_at`). Kanıt paketi KVKK sorumlusuna verilir. Anahtar silme **geri alınamaz**; bu yüzden iki kişi onayı (KVKK sorumlusu + CEO/yetkili) ve bekleme süresi [ÖNERİ] 7 gün.
7. **`audit_logs` ve imha:** `audit_logs.chat_id/patient_id` bilerek FK'sizdir, içerik taşımaz ve imhadan sağ çıkar. Audit `metadata`'ya içerik/telefon yazılmaz (kontrol testi).
8. **Saklama süresi (K18: kalıcı, politika):** varsayılan **süresiz** (ürün sahibi kararı; depolama maliyeti kabul), fakat süre **tenant politikasıdır** (`retention_policies`: mesaj, medya, audit; kapsam: hat/kanal, sohbet türü grup/tekil, etiket). Süre dolarsa otomatik sessiz imha **yok**: KVKK sorumlusu onayına giden imha kuyruğu (C-3 yolu). Süre değeri ve hangi sohbetin hangi süreye bağlanacağı **[AÇIK, T-29 b]**; platform bunu karar vermez, ayarlanabilir sunar.
9. **`chat_owner_history` ve `chat_link_reviews`** (ADR-008) çalışan/CRM kararı kimlikleri taşır; saklama süresi audit politikasına bağlıdır, içerik taşımaz. Kullanıcı hesabı silinirse kimlik alanı takma kimlikle değiştirilemez (append-only); kullanıcı kaydı anonimleştirilir (`users` pasif, ad maskelenir), history satırları referansla kalır.

### D. ADR-004'ün neyi değiştirdiği
ADR-004 silinmez; üst kısmına insan onayıyla şu not eklenir:
> **Revize edildi (2026-12-06): madde "messages.content yazılmaz" ve "Risk / açık işler" ilk maddesi ADR-009 ile değişmiştir.** K13/K18 (sohbetler platformda izlenir ve yazılır, kalıcı saklanır) gövde saklamayı zorunlu kılar. Diğer maddeler (kanal çözümü, idempotent yazım, FOR UPDATE, süpürücü, hata politikası, log kuralı) geçerlidir.

| ADR-004 | ADR-009 sonrası |
|---|---|
| `content` yazılmaz (NULL) | `content` şifreli yazılır (A); düz metin kalıcı hiçbir yerde yok |
| Risk 1: şifreleme AÇIK, içerik yalnızca `payload`'da düz | Şifreleme karara bağlandı (taslak); payload şifreli, TTL'li, arındırılır (B) |
| "Mesaj gövdesi saklanmaz" (K5 gerekçesi) | Kalktı; Zoho'ya yalnızca K5 özet alanları (platformda gövde var, Zoho'da yok) |
Değişmeyenler: worker iş sözleşmesi (yalnızca `webhook_events.id`), log'da içerik yok, `ON CONFLICT DO NOTHING`, tek transaction. **Worker etkisi:** insert şifrelemeyi aynı transaction'da yapar; anahtar erişilemezse geri alınır ve yeniden denenir (düz yazılmaz, mesaj atlanmaz).

### E. Mevcut verinin durumu
Faz 1'de yazılan `messages.content` NULL'dur, append-only olduğundan doldurulamaz; yalnızca sahte test verisidir (kural 1). Geçmişe dönük doldurma yapılmaz. Gerekirse `correct` ile eklenebilir, ancak payload TTL dolmuşsa kaynak yoktur (Açık 9).

### F. K18: içeride filtre/gizleme için veri modeli yeri (bu ADR'de uygulanmaz)
1. Politika: şahsi konuşma yasağı **politikadır**; teknik denetim değildir. Yansıyan her şey saklandığı için ihlal de kaydolur; çalışan aydınlatması/yazılı onay ve filtre/gizleme **hukuk teyidine** bağlıdır (K14, T-29 b). Hukuk teyidi olmadan filtre kuralları sihirli biçimde "şahsi konuşmayı sil" işlevi olarak kullanılmaz.
2. **Sonraki faz için model:** `chats.chat_kind` (`direct|group`), `chats.peer_cc` (arayan ülke kodu), `chats.peer_prefix` (numara öneki), `chats.visibility_state` (`normal|hidden|restricted`) ve filtre kuralı tablosu `chat_filter_rules` (tenant, hat, koşul: tür/önek/ülke, eylem: `hide|restrict_view`). Filtre **silmez**; yalnızca görünürlüğü/erişimi daraltır (içerik DEK'te durur, erişim servisi reddeder). Kural değişikliği yetkili işlemdir, audit'e yazılır.
3. **Spam işaretli sohbet (K19)** ve gizlenmiş sohbet silinmez; `visibility_state` ile listeden çıkar, saklama kuralları geçerlidir (K18 kalıcı).
4. **Grup üyesi üçüncü kişi** verisi: sohbet `chat` kapsamlı DEK'tedir; aydınlatma/hukuki dayanak ve ilgili kişi hakları teyit bekler (Açık 5).

## Neden
- Sohbetin platformda görünmesi (K13) ve kalıcı saklama (K18) gövdeyi zorunlu kılar; geri alınamaz hatayı önleyen yol şifreleme + crypto-shredding'dir.
- Tenant KEK'i, çok kiracılı izolasyonun (K17) kriptografik sınırını verir.
- Düz payload'ı bırakmak şifreli `messages`'ı anlamsızlaştırır; güvenlik zayıf halkaya göre ölçülür (T-22).
- Crypto-shredding append-only kuralıyla uyumlu tek imha yoludur; yedek/WAL kuralı olmadan "imha" iddiası boştur.
- Süreyi politika yapmak, hukuk kararı gelmeden kodun karar dayatmasını önler.

## Alternatifler
- Gövdeyi saklamayıp Zoho/sağlayıcıdan okumak: K13/K18 ile uyumsuz. Yalnızca TDE/disk şifrelemesi: yedek ve yetkili DB erişimine karşı yetmez; ek olarak kullanılır.
- `messages.content` UPDATE ile maskeleme, tetikleyici ile satır silme: kural 2/ADR-002 ihlali; reddedildi.
- 14 gün karantina (ADR-007 K4): K18 reddetti.
- Payload'ı hiç saklamamak (yeniden işleme kaybolur) veya sonsuza dek saklamak (ikinci kontrolsüz içerik deposu): reddedildi.
- Mesaj bazlı DEK: en ince imha, yüksek maliyet; kişi bazlı yeterliliği hukuka bağlı. Tek global KEK (çok kiracılı): izolasyon ve tenant imhası yok; reddedildi.

## Riskler
- Anahtar kaybı = veri kaybı; yedek ve kurtarma prosedürü şart. KMS aracı ve hosting belirsiz (ADR-007 açığı); onaysız kod başlamaz.
- Kalıcı saklama + grup + çalışanın olası kişisel yazışması: KVKK maruziyeti büyür; politika yasağı teknik güvence değildir. Hukuk teyidi olmadan gerçek veriyle çalışılmaz (kural 1).
- Yanlış bağlanmış sohbet yanlış DEK kapsamına düşer (kapsam sabit); kayıt bağlandığında imha granülü karışır. Çözüm: kapsam eşlemesi tablosu (`data_key_refs.scope`), `security` incelemesinde.
- Yedek/WAL penceresi içinde imha "tam" değildir; kısmi imha durumu raporlanır (C-6).
- Çözme maliyeti, toplu okuma performansı; çözülmüş içerik önbelleğe konmaz. Arama sınırlı.
- Arındırma gerekli kimliği silerse yeniden işleme bozulur: yalnızca `processed` ve commit sonrası satırlar.
- Hold ile imha talebi çatışması ve KVKK yanıt süresi: hukuk süreci tanımsız (Açık 5).
- Geçiş penceresi: onay ile uygulama arasında düz payload riski (T-22); önlem: Faz 2 koduna kadar gerçek veri yok.

## Açık noktalar (ürün sahibi / hukuk; [AÇIK]'ta varsayım yapılmaz)
1. **[AÇIK]** Saklama süreleri (mesaj, medya, audit, history; hat/grup/tekil bazında) ve süre dolum imhası (T-14, T-29 b). Ham payload için 7/30 gün onay bekler.
2. **[AÇIK]** İmha granülü: kişi/kayıt, sohbet, mesaj bazlı DEK; grup üyesi üçüncü kişi talebi nasıl karşılanır.
3. **[AÇIK]** `failed/orphan` payload üst yaşı ve yeniden işleme (ADR-004 açığı).
4. **[AÇIK]** KMS/HSM veya gizli yönetici ve hosting (Türkiye K9); silme bekleme süresi ve yetenek **[doğrulanacak]**.
5. **[AÇIK]** Hukuk teyidi: geniş içerik erişimi (K15), grup/üçüncü kişi, çalışan aydınlatma/onay, filtre/gizleme, yurt dışı aktarım, legal hold ve ilgili kişi yanıt süreci, yedek saklama penceresi.
6. **[AÇIK]** `content_hash`: HMAC mı, hiç mi; imha sonrası bütünlük kanıtı gerekir mi?
7. **[AÇIK]** Gönderilmemiş taslak sunucuda şifreli tutulsun mu?
8. **[AÇIK]** İçerik arama gerekli mi, hangi yöntemle?
9. **[AÇIK]** Faz 1 test mesajları (`content` NULL) ve geçmiş mesaj göçü.
10. **[AÇIK, T-29 b]** Çalışanın kişisel yazışması (K14) ile "olduğu gibi yansıma" (K18) çelişkisi: hangi hukuki dayanak ve hangi azaltma (filtre, aydınlatma)?
11. **Doğrulanacak:** AEAD/asimetrik zarf seçimi, KMS gecikmesi ve silme olayları, PostgreSQL partition DROP ve yedek davranışı, Meta/Zoho saklama süreleri.

## Etkilenen dosyalar ve tablolar
- Belge: `docs/adr/ADR-004-...md` ("revize edildi" notu, onay sonrası ayrı commit), `docs/karar-kaydi.md` (K5, K7, K18), `docs/takip.md`, `docs/adr/ADR-002` (crypto-shredding notu), `docs/api/openapi.yaml` (çözülmüş içerik yalnızca yetkili yanıtta).
- Mevcut, değişmeden: `messages` (content doldurulur), `message_revisions`, `audit_logs`, `media_objects`, `webhook_events`.
- **G. Taslak migration listesi (yazılmadı; numaralar öneridir, ADR-008 listesiyle tek sıraya birleştirilir, insan onayı):**
  - `0012_message_encryption_columns`: `messages.content_key_ref`, `content_alg`; `messages.origin` (`platform|phone`; ADR-008 ile ortak); `content_hash` anlam yorumu.
  - `0013_message_revisions_content`: şifreli `new_content`, `new_content_key_ref`, `new_content_alg`; CHECK: `legal_erase` içerik taşımaz.
  - `0014_payload_protection_ttl`: `webhook_events.payload_enc bytea`, `payload_scrubbed_at`; `payload` NOT NULL gevşetilir; **`zoho_owner_events` aynı alanlar** (TTL); `(status, received_at)` dizini; partition kararı (B-7) ayrı değerlendirilir.
  - `0015_encryption_keys_and_retention`: `tenant_keks` (tenant, `kms_key_ref`, durum; **materyal yok**), `data_key_refs` (tenant, kapsam türü/kimliği, KMS sürüm `key_ref`, `state active|destroyed`, `destroyed_at`, `destroy_event_ref`, `approved_by`, `backups_expired_at`), `legal_holds` (tenant, kapsam, neden, açan, bitiş), `retention_policies` (tenant, kapsam, süre, eylem=onay kuyruğu), `erasure_requests` (talep birimi, durum, onay).
  - `0016_chat_filter_model`: `chats.chat_kind`, `peer_cc`, `peer_prefix`, `visibility_state`; `chat_filter_rules` (F).
  - Rol eşlemesi, owner history, onay kuyruğu, tenant kolonları ve `zoho_connections`: ADR-008 `0005–0011` listesindedir.
  - `izgi_app` yetkileri dar tutulur; `messages`/`message_revisions`/`audit_logs`/`chat_owner_history` için UPDATE/DELETE yasağı **korunur**; anahtar/retention tablolarının yazımı dar kimlikten geçer (ADR-007 K-3).
- Kod (yazılmaz, Faz 2): `packages/crypto` (zarf şifreleme, KMS arayüzü; yeni paket onayı), `apps/worker`, `apps/webhook`, `packages/access`, `packages/database`.
