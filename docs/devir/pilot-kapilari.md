# Pilot kapıları ve sıralama (2026-12-11)

Kaynak: `docs/yol-haritasi.md`, `docs/takip.md`. Ayrıntı ve güncel durum orada; bu belge özettir, kural kopyalamaz (`AGENTS.md`).

**Pilot kapısı:** ≥%99,5 aktarım, kayıp 0, yetkisiz erişim 0. Faz 2, 3 ve 4 kapıları da geçilmiş olmalı.

| Engel | Durum | Kim kapatır |
|---|---|---|
| K1: migration 0001–0004'ün gerçek/pilot DB'ye uygulanması (yedek, 0002, 0003, worker'ları durdurma, 0004, `izgi_app` rol kaydı) | Ertelendi (K29); canlı DB, gerçek veri ve dağıtımdan önce zorunlu | İnsan (T-05) |
| Migration 0006 / 0007 | 0006 yerel sandbox DB'ye uygulandı; 0007 (notlar silinmez) için ayrıca onay gerekir | Ürün sahibi |
| K3 / T-19: kalan düşük güvenlik maddeleri, production'da statik Zoho token'ın kapatılması | Büyük kısmı kapandı | Ajan + `security` incelemesi |
| T-23: QR kanal doğrulamaları + ADR + hukuk teyidi | QR kodu bunlarsız yazılmaz; `apps/sandbox` yalnız deneme hesaplarıyla istisna (K30) | Ürün sahibi + hukuk |
| T-21: Meta uygulaması `App Restricted` | Gerekçe Meta'dan belirsiz | Ürün sahibi (itiraz) |
| T-22 / T-16: ham webhook payload'ında mesaj metni, saklama süresi | Karar ve ADR açık | Ürün sahibi |
| Faz 4: pentest, yedek testi, KVKK listesi | Başlanmadı | İnsan + `security` |
| Kritik alanlar (yetki, audit, Zoho, WhatsApp, şema) | Birleştirmeden önce insan gözden geçirmesi şart | Ürün sahibi |

## Sıralama (ürün sahibi onayı: 2026-12-11)
1. **Kod, yerel:** Opus tasarımı yapar → Sonnet dilim 4–8'i uygular. Her dilim ayrı PR; Codex + opencode incelemesi PR'a yazılmadan birleşmez (K36).
2. **Paralel kararlar (ürün sahibi):** T-23 hukuk teyidi, T-22/T-16 mesaj saklama kararı, T-21 Meta itirazı.
3. **Sonra:** K1 migration'ları (insan uygular), 0007 onayı, `security` incelemesi, T-19 kalanları.
4. **Son:** pentest, yedek testi, KVKK listesi. Pilot ancak bundan sonra başlar.

Not: `docs/takip.md` aşama tablosu (Faz 2–4 "Başlanmadı") panel kodunun gerisinde olabilir; güncellemesi ayrı bir iştir.
