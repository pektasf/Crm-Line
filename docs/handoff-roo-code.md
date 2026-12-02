# Orkestra Şefi Devir Dosyası (Antigravity → Roo-Code)

Tarih: 2026-12-03  
Aktif Branch: `feat/db-0001-core-taslak`  
Remote: `https://github.com/pektasf/Crm-Line.git`

## 1. Rol ve Çalışma Düzeni
Bu projede tek kural kaynağı `AGENTS.md` dosyasıdır. Roo-Code olarak görevin:
- **Orkestra Şefi & Denetleyici:** Planı çıkar, etkilenen dosyaları listele, Claude Code ve Codex için **kısa, kesin, net emirler** üret, çıktıları denetle.
- **Claude Code:** Yalnızca onaylanan plana göre kod/SQL/test yazar ve commit atar.
- **Codex:** Yalnızca salt-okunur inceleme yapar (kod yazmaz, bulguları dosya/satır ile listeler).
- **Kural:** Aynı anda tek ajan, tek branch; araç değiştirmeden önce commit at; `main`'e doğrudan push yok (PR ile).

## 2. Şu Ana Kadar Tamamlananlar (Faz 0)
- **Çekirdek Veritabanı Şeması (`packages/database/migrations/0001_core.sql`):**
  - 25 tablo, Bölüm 9.1 indeksleri, `izgi_app` rol ayrımı, append-only (`messages`, `message_revisions`, `audit_logs`), kiracı izolasyonu (`organization_id` bileşik FK'lar).
  - Yerel Docker `postgres:16` (`izgi_test`) üzerinde `0001_core.sql` ve `packages/database/tests/0001_core.constraints.sql` çalıştırıldı; **`TÜM TESTLER GEÇTİ`**.
- **Mimari & Kararlar:**
  - `docs/adr/ADR-002-append-only-ve-db-rolleri.md` yazıldı.
  - `docs/karar-kaydi.md` içinde **K4** (`Leads`/`Contacts` esnek), **K7** (crypto-shredding), **K8** (şirket telefonu/hattı için QR tam denetim, `qr_allowlist` opsiyonel), **K9** (Türkiye yerel sunucu + Zoho EU/TR) ve `delivery_status` (`message_delivery_events`'ten türetilir) kararları **`VERİLDİ`** olarak kapatıldı.
- **Resmî Doğrulamalar:** `docs/dogrulama/faz0-teknik-dogrulamalar.md` (Meta 5 dk medya URL / `X-Hub-Signature-256`, Zoho `ZohoEmbededAppSDK.min.js`, BullMQ Redis >= 6.2 / Pro rate limit, WAHA Plus vs Evolution API lisans).
- **API Sözleşmesi:** `docs/api/openapi.yaml` (OpenAPI 3.1 taslağı) oluşturuldu ve yapısal YAML/$ref kontrolünden geçti.

## 3. Ürün Sahibi Notları
- Arayüz (Next.js panel + Zoho widget) Faz 2'de **İngilizce + Türkçe (`en`/`tr` i18n)** destekli kurulacak.
- Danışman hatları şirket telefonu/hattıdır; Faz 4'te `qr_session` ile tüm trafik denetim için yakalanacaktır.

## 4. Hemen Sırada Bekleyenler (G0 Kapısı Öncesi)
1. `docs/api/openapi.yaml` dosyasını Codex'e salt-okunur incelet.
2. OpenAPI'de işaretli 3 `[DOĞRULANACAK]` maddeyi (`hub.*` webhook verify parametreleri, 24s pencere kuralı, `zoho_proof` biçimi) `docs/dogrulama/` altına ekle.
3. `feat/db-0001-core-taslak` branch'ini `origin`'e pushla ve PR ile `main`'e al.
4. G0 kapısı geçildikten sonra Faz 1 (`apps/` uygulama kodu) başlat.
