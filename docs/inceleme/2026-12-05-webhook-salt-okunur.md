# WhatsApp Cloud API ve Webhook Salt Okunur İnceleme

**İnceleme tarihi:** 2026-12-05  
**Kapsam:** Kod, örnek yapılandırma, mevcut dokümantasyon ve salt okunur yerel endpoint denemesi.  
**Sınırlar:** `.env` okunmadı. Meta Graph API üzerinde istek yapılmadı. Webhook'a POST gönderilmedi. Dosyalar dışında hiçbir ayar değiştirilmedi.

## Yapılanların Özeti

- Git çalışma ağacı ve fark özeti incelendi. O anda izlenmeyen tek dosya `docs/devam-plani.md` idi. **Güncelleme (2026-12-06):** bu dosya sonradan commit'lendi (`02e1c74`, PR #8); not artık tarihsel.
- Webhook yapılandırması, imza doğrulaması, `GET /webhooks/meta` ve `POST /webhooks/meta` işleyişi, ilgili test kodları ve dokümantasyon okundu.
- `http://127.0.0.1:3001/webhooks/meta` adresine geçersiz doğrulama parametreleriyle salt okunur GET denemesi yapıldı. Yerel sunucuya bağlantı kurulamadı.
- Depoda log dosyası bulunamadı. Docker süreç sorgusu çıktı vermedi; bu tek başına Docker'ın kurulu veya servislerin kapalı olduğunu kanıtlamaz.
- Önceki çalışma notu `docs/devam-plani.md`, Meta test numarasından webhook ve Zoho Leads'e giden zincirin daha önce çalıştığını bildiriyor. Bu bilgi mevcut denetimde bağımsız olarak doğrulanmadı.

## Tespit Edilen Hatalar / Eksikler / Güvenlik Noktaları

### Meta API ve sırlar

- WABA `30452318847600006` ve Phone Number ID `1478705381981161` için `subscribed_apps` durumu kontrol edilmedi.
- Meta access token geçerliliği ve izinleri kontrol edilmedi. Meta Graph API'ye GET isteği yapılmadı; bu nedenle bu durumlar **bilinmiyor**.
- Proje `AGENTS.md`, gerçek `.env` dosyasının okunmasını yasaklıyor. Bu nedenle `META_VERIFY_TOKEN`, `META_APP_SECRET`, `META_ACCESS_TOKEN` ve API sürümü gibi değerler incelenmedi. `.env.example` yalnızca örnek/boş değerler içeriyor ve gerçek kurulumun kanıtı sayılamaz.

### Webhook kodu

- `GET /webhooks/meta`: `hub.mode=subscribe`, eşleşen verify token ve boş olmayan challenge bekliyor. Başarılı durumda challenge'ı düz metin 200 ile, başarısız durumda 403 ile döndürüyor.
- `POST /webhooks/meta`: ham istek gövdesi üzerinde `X-Hub-Signature-256` / HMAC-SHA256 doğrulaması yapıyor. İmza geçersiz veya yoksa 401, imza geçerli ancak JSON bozuksa 400 veriyor. Olay PostgreSQL'e kaydedilemezse 500; kayıt sonrası kuyruk hatasında olay veritabanında kalıyor ve 200 dönülmesi hedefleniyor.
- İmza karşılaştırmasında sabit zamanlı `timingSafeEqual` kullanılıyor. GET verify token karşılaştırması da sabit uzunluğa indirgenerek yapılıyor.
- Kod ve test senaryoları okundu; bu denetimde test komutu çalıştırılmadı.

### Veri ve log riski

- Geçerli imzalı POST gövdesi `webhook_events.payload` içinde ham JSON olarak saklanıyor. Gövde mesaj veya kişi bilgisi içerebileceğinden erişim, saklama ve silme politikaları önem taşıyor. Bu denetimde POST isteği gönderilmedi.
- Dokümantasyon ve kod loglarda sorgu dizelerini, hata mesajlarını ve veritabanı hata ayrıntılarını gizlemeyi hedefliyor. Gerçek log bulunmadığından canlı log davranışı doğrulanamadı.

## Test Sonuçları

| Kontrol | Sonuç |
|---|---|
| Yerel webhook GET erişimi | Başarısız: `127.0.0.1:3001` adresine bağlantı kurulamadı; HTTP yanıt kodu alınamadı. |
| Geçerli verify token ile GET doğrulaması | Sunucu erişilemediği için canlı test edilmedi. |
| Meta Graph API token/izin kontrolü | Yapılmadı; durum bilinmiyor. |
| WABA / Phone Number `subscribed_apps` | Yapılmadı; durum bilinmiyor. |
| Webhook POST / imza testi | Canlı veya yerel HTTP isteği gönderilmedi. Yalnızca test kodu incelendi. |
| Log incelemesi | Depoda log dosyası bulunamadı; çalışan servis loglarına erişilemedi. |
| Dosya değişikliği | İnceleme sırasında dosya değiştirilmedi. |

## Önerilen Düzeltme / Takip Planı

1. Yerel webhook ve bağımlılıkların durumunu, sırları göstermeyen yöntemlerle doğrulayın.
2. Yetkili ve güvenli bir ortamdan Meta Graph API'ye yalnızca GET çağrıları yaparak token geçerliliği, izinler ve iki kimliğin `subscribed_apps` durumunu doğrulayın. Token'ı komut geçmişine veya çıktıya yazdırmayın.
3. Sunucu çalışırken doğru verify token ile GET'in 200/challenge, yanlış token ile 403 döndürdüğünü doğrulayın.
4. POST imza ve payload akışını yalnızca izole ortamda, sahte payload ve test sırlarıyla doğrulayın; canlı Meta ayarlarına veya canlı veritabanına yazmayın.
5. Ham webhook payload'ı için erişim, saklama süresi ve silme kapsamını gözden geçirin.

Bu rapordaki eksikler inceleme bulgusudur; herhangi bir düzeltme uygulanmamıştır.
