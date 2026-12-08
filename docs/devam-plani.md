# Devam planı (nerede kaldık)

Son güncelleme: 2026-12-09 (gün sonu). Bu dosya, ertesi gün işe hızlı dönmek içindir. Kural kaynağı `AGENTS.md`, iş listesi `docs/takip.md`; burada tekrar edilmez, yalnızca "şimdi ne yapacağız" yazılır.

## 1. Durum özeti
- **Faz 1 kodu `main`'de** (PR #4). Gerçek Meta test numarası → webhook → DB → worker → Zoho Leads zinciri, resim indirme, OAuth yenileme ve yerel smoke (31/31) kanıtlandı.
- **G1 kapısı KOŞULLU geçildi** (PR #7). K2 ve K3 kapandı; **K1 ertelendi (K29):** Faz 2 geliştirmesi yerel DB ve sahte veriyle başlayabilir; canlı/pilot DB, gerçek veri ve dağıtımdan önce K1 zorunlu.
- T-09 (PR #20) ve T-31 (PR #21) birleşti.
- Kapsam kararı: deneme Zoho sürümü, **şimdilik yalnızca Leads**; Contacts sonra (T-12, T-18).
- OAuth hata politikası: `oauth_*` hatası iş deneme hakkını tüketmez, iş `dead` olmaz (T-17, karar A).

## 2. G1 koşulları: durum ve sıradaki işler
| Koşul | Durum | Sıradaki iş | Kim |
|---|---|---|---|
| **K3** güvenlik sertleştirmeleri (T-19) | **KAPANDI** (PR #8 birleşti, 2026-12-05). `security` 3. tur: O1 düzeltildi, D1 kapandı; D2–D6 düşük, takip.md T-19'da | Yok (kalanlar küçük) | — |
| **T-20** Meta token + `subscribed_apps` doğrulaması (inceleme 2026-12-05) | **BLOK (T-21).** Meta uygulamayı kısıtladı (2026-12-06); itiraz iletimi ürün sahibi teyidine bağlı. Salt okunur inceleme bu durumları bilinmiyor bırakmıştı | Kısıt kalkana kadar Meta'ya istek yok. Yerel smoke 31/31 ve gerçek sunucuda GET 403/POST 401 doğrulandı (2026-12-06). Kısıt kalkınca token/izin/`subscribed_apps` GET kontrolü | Meta + siz |
| **K2** Zoho alan metadata (T-02) | **KAPANDI (Leads, 2026-12-06).** `ZohoCRM.settings.fields.READ` ile `Skype_ID` (`text`, 50) ve `Industry` (`picklist`, 120; `Giden` var, `Gelen` eksik) teyit edildi (takip.md K2) | Yok | — |
| **K1** migration'ların gerçek ortama uygulanması (T-05) | **Ertelendi (K29), çıkış kapısı.** Yalnızca yerel Docker DB'lerde uygulandı | Canlı/pilot öncesi: yedek → 0002 → 0003 → eski worker'ları durdur → 0004; `izgi_app` ile `SET ROLE` kaydı. Ajan komutları hazırlar, çalıştırmaz | Siz |

QR kodu K29'dan etkilenmez: T-23 + ADR + hukuk teyidi şart.

## 2a. Yön kararı (2026-12-06, K12)
Hedef ürün QR/bağlı cihaz (TimelinesAI benzeri). Resmî Cloud API ikincil. Önce T-23 doğrulamaları ve QR ADR'si; kod yok. Meta kısıtı çözülmeden aynı Meta hesabına bağlı hiçbir WhatsApp bağlantısı denenmez.

Kapsam (K13): sohbetler Zoho'ya aktarılmaz; platformda izlenir/yazılır, her sohbet bir Zoho `record_id`'ye bağlı, Zoho'da widget, owner değişince sohbet owner'ı da değişebilir. Mevcut Faz 1 hattı (Zoho'ya özet alan yazma) bu hedefe göre yeniden değerlendirilecek (T-16, T-24).

## 2b. Meta kısıtlaması (2026-12-06) — önce bunu oku
- Uygulama kısıtlandı (T-21). **Meta'ya istek atma, tünel açma, yeni uygulama/hesap deneme** (şartlar 7.e.i.3). İtiraz formunu ürün sahibi iletecekti; gönderim teyidi ve yanıt bekleniyor. **Meta API sona bırakıldı (2026-12-06); QR yönüyle devam.**
- Gerçek Meta kanıtı gerektiren işler (T-03 kalanı, T-20, §4'teki tünel/token adımları) kısıt kalkana kadar askıda. Zoho tarafı (K1) Meta'dan bağımsız sürer; K2 kapandı.
- Ham payload metin içerebilir (T-22); Meta'ya "metin hiç saklanmaz" denmedi.

## 3. Sıradaki oturum (2026-12-09 sonrası)
Durum: MVP planı `docs/mvp-plan.md` (K37). **Faz A kapandı** (PR #38 birleşti; canlı deneme geçti). **Faz C** (yeni İZGİ paneli, gerçek veride) taslak **PR #39**'da; yerel sandbox şu an bu paneli sunuyor (derleme dosyaları elle kopyalandı).

Başlangıç: `git checkout main && git pull`, `gh pr list`. Ana klasördeki izlenmeyen `apps/web/` ve `docs/adr/ADR-012-web-uygulamasi.md` PR #39'da var; birleşince silinir, yoksa `pull` engellenir.

| Sıra | İş | Bitti sayılma ölçütü |
|---|---|---|
| 1 | **PR #39 canlı deneme:** sohbet + medya, Zoho paneli (Lead, sahip, "Zoho'da aç"), "Müdahale et" ile test numarasına gönderim, canlı liste güncellemesi, dar ekran başlığı | Ürün sahibi "çalıştı" dedi |
| 2 | **PR #39 incelemesi** (Codex + opencode), bulgular PR'a yazılır | Bulgular kapandı, insan "birleştir" dedi |
| 3 | **Codex PR #38 notu:** `linkedChats(after)` için 51+ kayıtla sayfa sınırı PostgreSQL testi | Gerçek PG'de geçer |
| 4 | **Faz B kalanı:** bağlantı boşluğu işareti, daha hızlı Zoho sahip eşitlemesi | `docs/mvp-plan.md` Faz B ölçütleri |

Yön (2026-12-07, ürün sahibi): Meta API şimdilik beklemede, hedef QR ile bağlanmak; gerekli depo/kütüphaneler sonra indirilecek. Açık kaynak kütüphaneler kullanılır, gerekirse kendi protokol katmanımız yazılır; hedef SaaS'ı satmak/kiralamak. Öneri (onay bekliyor): QR bağlantısı sona bırakılmadan boş test hattında erken denenir.

QR koduna başlamadan önce açık olanlar (K12):
- ADR-010 onayı (öneri: WAHA, kendi sunucumuzda) ve `security` incelemesi.
- Hukuk teyidi: hatta yansıyan kişisel yazışmalar ve grup üyeleri (K14/K18), çalışan aydınlatması/yazılı onayı.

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
- T-08 medya tepe belleği (~2×maxBytes). (T-07, T-09, T-11 yerelde, T-13 kapandı: takip.md.)
- Doğrulanacaklar (resmî kaynakta yok): Zoho OAuth hata gövdesi/HTTP kodu, yenilemede yeni `refresh_token`, Türkiye hesaplar/API adresi (`ZOHO_ACCOUNTS_ALLOWED_HOSTS`, `ZOHO_API_ALLOWED_HOSTS` ile eklenir).
- Güvenlik hatırlatması: Client Secret bir an `.env.example` içinde durdu ve sohbette göründü (commit'e girmedi, taramalar temiz). İsterseniz Zoho API Console'dan yenileyin; yenilerseniz refresh token yeniden üretilmeli olabilir.

## 6. Kararlar (hatırlatma)
- OAuth hata politikası: **A** (iş tüketmez), 2026-12-05.
- Kapsam: **önce yalnızca Leads**, Contacts sonra; standart alan yeniden kullanımı (`Skype_ID`, `Industry`) deneme ortamı için kabul, üretimde özel alan değerlendirilir (T-18).
- G1: **koşullu geçiş (A)**, 2026-12-05.
- Merge/onay: kritik alanlarda (Zoho, şema, WhatsApp, `AGENTS.md`) insan incelemesi şart; ajan PR'ı kendi onaylamaz ve sizin açık "birleştir" talimatınız olmadan birleştirmez.
