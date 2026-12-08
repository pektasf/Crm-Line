# AGENTS.md — izgi (WhatsApp–Zoho Hasta İletişim Platformu)

Bu dosya tüm ajanların ve geliştiricilerin tek kural kaynağıdır. `CLAUDE.md` ve diğer araç kural dosyaları buraya işaret eder, kural kopyalamaz.

## Mevcut durum
- **Faz: 2** (G0 geçildi; **G1 KOŞULLU geçildi, 2026-12-05, ürün sahibi onayı**). Hedef ve kapı: `docs/yol-haritasi.md`.
- **Faz 2 koduna, G1 koşulları kapanana kadar başlanmaz** (kural 5): K1 migration'ların gerçek ortama insan eliyle uygulanması (T-05), K2 Zoho alan metadata doğrulaması (T-02), K3 güvenlik sertleştirmeleri (T-19). **K1 ertelendi (karar-kaydi K29, 2026-12-06, ürün sahibi):** Faz 2 geliştirmesi yerel DB ve sahte veriyle başlayabilir; K1 kapanmadan canlı/pilot DB'ye, gerçek veriye ve dağıtıma çıkılmaz (çıkış kapısı). QR kodu bu karardan etkilenmez: T-23 + ADR + hukuk teyidi şart. Ayrıntı: `docs/takip.md` "G1 kararı". Tasarım, ADR ve araştırma paralel sürer.
- **Ürün yönü (K12, 2026-12-06):** birincil kanal QR/bağlı cihaz, Cloud API ikincil. QR kodu, T-23 doğrulamaları + ADR + hukuk teyidi olmadan yazılmaz. **Tek istisna (K30, 2026-12-08):** `apps/sandbox`, yalnızca deneme WhatsApp ve deneme Zoho hesabı, yerel, izleme + Lead eşleme/açma + elle tek tek yanıt (ADR-011, K31, K32); toplu/otomatik gönderim, gerçek veri, dağıtım veya başka kapsam yeni ürün sahibi kararı ister.
- Kaynak belgeler: `docs/rapor/` (rapor v2.1), `docs/karar-kaydi.md`, `docs/yol-haritasi.md`, `docs/adr/`.

## Sert kurallar
1. Gerçek hasta verisi, telefon numarası veya mesaj örneği depoya, test verisine, loglara, ekran görüntülerine girmez. Yalnızca sahte veri.
2. `messages` ve `audit_logs` için UPDATE/DELETE yazılmaz (append-only). Düzeltme/redaksiyon `message_revisions` ile yeni satır olarak yapılır.
3. Şemanın tek kaynağı `packages/database/migrations/` altındaki elle yazılmış SQL dosyalarıdır. Mevcut migration değiştirilmez; yeni dosya eklenir.
4. Yetki Zoho'dan değil, platformun erişim servisinden (`packages/access`) gelir. Widget'tan gelen kimlik beyanı sunucuda doğrulanmadan güvenilmez.
5. Faz kapısı geçilmeden sonraki faz kodu yazılmaz. Hazırlık, tasarım ve araştırma paralel sürebilir.
6. `docs/karar-kaydi.md` içinde `[AÇIK]` olan konuda varsayım yapıp kodlama; soru sor. `[VARSAYIM]` olanlar onaylanana kadar geçici çalışma varsayımıdır.
7. Üretim anahtarı, token ve canlı Zoho/Meta hesapları ajanlara verilmez. Yalnızca sandbox ve test numarası.
8. `.env` ve gizli dosyalar okunmaz, depoya eklenmez. Yalnızca `.env.example` (sahte değerler).
9. Doğrulanmamış dış bilgi (Meta, Zoho, lisans, fiyat) kod kararına dayanak yapılmaz; `docs/dogrulama/` altında resmi kaynakla doğrulanır.

## Mimari ilkeler
- `chat_id` bizim UUID'mizdir; chat ≠ hasta; sahiplik tarihçelidir; erişim hesaplanır.
- Webhook: imza doğrula → ham kaydet → 200 → kuyruk. Redis kaynak değildir; PostgreSQL outbox kaynaktır.
- Bağımlılık yönü: `apps` → `packages`. `apps` birbirini çağırmaz.
- Teknoloji: TypeScript, NestJS, Next.js, Vite (widget), PostgreSQL (elle SQL migration + Drizzle veya Kysely sorgu katmanı), Redis/BullMQ, S3 uyumlu depolama (ADR-001). Prisma kullanılmaz.
- Test: Vitest + Playwright. Lint: ESLint + Prettier. Her PR'da typecheck, lint ve test çalışır.

## Ajan rolleri (`.claude/agents/`)
- `architect`: tasarım ve ADR yazar, kod yazmaz.
- `backend`: API, worker, veritabanı kodu; şema kararını `architect`'e sorar.
- `security`: yalnızca inceler, kod yazmaz (yazan ile denetleyen aynı olmaz).
- `reviewer`: PR ve faz kapısı kontrolü.

## Çalışma düzeni
- `main` korumalıdır; değişiklik pull request ile gelir.
- Mimari kararlar ADR olarak yazılır. Kapsam değişikliğini yalnızca ürün sahibi onaylar.

## Görev disiplini
- Büyük işten önce plan çıkar; etkilenen dosyaları listele.
- Önce test, sonra implementasyon. Yetki, append-only ve tek-güncel-owner gibi kurallar için kısıt/yetki testi yaz.
- Her değişiklik ayrı branch'te; `main`'e doğrudan push yok; PR özeti ve test sonucu eklenir.
- Migration'ı otomatik çalıştırma; insan onayı şart.
- Kritik alanlarda (erişim/yetki, audit, Zoho, WhatsApp, şema) insan gözden geçirmesi şart; ajan çıktısı doğrudan birleştirilmez.
- Ajanlara canlı Zoho/Meta hesabı, canlı veritabanı bağlantısı veya gerçek token verilmez. MCP bağlantısı yalnızca yerel, sahte veriyle çalışan geliştirme ortamına yapılır.

## Çoklu araç düzeni
- Bu dosya Antigravity, Codex ve Claude Code için tek kural kaynağıdır. Araca özgü ikinci kural dosyası eklenmez (GEMINI.md yok).
- Aynı anda tek ajan, tek branch. Araç değiştirmeden önce commit at.
- Codex ve ikinci ajan (opencode/DeepSeek) **test ve inceleme** içindir (K36): testleri koşar, ürün kodunu değiştirmez, bulguları dosya/satır ile listeler. İncelemeleri PR'a yazılmadan birleştirilmez.
- MCP bağlantıları yalnızca yerel, sahte veriyle çalışan geliştirme ortamına yapılır; canlı hesap ve token verilmez.
- Dosya 24.000 baytın altında kalır; ayrıntı docs/ altındadır, ajan yalnızca ilgili dosyayı okur.
