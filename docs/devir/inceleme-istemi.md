# İnceleme istemi (Codex / opencode)

Dal `feat/mvp-tam-donanim` (main'e göre `git diff main...HEAD`). Yazan: Claude. Sen yalnız incele, kod değiştirme.
Bağlam: `AGENTS.md`, `docs/karar-kaydi.md` K36–K38, `docs/mvp-plan.md`, ADR-011, 013–016. `.env*` okuma.

Öncelik: (1) yetki: danışman başka hatta/sohbete/nota erişemez, yönetici uçları 403; (2) Zoho OAuth: oturumsuz callback, state/CSRF, belirteç sızıntısı; (3) iç not: WhatsApp/Zoho'ya gitmez, silinemez, görünürlük kuralı; (4) kapatma anahtarı atlatılamaz; (5) eşzamanlılık (son yönetici, Lead mükerrer); (6) append-only (kural 2), sahte veri (kural 1); (7) test boşlukları.
Çıktı: her bulgu için BLOCK/ORTA/DÜŞÜK, dosya:satır, somut senaryo, öneri. Bulgu yoksa nedenini yaz. Sonucu PR'a yorum olarak bırak.
