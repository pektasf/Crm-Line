# ADR-003: Webhook servisi (apps/webhook)
Durum: Önerildi (insan gözden geçirmesi bekler)

## Karar
- ADR-001'deki "ayrı küçük webhook servisi" Fastify 5 ile yazılır (NestJS değil).
- Akış: ham gövdeyle `X-Hub-Signature-256` doğrula → `webhook_events`'e ham yük (`source='meta'`, `signature_valid=true`, `status='received'`) → BullMQ'ya yalnızca `webhook_events.id` (jobId = id) → 200.
- Kayıt hatası 500 döner (Meta yeniden dener). Kuyruk hatası 200'ü etkilemez; satır `received` olarak PostgreSQL'de kalır.
- İmzası geçersiz olay kaydedilmez (401). İmza geçerli ama JSON değilse 400.
- Sorgu dizesi loglanmaz (GET doğrulamasında `hub.verify_token` taşır).

## Neden
- Ham gövdeye erişim Fastify içerik ayrıştırıcısıyla basit ve testte `inject` ile bağlantısız doğrulanabilir; servis tek uç noktalıdır, DI çatısına gerek yok.
- Redis kaynak değildir (AGENTS.md): kuyruğa yalnızca kimlik gider, hasta verisi Redis'e yazılmaz.

## Alternatifler
- NestJS (`rawBody: true`): API ile tutarlı, ancak bu ölçekte ağır.
- Çıplak `node:http`: bağımlılıksız ama yönlendirme/limit/log elle yazılır.

## Risk / açık işler
- `received` kalıp kuyruğa girmemiş satırları yeniden kuyruğa alan süpürücü henüz yok (sonraki iş).
- Kuyruğu tüketen worker yok; tekilleştirme (`wa_message_id`) worker'da yapılacak.
- `organization_id` / `channel_id` çözümü worker'a bırakıldı (ADR-002 §6, NULL olabilir).
- `@izgi/database` yalnızca `dist` dışa aktardığından webhook kendi Kysely örneğini kurar; paylaşım için build/export düzeni ayrıca ele alınmalı.
- bullmq 6.7.10'a sabitlendi (6.7.11 pnpm minimumReleaseAge süresini doldurmamıştı). `msgpackr-extract` yerel derlemesi reddedildi (`allowBuilds`), BullMQ JS yedeğine düşer.
