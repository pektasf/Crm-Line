# Devam planı (nerede kaldık)

Son güncelleme: 2026-12-05 (akşam). Bu dosya, ertesi gün işe hızlı dönmek içindir. Kural kaynağı `AGENTS.md`, iş listesi `docs/takip.md`; burada tekrar edilmez, yalnızca "şimdi ne yapacağız" yazılır.

## 1. Durum özeti
- **Faz 1 kodu `main`'de** (PR #4). Gerçek Meta test numarası → webhook → DB → worker → Zoho Leads zinciri, resim indirme, OAuth yenileme ve yerel smoke (31/31) kanıtlandı.
- **G1 kapısı KOŞULLU geçildi** (PR #7, ürün sahibi onayı). `AGENTS.md` Faz 2 diyor ama **Faz 2 kodu K1–K3 kapanana kadar yazılmaz** (kural 5). Tasarım/ADR/araştırma paralel sürer.
- Kapsam kararı: deneme Zoho sürümü, **şimdilik yalnızca Leads**; Contacts sonra (T-12, T-18).
- OAuth hata politikası: `oauth_*` hatası iş deneme hakkını tüketmez, iş `dead` olmaz (T-17, karar A).

## 2. G1 koşulları: durum ve sıradaki işler
| Koşul | Durum | Sıradaki iş | Kim |
|---|---|---|---|
| **K3** güvenlik sertleştirmeleri (T-19) | **KAPANDI** (PR #8 birleşti, 2026-12-05). `security` 3. tur: O1 düzeltildi, D1 kapandı; D2–D6 düşük, takip.md T-19'da | Yok (kalanlar küçük) | — |
| **T-20** Meta token + `subscribed_apps` doğrulaması (inceleme 2026-12-05) | **BLOK (T-21).** Meta uygulamayı kısıtladı (2026-12-06); itiraz iletimi ürün sahibi teyidine bağlı. Salt okunur inceleme bu durumları bilinmiyor bırakmıştı | Kısıt kalkana kadar Meta'ya istek yok. Yerel smoke 31/31 ve gerçek sunucuda GET 403/POST 401 doğrulandı (2026-12-06). Kısıt kalkınca token/izin/`subscribed_apps` GET kontrolü | Meta + siz |
| **K2** Zoho alan metadata (T-02) | **Açık.** Refresh token kapsamı yetmiyor: `GET /settings/fields` → `OAUTH_SCOPE_MISMATCH` | Self Client'ta yeni grant kodu üret, kapsama `ZohoCRM.settings.fields.READ` ekle (kapsam adı doğrulanacak), kodu ajana ver; ajan `.env`'ye yazıp Leads alanlarını (`Skype_ID`, `Industry`: tür, uzunluk, picklist) doğrular | Siz + ajan |
| **K1** migration'ların gerçek ortama uygulanması (T-05) | **Açık, insan işi.** Yalnızca yerel Docker DB'lerde uygulandı | Gerçek/pilot DB'de: yedek → 0002 → 0003 → eski worker'ları durdur → 0004; `izgi_app` ile `SET ROLE` kaydı. Ajan komutları hazırlar, çalıştırmaz | Siz |

K1–K3 kapanınca: `AGENTS.md` Faz 2 koduna başlama notu güncellenir (`takip.md` "G1 kararı" tablosundaki satırlar KAPANDI yapılır), sonra Faz 2 planı.

## 2a. Yön kararı (2026-12-06, K12)
Hedef ürün QR/bağlı cihaz (TimelinesAI benzeri). Resmî Cloud API ikincil. Önce T-23 doğrulamaları ve QR ADR'si; kod yok. Meta kısıtı çözülmeden aynı Meta hesabına bağlı hiçbir WhatsApp bağlantısı denenmez.

Kapsam (K13): sohbetler Zoho'ya aktarılmaz; platformda izlenir/yazılır, her sohbet bir Zoho `record_id`'ye bağlı, Zoho'da widget, owner değişince sohbet owner'ı da değişebilir. Mevcut Faz 1 hattı (Zoho'ya özet alan yazma) bu hedefe göre yeniden değerlendirilecek (T-16, T-24).

## 2b. Meta kısıtlaması (2026-12-06) — önce bunu oku
- Uygulama kısıtlandı (T-21). **Meta'ya istek atma, tünel açma, yeni uygulama/hesap deneme** (şartlar 7.e.i.3). İtiraz formunu ürün sahibi iletecekti; gönderim teyidi ve yanıt bekleniyor. **Meta API sona bırakıldı (2026-12-06); QR yönüyle devam.**
- Gerçek Meta kanıtı gerektiren işler (T-03 kalanı, T-20, §4'teki tünel/token adımları) kısıt kalkana kadar askıda. Zoho tarafı (K1, K2) Meta'dan bağımsız sürer.
- Ham payload metin içerebilir (T-22); Meta'ya "metin hiç saklanmaz" denmedi.

## 3. Yarın ilk 15 dakika
1. `git checkout main && git pull`; `docs/takip.md` ve bu dosyayı oku. `gh pr list` ile açık PR'lara bak (K3 PR'ı, varsa diğerleri).
2. K3 PR'ı açıksa: `security` bulgularını ve CI'ı (`check`, `secrets-scan`) kontrol et, onaylayıp birleştir.
3. K2 için grant kodunu üret (yukarıdaki kapsamla); ajana "kod hazır" de.
4. K1 için ne zaman yedek alıp uygulayacağınıza karar verin; ajandan komut listesini isteyin (`docs/faz1-kapanis.md` §2 prosedürü).

## 4. Yerel ortamı yeniden ayağa kaldırmak (gerçek denemeler için)
**Meta kısıtı kalkana kadar tünel, Callback URL ve token adımları uygulanmaz (T-21).** Yerel smoke (sahte stub) serbest.
Hiçbir ayar silinmedi: `.env` (gizli, git dışında), Zoho refresh token, Meta WABA aboneliği, yerel DB ve kanal/hasta kayıtları duruyor.
- **Docker:** `docker start izgi-dev-pg izgi-dev-redis izgi-dev-s3`. S3 kovası kaybolmuşsa: `curl -X PUT http://127.0.0.1:9000/izgi-media`.
- **Derleme:** `npx tsc -p apps/worker/tsconfig.json && npx tsc -p apps/webhook/tsconfig.json`.
- **Süreçler:** `node --env-file=.env apps/webhook/dist/main.js` ve `node --env-file=.env apps/worker/dist/main.js` (webhook `127.0.0.1:3001`).
- **Tünel:** `cloudflared tunnel --url http://127.0.0.1:3001`. Adres **her açılışta değişir**; Meta panelinde Callback URL'yi `<adres>/webhooks/meta` olarak güncelle (verify token `.env`'deki `META_VERIFY_TOKEN`). Tüneli iş bitince kapat.
- **Meta token:** 24 saatlik geçici token sona erer; API Setup'tan yenisini al, `.env` içindeki `META_ACCESS_TOKEN` satırına kendin yaz.
- **Zoho:** token'ı worker kendisi yeniler (refresh token kalıcı). Bir mesajın Zoho'ya yazılması için işin 30 dk vadesi dolmalı; denemede vade yalnızca yerel DB'de öne çekilir (`zoho_sync_jobs.created_at`).
- **Test Lead:** Zoho `Leads` kaydı `992920000001944005` (sahte). Sohbet ↔ hasta bağı yerel DB'de (`chat_patient_links`).
- **Smoke:** `scripts/smoke/README.md` (S3 portu 19000; Windows 58863–59262 aralığını ayırabilir).

## 5. Bilinen açıklar ve küçük işler (acil değil)
- T-19 kalanları: `oauth_*` için üst sınır/alarm (şimdilik sınırsız bekler, yalnızca `error` logu), özel `ZohoAuthError` sınıfı, token isteğine lease `signal`, tam Public Suffix listesi, smoke'a OAuth hata senaryosu.
- T-07 yerelde KAPANDI (`claim.concurrency.test.ts`, PR #15); kalan: CI'da Postgres servisi yok, test CI'da atlanıyor. T-08 medya tepe belleği (~2×maxBytes), T-09 `sql.ts`/SQL test senkronu, T-11 gerçek MinIO/SSE, T-13 CRLF/LF.
- Doğrulanacaklar (resmî kaynakta yok): Zoho OAuth hata gövdesi/HTTP kodu, yenilemede yeni `refresh_token`, Türkiye hesaplar/API adresi (`ZOHO_ACCOUNTS_ALLOWED_HOSTS`, `ZOHO_API_ALLOWED_HOSTS` ile eklenir).
- Güvenlik hatırlatması: Client Secret bir an `.env.example` içinde durdu ve sohbette göründü (commit'e girmedi, taramalar temiz). İsterseniz Zoho API Console'dan yenileyin; yenilerseniz refresh token yeniden üretilmeli olabilir.

## 6. Kararlar (hatırlatma)
- OAuth hata politikası: **A** (iş tüketmez), 2026-12-05.
- Kapsam: **önce yalnızca Leads**, Contacts sonra; standart alan yeniden kullanımı (`Skype_ID`, `Industry`) deneme ortamı için kabul, üretimde özel alan değerlendirilir (T-18).
- G1: **koşullu geçiş (A)**, 2026-12-05.
- Merge/onay: kritik alanlarda (Zoho, şema, WhatsApp, `AGENTS.md`) insan incelemesi şart; ajan PR'ı kendi onaylamaz ve sizin açık "birleştir" talimatınız olmadan birleştirmez.
