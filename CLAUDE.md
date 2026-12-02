# CLAUDE.md

Önce `AGENTS.md` dosyasını oku; kuralların tek kaynağı odur. Burada kural tekrarlanmaz.

Claude Code'a özgü notlar:
- Başlamadan `docs/karar-kaydi.md` ve mevcut fazı (AGENTS.md) kontrol et.
- Mimari kararları `docs/adr/` altında ADR olarak yaz (karar, neden, alternatif, risk).
- Görev akışı: görevi anla → etkilenen dosyaları listele → plan → test → implementasyon → test/lint/typecheck → PR özeti.
- Uygun işi alt ajana devret (`.claude/agents/`). Emin olmadığın dış bilgiyi (Meta/Zoho) tahmin etme; "doğrulanacak" diye işaretle.
- `.env`, gerçek veri ve gizli dosyaları okuma.
