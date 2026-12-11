# İnceleme istemi: Codex (son, entegre sürüm: `release/mvp-son` (PR #62) + dilim 9 (PR #63))

Aşağıdaki bloğu Codex'e yapıştır. Doldurulacak alan yok.

---

Rol: test ve inceleme (K36). **Ürün kodunu değiştirme**; testleri koş, bulguları listele. Kural kaynağı `AGENTS.md`; `.env*` okuma; gerçek veri yok.

Kapsam: `git fetch`, sonra `git diff origin/main...origin/feat/tasarim-9-tasarim-dili`. Dal, şu PR'ların birleşimidir (hepsi #62 içinde, üstüne #63): #51 (tasarım aşama 1–2), #52 (sözleşme), #53 (Takip+Kullanıcılar), #54 (Ayarlar), #56 (rapor uçları), #57 (Hatlar + gönderim sınırı ucu), #58 (Raporlar), #59 (danışman erişimi), #60 (cila + entegrasyon çakışma çözümleri), #61 (kabuk kaydırma/menü), #63 (tasarım dili v2, dilim 9). Bağlam: `docs/design/tasarim-sozlesmesi.md`, ADR-017, ADR-019, ADR-020, ADR-021, `docs/karar-kaydi.md` K36–K43, `docs/devir/tasarim-dilim*-notlar.md`.

Koş ve sonucu yaz (çıktıyı kısalt, hata varsa tam ver):
`npx --yes pnpm@12.25.1 typecheck`, `... exec eslint apps packages`, `... exec prettier --check apps docs`, `... test`, `... --filter @izgi/web build`.
**DB testleri** (sandbox, gerçek PostgreSQL 16): boş, atılabilir bir veritabanı adı `izgi_sandbox_test` aç; `CREATE ROLE izgi_app LOGIN PASSWORD '<atılabilir>'`; `packages/database/migrations/0001…0007` sırayla uygula (superuser ile); sonra `IZGI_SANDBOX_TEST_DATABASE_URL=postgres://izgi_app:<parola>@127.0.0.1:<port>/izgi_sandbox_test npx --yes vitest run apps/sandbox --no-file-parallelism`. Test DB'si **temiz** olmalı (önceki koşu veri bırakırsa `store.integration` düşer; DB'yi yeniden oluştur). Gerçek `izgi_sandbox` veritabanına bağlanma. Perf testi: `IZGI_SANDBOX_PERF=1 ... reports.perf.integration.test.ts` yalnız atılabilir DB'de.

Önce bak (öncelik sırası):
1. **Yetki (ADR-021, KRİTİK):** danışman başka hattın/sahibin sohbetine, medyasına, avatarına, telefonuna, geçmişine, notuna, etiketine erişemez (404, boş gövde); `POST /api/reply`/`reply-file` erişimsizde WAHA/gönderici çağrılmadan `no_target`; devirde eski sahip anında 404, yeni sahip eski ekip notlarını görür ama `admin` notunu görmez ve başkasının hattında yazabilir; hattı olmayan sohbet yalnız yönetici; `/api/state` danışman yanıtında `zohoNote`, `backfillNote`, `firstTransfer`, ham `syncError`, `session`, token, e-posta, başka danışmanın kişisel hazır yanıtı yok; `ADMIN` kümesi: users, ops, kill-switch, owner-sync, lines yönetimi, sending, `sending/limits`, `reports/*`, Zoho, `POST/PATCH /api/tags`, ortak hazır yanıt danışmana 403. SSE yük taşımıyor; askıya alınan kullanıcının bağlantısı kapanıyor. `chat-access.ts` tek kaynak mı, atlayan yol var mı?
2. **Gönderim kapıları:** K32 kapıları (kapalı başlar, kapatma anahtarı, yalnız karşıdan yazılmış birebir sohbet, saatte 30/günde 100, hat başına ortak kova) danışman yoluyla atlatılabiliyor mu?
3. **Rapor uçları (ADR-020) ve gönderim sınırı ucu (ADR-019):** yönetici dışı 403/401, mesaj metni/numara/chat_id okunmuyor, İstanbul gün sınırı, kova sınırları tam 15 ve 60 dk, `activity.ts` ilk yanıt ortalaması refaktörü regresyon yaptı mı, SQL'de örgüt filtresi.
4. **Regresyon ve entegrasyon çakışmaları:** `styles/index.css` `@import` sırası/kaskad, silinen sınıfın JSX'te kullanılması, ölü CSS, #60 çakışma çözümlerinde (LinesPage, BarRow `pct` ve `sent/limit` imzaları, route/nav/App, `app.ts` içe aktarmaları) bir tarafın davranışının kaybolması.
5. **CSP:** satır içi `style=`, `data:` URL, dış font/CDN, `eval`; `dist/` çıktısında da ara.
6. **Davranış/erişilebilirlik:** `services/api.ts` ve `domain/` beklenmeyen değişim; klavye akışı (Tab sırası, J/K, `G`+harf kısayolları, Esc, odak yakalama/geri verme), `aria-*` doğruluğu, `use-poll` gizli sekme davranışı, "İçeriğe geç" düğmesi.
7. **Test boşluğu:** yeni `domain` ve uç mantığı için test var mı; sınır durumları.
8. **Kural 1 ve 2:** gerçek ad/numara/mesaj; `messages`/`audit_logs` UPDATE/DELETE yolu yok; not silinmez (0007).
9. **Boyut:** ana paket ≈105 kB gzip (hedef 85 kB, bilinen açık nokta); build boyutunu notlarla karşılaştır.

Çıktı: her bulgu için `BLOCK | ORTA | DÜŞÜK`, `dosya:satır`, somut senaryo, öneri. Bulgu yoksa neyi nasıl denetlediğini yaz. Sonucu **PR #62'ye yorum** olarak bırak.
