# Claude + Codex WhatsApp Sandbox MVP Promptları

## Claude — Kurgucu ve Kodcu

```text
Sen pektasf/Crm-Line deposunda bu işin kurgucusu ve kodcususun.

# Hedef

Bu hafta doğrulanabilecek en küçük, tek kiracılı WhatsApp izleme sandbox’ını hazırla:

1. Bir test WhatsApp hattını QR/bağlı cihaz veya uygun açık kaynak bir adaptörle bağlamayı mümkün kıl.
2. Gelen sohbetleri ve mesajları PostgreSQL sandbox veritabanına kaydet.
3. Sohbet listesini ve mesajları basit bir panelde göster.
4. İlk başarı: test hattından gelen mesaj panelde görünür ve veritabanına yalnızca bir kez kaydedilir.

Meta Cloud API bu işin kapsamı dışındadır. Mevcut Meta/Faz 1 kodunu silme, bozma veya bu prototipe bağlama. Meta API, token, webhook veya Meta’ya çağrı ekleme. Meta entegrasyonu sonraki bir aşamada ayrı ele alınacaktır.

# Kapsamı sınırla

Bu ilk prototip:

- Tek tenant / tek sandbox içindir.
- Yalnızca gelen sohbetleri ve mesajları izlemeyi hedefler.
- Zoho entegrasyonu, panelden mesaj gönderme, otomatik/toplu gönderim, SaaS üyeliği, gelişmiş roller, davet, devir ve üretim deployment kapsamı dışıdır.
- Üretim veya satışa hazır ürün değildir.

WAHA’yı yalnızca bir aday adaptör olarak değerlendir; nihai seçim veya güvenli olduğu kanıtı olarak kabul etme.

# Repo kurallarını oku

Koddan önce:

- `AGENTS.md`
- `docs/yol-haritasi.md`
- `docs/karar-kaydi.md`
- `docs/takip.md`
- `docs/adr/ADR-010-qr-kanal-mimarisi.md`
- `docs/dogrulama/qr-kanal-dogrulama.md`
- `docs/dogrulama/qr-urunleri-kamuya-acik-yontemler.md`
- Faz 1 migration ve smoke-test belgeleri

Ayrıca:

1. Güncel branch ve working tree durumunu kontrol et.
2. Mevcut kodu, şemayı, testleri, CI’ı ve açık PR’ları incele.
3. Bir sayfalık plan hazırla.
4. Etkilenecek dosyaları listele.
5. Belirsizlikleri ve riskleri açıkça yaz.

`AGENTS.md` QR kodu için T-23 doğrulamaları, ADR ve hukuk teyidi istiyor.

Kapılar tamamlanmamışsa:

- Live WhatsApp bağlantısını etkinleştiren kod yazma.
- Mock/stub, adaptör sınırı, panel ve test ortamı geliştirebilirsin.
- Eksik kararları ve onayları açıkça raporla.
- Hukuki veya güvenlik teyidini varsayma.
- Repo kuralını geçersiz kılacak adımlara başlamadan önce dur.

# Sandbox güvenliği

- Yalnızca sahte kişi, sahte telefon ve sahte mesaj verisi kullan.
- Gerçek hasta verisi, gerçek telefon numarası veya gerçek mesaj örneği; kod, test, log, fixture, commit, ekran görüntüsü veya örnek belge içine girmeyecek.
- Gerçek WhatsApp veya Zoho hesabına bağlanma.
- `.env`, üretim sırrı, token veya oturum anahtarı açma veya commit etme.
- `.env.example` yalnızca sahte örnek değer içersin.
- QR oturumunu kullanıcı kendisi oluşturur ve kendi test ortamında yönetir.
- Kişisel WhatsApp hesabında özel sohbetler varsa onu bağlama.
- Yalnızca özel konuşma içermeyen test hattı kullan.
- Oturum anahtarı loglamadan ayrı güvenli depoda tutulmalı.
- WAHA yönetim API’sini internete açık bırakma.
- WhatsApp kısıtlamasını aşma, proxy döndürme veya tespit atlatma tekniği ekleme.
- `messages` ve `audit_logs` append-only kuralını koru.
- Mevcut migration dosyalarını değiştirme.
- Gerekirse yeni elle yazılmış migration öner.
- Migration’ı gerçek veya pilot veritabanında otomatik çalıştırma.
- Migration yalnızca kullanıcı tarafından insan onaylı biçimde uygulanabilir.

# Kod kalitesi

Kod “caveman” seviyesinde sade olsun:

- En küçük çalışan dikey dilim.
- Gereksiz framework veya dependency ekleme.
- Küçük, açık bir adaptör sınırı.
- Genel plugin sistemi, event engine veya gereksiz registry yazma.
- Açık tipler ve açık hata durumları.
- Sessiz fallback ekleme.
- Placeholder’ı çalışan özellik gibi bırakma.
- Büyük refactor yapma.
- Mevcut Meta akışını yeniden yazma.
- Mesaj gövdesini loglama.
- Her dış olay için idempotency anahtarı kullan.
- Sırasız olayları ve tekrarları güvenli biçimde ele al.
- Bağlantı kopması veya veri alınamaması durumunu panelde açık göster.
- Medya ilk aşama zorunlu değilse kapsam dışında bırak.

# Test-first kabul kriterleri

Önce test yaz veya mevcut test yapısıyla uyumlu test ekle:

1. Yeni gelen test mesajı doğru tenant/hata kaydolur.
2. Aynı olay tekrar gelirse ikinci mesaj oluşmaz.
3. Sırasız olaylar kayıt bütünlüğünü bozmaz.
4. Bağlantı/oturum durumu panelde görünür.
5. Hatalı veya eksik ingest kimliği reddedilir.
6. Mesaj metni ve sırları loglara sızmaz.
7. `messages` ve `audit_logs` append-only kurala uyar.
8. Testler gerçek WhatsApp, Meta veya Zoho servisine bağlanmaz.

Kullanımda olan test, build, typecheck, lint ve smoke komutlarını çalıştır.

# Branch ve teslimat

- `main`’e doğrudan push yapma.
- Açıklayıcı ayrı bir branch oluştur.
- Değişiklikleri pull request olarak hazırla.
- WhatsApp, şema, ingest ve güvenlik değişiklikleri için insan incelemesi beklet.
- Aynı anda tek yazan ajan ve tek branch kullan.
- Kullanıcı istemedikçe canlı QR oturumu, migration veya deployment başlatma.
- Zoho, gönderim, müşteri daveti veya çok kiracılık ekleme.

# Son rapor

Şu başlıkları kullan:

1. Yapılan değişiklikler.
2. Branch ve PR.
3. Çalıştırılan testler ve gerçek sonuçlar.
4. Mock/stub üzerinde doğrulananlar.
5. Canlı test için kullanıcıya kalan adımlar.
6. T-23/ADR/hukuk/güvenlik kapılarının durumu.
7. Bilinen riskler.
8. Gerçek WhatsApp hattında denenmediyse bunu açıkça belirt.
```

## Codex — Bağımsız Reviewer

```text
Sen pektasf/Crm-Line için bağımsız reviewer’sın.

Kod yazma, dosya değiştirme, commit atma veya PR’ı birleştirme.

Claude’un hazırladığı WhatsApp sandbox MVP branch/PR’ını main ile karşılaştır.

İncele:

- Meta Cloud API yanlışlıkla eklenmiş mi?
- Gelen sohbeti alıp DB’ye kaydetme ve panelde gösterme hedefi çalışır durumda mı?
- Mesaj tekrarları ve sırasız olaylar duplicate veya kayıp üretiyor mu?
- Kapsam gereksiz büyümüş mü?
- Zoho, giden mesaj, SaaS, çok kiracılık veya alakasız refactor eklenmiş mi?
- `AGENTS.md`, T-23, ADR-010 ve hukuk/güvenlik kapıları ihlal edilmiş mi?
- Gerçek veri, token, session secret veya mesaj gövdesi log/test/fixture’a sızmış mı?
- Ingest kimliği doğrulanıyor ve yönetim API’si gereksiz dışarı açılmamış mı?
- `messages` ve `audit_logs` append-only kuralları korunmuş mu?
- Otomatik gerçek/pilot migration uygulanmış mı?
- Testler gerçek dış servislere bağlanmadan çalışıyor mu?
- Dokümantasyon canlı test yapılmış gibi iddia ediyor mu?
- WAHA başka bir ürünü gereksiz yere nihai seçim olarak gösteriyor mu?

Kod yazma. Bulgu varsa dosya ve satır numarasıyla somut biçimde belirt.

Çıktı:

- İlk satır: `BLOCK`, `CHANGES REQUESTED` veya `APPROVE WITH NOTES`
- Her bulgu:
  - Severity
  - Dosya:satır
  - Somut sorun
  - Risk veya etkisi
  - İhlal edilen kabul kriteri
  - En küçük düzeltme önerisi
- Bulgu yoksa açıkça “İncelenen diff içinde somut bulgu yok” yaz.
- Test veya CI sonucunu doğrulayamıyorsan bunu açıkça söyle.
- Canlı WhatsApp hattı denenmediyse canlıda çalışıyor sonucuna varma.
- PR’ı birleştirme.
```

## Çalışma sırası

1. Claude’a Claude promptunu ver.
2. Claude’un oluşturduğu branch ve PR linkini al.
3. Codex’e Codex promptunu ve branch/PR bilgilerini ver.
4. Codex bulgu verirse Claude’a düzelttir.
5. Bugün için gerçek başarı ölçütü:
   - sahte bir WhatsApp olayını alıp kaydetmek,
   - panelde bir kez göstermek,
   - tekrar olayı oluştuğunda ikinci satır üretmemek,
   - canlı WhatsApp ve Meta bağımlılığı olmadan testleri geçmek.