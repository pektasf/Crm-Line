# izgi

Sağlık kurumları için WhatsApp–Zoho hasta iletişim platformu. Ürün ve mimari: `docs/rapor/` (rapor v2.1).

## Durum
Faz 0 — kararlar ve temel. Yol haritası: `docs/yol-haritasi.md`. Kararlar: `docs/karar-kaydi.md`.

## Klasörler
- `docs/` rapor, kararlar, ADR, doğrulama notları, API sözleşmesi
- `packages/database/` SQL migration'ları (şemanın tek kaynağı)
- `apps/`, diğer `packages/` : Faz 1'de açılır (kapı G0 sonrası)

## Yerel ortam
```bash
cp .env.example .env     # sahte değerler; kendi değerlerinizi yalnızca yerelde girin
docker compose up -d     # PostgreSQL, Redis, MinIO (yalnızca 127.0.0.1)
```

## Kurallar
Gerçek hasta verisi yok, sırlar depoda yok, `main` korumalı. Ayrıntı: `AGENTS.md`.

## Geliştirme araçları
- Ana kod ajanı: Claude Code. Kendi terminalinizde çalıştırın (IDE'nin yerleşik terminali dahil); kurulum komutunu resmi dokümandan doğrulayın.
- IDE: tek bir editör kullanın. Kurallar `AGENTS.md`'de; araca özgü dosyalar (`CLAUDE.md`, `.claude/`) yalnızca ona işaret eder.
- Ajanlara gerçek hasta verisi, canlı hesap veya token vermeyin.
