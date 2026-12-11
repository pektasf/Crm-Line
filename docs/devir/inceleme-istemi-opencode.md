# İnceleme istemi: opencode (tasarım dilimleri)

`{DAL}` ve `{TABAN}` doldur (yığın sırası için `inceleme-istemi-codex.md` başına bak).

---

Rol: ikinci göz; test ve inceleme (K36). **Ürün kodunu değiştirme.** Kural kaynağı `AGENTS.md`; `.env*` okuma. Codex komutları koşar; sen **okuyarak ve yeniden hesaplayarak** incele.

Kapsam: `git diff origin/{TABAN}...{DAL}`. Bağlam: `docs/devir/tasarim-plani.md`, `docs/devir/tasarim-brief.md`, ADR-017, ilgili `tasarim-dilim*-notlar.md`, varsa `docs/design/tasarim-sozlesmesi.md`.

Önce bak:
0. **Referansa yakınlık:** ürün sahibi navigasyon ve sayfa içi düzenin referansa (`Zoho-referans/vesta_os_*.tsx` ve ekran görüntüleri) benzemesini istiyor; yerleşim sapmalarını bulgu olarak yaz (kod kopyası aranmaz).
1. **Planla/sözleşmeyle sapma:** belirteç değerleri, rail/vurgu renkleri, hareket süreleri, kapsam dışı ekranların (Kanban, analitik) kodlanmış olması, veride olmayan öğelerin (AI özet, pipeline, çeviri) çizilmesi.
2. **Kontrast tablosu doğruluğu:** notlardaki en az 5 oranı WCAG formülüyle kendin yeniden hesapla; sınırdaki çiftleri (`--muted` / `--bg` 4.51) işaretle. Tabloda olmayan yeni renk çiftlerini bul.
3. **Renk tek başına anlam:** bekleme, hat durumu, iç not / WhatsApp yanıtı ayrımı ikon + metin içeriyor mu.
4. **Hareket:** yalnız transform/opacity mı; `prefers-reduced-motion` tüm geçiş, animasyon ve iskelet nabzını kapatıyor mu.
5. **Erişilebilirlik:** odak halkası her zeminde görünür mü, daralmış menüde erişilebilir ad, 760px altında gizlenen metnin ekran okuyucuya kalması, 44px/24px hedef boyutu.
6. **İşlevsel eşdeğerlik:** davranış değişikliği, kaybolan etiket/ipucu, mobilde ulaşılamayan eylem.
7. **Kural 1:** sahte veri dışında içerik.

Çıktı: her bulgu için `BLOCK | ORTA | DÜŞÜK`, `dosya:satır`, somut senaryo, öneri. Bulgu yoksa neyi denetlediğini yaz. Sonucu PR'a yorum olarak bırak.
