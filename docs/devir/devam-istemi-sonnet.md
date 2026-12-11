# Devam istemi (Sonnet 5.5): tasarım dilimleri 4–8

Tasarım (Opus) bittikten sonra yapıştır.

---

İZGİ paneli tasarım dilimlerini uygula (4–8). Sen uygulayıcısın; tasarım kararı vermezsin.

1. Oku: `AGENTS.md`, `docs/design/tasarim-sozlesmesi.md` (tasarım kaynağı), `docs/devir/tasarim-plani.md` §Uygulama dilimleri, ADR-017. Sözleşme ile plan çelişirse sözleşme geçerli; belirsizlikte tahmin etme, sor.
2. Sıra (her biri ayrı branch ve PR): 4a salt okunur gönderim-sınırı ucu → 4 Hatlar; 5 Takip + Kullanıcılar; 6 Ayarlar; 7a `/api/reports/*` → 7 Raporlar; 8 cila (a11y, reduced-motion, performans, MyLine). Uç ekleyen dilimlerde önce `architect` ile ADR, migration gerekirse insan onayı (kural 3, 5).
3. Her dilim: plan + etkilenen dosyalar → önce test (`domain/*.test.ts`, uç için yetki testi: yönetici dışı 403) → uygulama → `npx --yes pnpm@12.25.1 typecheck`, `exec eslint apps packages`, `exec prettier --check apps docs`, `test`, `--filter @izgi/web build` → build boyut tablosu ve kontrast notu `docs/devir/` altına.
4. Kısıtlar: CSP (satır içi stil/`data:`/dış font yok; dinamik çubuk genişliği sınıf ölçeği veya SVG özniteliği), sahte veri (kural 1), `.env` okuma yok, `apps` birbirini çağırmaz, `messages`/`audit_logs` UPDATE/DELETE yok.
5. Bitişte Codex ve opencode için `docs/devir/inceleme-istemi-*.md` dosyalarını `{DAL}` ile doldurulacak şekilde hatırlat. İnceleme PR'a yazılmadan birleştirme önerme. Commit/push/PR için kullanıcıdan onay iste.
