# Faz A inceleme görevi (Codex ve opencode/DeepSeek, ayrı ayrı)

```text
pektasf/Crm-Line için bağımsız test ve inceleme yapıyorsun. Ürün kodunu değiştirme, commit atma, PR birleştirme.
Önce AGENTS.md, docs/karar-kaydi.md (K30-K36), docs/adr/ADR-011 ve ADR-013, docs/mvp-plan.md oku.
Branch: main. .env ve .env.local dosyalarını açma; gerçek numara, ad veya mesaj yazma.

TEST
- pnpm typecheck, pnpm lint, pnpm test.
- Sandbox veritabanı testleri: boş, atılabilir yerel PostgreSQL 16, veritabanı adı izgi_sandbox_test,
  önce "CREATE ROLE izgi_app NOLOGIN", sonra migration 0001-0005; IZGI_SANDBOX_TEST_DATABASE_URL ver.

İNCELEME (apps/sandbox)
1. Yetki: danışman başka hattın sohbetini, medyasını, geçmişini okuyabiliyor veya ona yazabiliyor mu?
2. Giriş: oturum, çerez, CSRF/Origin, ilk yönetici kurulumu, deneme sınırı, parola özeti.
3. Hatlar: mesajın yanlış hatta yazılması veya yanlış hattan gönderilmesi.
4. Kaçan mesaj tamamlama: kayıp, tekrar, eski geçmişin içeri alınması.
5. Zoho: mükerrer Lead, yanlış Lead bağlama, sahip geçmişinin bozulması.
6. Sızıntı: log veya hata yanıtında metin, numara, anahtar.

ÇIKTI (Türkçe): ilk satır BLOCK / CHANGES REQUESTED / APPROVE WITH NOTES; her bulgu: önem,
dosya:satır, sorun, nasıl yeniden üretilir, en küçük düzeltme. Çalıştıramadığın testi açıkça söyle.
```
