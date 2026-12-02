# ADR-001: Teknoloji seçimi
Durum: Kabul (Faz 0)

Karar: TypeScript monorepo; Next.js panel; Vite+React widget; NestJS API; ayrı küçük webhook servisi; PostgreSQL (TR/AB bölgesi) + elle SQL migration; Redis/BullMQ (PostgreSQL outbox kaynak); S3 uyumlu depolama; Keycloak veya eşdeğeri; Docker.

Reddedilenler: Supabase, Clerk, Prisma, Kubernetes (MVP).

Gerekçe: rapor v2.1 Bölüm 21.

Doğrulanacak: BullMQ sürüm/gruplama, WAHA/Evolution lisansı, Zoho Widget SDK, hosting bölgesi.
