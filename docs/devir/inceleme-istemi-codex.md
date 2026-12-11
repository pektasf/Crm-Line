# İnceleme istemi: Codex (tasarım dilimleri)

`{DAL}` ve `{TABAN}` doldur. Dallar yığınlıdır: `-2-liste` için taban `feat/tasarim-1-kabuk`, `-3-composer` için `feat/tasarim-2-liste`, dilim 1 için `origin/main`.

---

Rol: test ve inceleme (K36). **Ürün kodunu değiştirme**; testleri koş, bulguları listele. Kural kaynağı `AGENTS.md`; `.env*` okuma; gerçek veri yok.

Kapsam: `git diff origin/{TABAN}...{DAL}`. Bağlam: `docs/devir/tasarim-plani.md`, `docs/devir/tasarim-brief.md`, ADR-017, ilgili `docs/devir/tasarim-dilim*-notlar.md`.

Koş ve sonucu yaz (çıktıyı kısalt, hata varsa tam ver):
`npx --yes pnpm@12.25.1 typecheck`, `... exec eslint apps packages`, `... exec prettier --check apps docs`, `... test`, `... --filter @izgi/web build`. Build boyutunu notlardaki tabloyla karşılaştır.

Önce bak (öncelik sırası):
1. **Regresyon:** `styles/index.css` `@import` sırası ve kaskad; silinen/yeniden adlanan sınıfın JSX'te hâlâ kullanılması; ölü CSS.
2. **CSP:** satır içi `style=`, `data:` URL, dış font/CDN, `eval`; build çıktısında (`dist/`) da ara.
3. **Davranış:** `services/api.ts` ve `domain/` değişti mi (değişmemeli); klavye akışı (Tab sırası, J/K, Esc, odak yakalama/geri verme); `aria-*` doğruluğu (`aria-selected`, `aria-expanded`, `role=alert/status` çift duyuru).
4. **Test boşluğu:** yeni `domain` mantığı için test var mı; sınır durumları (boş, çok uzun metin, 15/60 dk eşikleri tam sınırda).
5. **Kural 1:** kod, test, belge ve ekran görüntülerinde gerçek ad/numara/mesaj.

Çıktı: her bulgu için `BLOCK | ORTA | DÜŞÜK`, `dosya:satır`, somut senaryo, öneri. Bulgu yoksa neyi nasıl denetlediğini yaz. Sonucu PR'a yorum olarak bırak.
