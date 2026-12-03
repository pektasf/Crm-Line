import { sql, type RawBuilder } from "kysely";

import type {
  ChannelRef,
  FinalStatus,
  InboundMessageRow,
  LockedEvent,
  MediaObjectRow,
} from "./process-event.js";

/*
 * Şema: packages/database/migrations/0001_core.sql. Tablo tip haritası henüz
 * üretilmediği için sorgular ham SQL'dir (apps/webhook/src/store.ts ile aynı).
 * Kurallar: messages yalnızca INSERT (append-only, ADR-002); mesaj içeriği
 * yazılmaz (content NULL kalır, şifreleme kararı bekleniyor).
 */

export function lockEventQuery(id: string): RawBuilder<LockedEvent> {
  return sql<LockedEvent>`SELECT id, status, payload FROM webhook_events WHERE id = ${id} FOR UPDATE`;
}

/** meta_phone_number_id tekil değil; belirsizliği görmek için 2 satır okunur. */
export function findCloudChannelQuery(phoneNumberId: string): RawBuilder<ChannelRef> {
  return sql<ChannelRef>`
    SELECT id, organization_id AS "organizationId" FROM channels
    WHERE type = 'cloud_api' AND meta_phone_number_id = ${phoneNumberId}
    LIMIT 2
  `;
}

export function upsertContactQuery(input: {
  organizationId: string;
  waId: string;
  waName: string | null;
}): RawBuilder<{ id: string }> {
  return sql<{ id: string }>`
    INSERT INTO contacts (organization_id, wa_id, wa_name)
    VALUES (${input.organizationId}, ${input.waId}, ${input.waName})
    ON CONFLICT (organization_id, wa_id) WHERE wa_id IS NOT NULL
    DO UPDATE SET wa_name = COALESCE(EXCLUDED.wa_name, contacts.wa_name)
    RETURNING id
  `;
}

/** Çakışmada etkisiz güncelleme: RETURNING ile mevcut kimlik alınır. */
export function upsertChatQuery(input: {
  organizationId: string;
  channelId: string;
  contactId: string;
}): RawBuilder<{ id: string }> {
  return sql<{ id: string }>`
    INSERT INTO chats (organization_id, channel_id, contact_id)
    VALUES (${input.organizationId}, ${input.channelId}, ${input.contactId})
    ON CONFLICT (channel_id, contact_id) DO UPDATE SET status = chats.status
    RETURNING id
  `;
}

/**
 * Tekrar gelen wa_message_id satır döndürmez (DO NOTHING). media_object_id
 * yalnızca burada yazılabilir (append-only, ADR-005).
 */
export function insertInboundMessageQuery(input: InboundMessageRow): RawBuilder<{ id: string }> {
  const sourceRef = JSON.stringify({
    webhook_event_id: input.webhookEventId,
    ...(input.mediaId !== null ? { media_id: input.mediaId } : {}),
    ...(input.mediaUnavailable ? { media_unavailable: true } : {}),
  });
  return sql<{ id: string }>`
    INSERT INTO messages (organization_id, chat_id, wa_message_id, direction, message_type, media_object_id, source_ref, sent_at)
    VALUES (${input.organizationId}, ${input.chatId}, ${input.waMessageId}, 'in',
            ${input.messageType}, ${input.mediaObjectId}::uuid, ${sourceRef}::jsonb,
            ${input.sentAt.toISOString()}::timestamptz)
    ON CONFLICT (wa_message_id) DO NOTHING
    RETURNING id
  `;
}

/** Medya hazırlığı için kilitsiz okuma; karar kilitli transaction'da verilir. */
export function readEventQuery(id: string): RawBuilder<{ status: string; payload: unknown }> {
  return sql<{
    status: string;
    payload: unknown;
  }>`SELECT status, payload FROM webhook_events WHERE id = ${id}`;
}

export function messageExistsQuery(waMessageId: string): RawBuilder<{ found: number }> {
  return sql<{
    found: number;
  }>`SELECT 1 AS found FROM messages WHERE wa_message_id = ${waMessageId}`;
}

export function findExistingWaMessageIdsQuery(
  waMessageIds: string[],
): RawBuilder<{ waMessageId: string }> {
  return sql<{ waMessageId: string }>`
    SELECT wa_message_id AS "waMessageId" FROM messages
    WHERE wa_message_id = ANY(${waMessageIds}::text[])
  `;
}

/**
 * Yarış güvenli: UNIQUE (organization_id, storage_key) kısıtına dayanır
 * (migration 0002). Çakışmada no-op DO UPDATE, mevcut satırın id'sini
 * RETURNING ile döndürür; mevcut satırın diğer alanları değişmez.
 */
export function findOrInsertMediaObjectQuery(input: MediaObjectRow): RawBuilder<{ id: string }> {
  return sql<{ id: string }>`
    INSERT INTO media_objects (organization_id, storage_key, mime_type, size_bytes, sha256, encrypted)
    VALUES (${input.organizationId}::uuid, ${input.storageKey}::text, ${input.mimeType}::text,
            ${input.sizeBytes}::bigint, ${input.sha256}::text, ${input.encrypted}::boolean)
    ON CONFLICT (organization_id, storage_key)
    DO UPDATE SET storage_key = EXCLUDED.storage_key
    RETURNING id
  `;
}

// ---------------------------------------------------------------------
// Zoho alan eşitleme işleri (K5 revizyonu, ADR-005): write_fields.
// Zoho'ya yalnızca son iletişim zamanı ve yönü gider; mesaj içeriği okunmaz.
// ---------------------------------------------------------------------

/**
 * Sohbetin satırı bu transaction'da kilitli olduğundan eşzamanlı çift iş açılmaz.
 * Bekleyen (pending) iş varsa yeni iş açılmaz: o iş çalışırken en yeni mesajı okur.
 * İş çalışıyorsa (running) yeni iş açılır; böylece okuma sonrası gelen mesaj kaçmaz.
 */
export function ensureFieldSyncJobQuery(input: {
  organizationId: string;
  chatId: string;
}): RawBuilder<{ id: string }> {
  return sql<{ id: string }>`
    INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status, next_attempt_at)
    SELECT ${input.organizationId}::uuid, ${input.chatId}::uuid, 'write_fields', 'pending',
           now() + make_interval(mins => 30)
    WHERE NOT EXISTS (
      SELECT 1 FROM zoho_sync_jobs
      WHERE chat_id = ${input.chatId} AND job_type = 'write_fields' AND status = 'pending'
    )
    RETURNING id
  `;
}

export interface ClaimedFieldSyncJobRow {
  id: string;
  organizationId: string;
  chatId: string;
  attempts: number;
  createdAt: Date;
  /** Lease çitleme sürümü: durum yazan sorgular bu değeri ister (migration 0003). */
  leaseVersion: number;
}

/**
 * Aynı sohbetin işleri tek tek ve oluşturulma sırasıyla alınır: canlı lease'li
 * (running) iş varsa ya da daha eski bitmemiş iş varsa sonraki iş alınmaz.
 * Her claim lease_version'ı artırır (çitleme): eski claim'in sürümüyle yazılan
 * durum güncellemeleri artık eşleşmez.
 */
export function claimDueFieldSyncJobsQuery(input: {
  limit: number;
  leaseSeconds: number;
}): RawBuilder<ClaimedFieldSyncJobRow> {
  return sql<ClaimedFieldSyncJobRow>`
    UPDATE zoho_sync_jobs SET status = 'running', lease_version = lease_version + 1,
                              updated_at = now()
    WHERE id IN (
      SELECT j.id FROM zoho_sync_jobs j
      WHERE j.job_type = 'write_fields' AND (
        (j.status = 'pending' AND COALESCE(j.next_attempt_at, j.created_at + make_interval(mins => 30)) <= now())
        OR (j.status = 'running' AND j.updated_at < now() - make_interval(secs => ${input.leaseSeconds}))
      )
      AND NOT EXISTS (
        SELECT 1 FROM zoho_sync_jobs o
        WHERE o.chat_id = j.chat_id AND o.job_type = 'write_fields' AND o.id <> j.id
          AND (
            (o.status = 'running' AND o.updated_at >= now() - make_interval(secs => ${input.leaseSeconds}))
            OR (o.status IN ('pending', 'running') AND (o.created_at, o.id) < (j.created_at, j.id))
          )
      )
      ORDER BY COALESCE(j.next_attempt_at, j.created_at)
      LIMIT ${input.limit}
      FOR UPDATE OF j SKIP LOCKED
    )
    RETURNING id, organization_id AS "organizationId", chat_id AS "chatId", attempts,
              created_at AS "createdAt", lease_version AS "leaseVersion"
  `;
}

/**
 * Lease yenileme: yalnızca aynı sürümü tutan running iş için. Satır dönmezse
 * lease kaybedilmiştir (başka worker aldı veya iş bitti).
 */
export function renewFieldSyncLeaseQuery(input: {
  id: string;
  leaseVersion: number;
}): RawBuilder<{ id: string }> {
  return sql<{ id: string }>`
    UPDATE zoho_sync_jobs SET updated_at = now()
    WHERE id = ${input.id} AND status = 'running' AND lease_version = ${input.leaseVersion}
    RETURNING id
  `;
}

/** chat_patient_links_one_current: sohbetin en fazla bir güncel bağlantısı vardır. */
export function findFieldSyncTargetQuery(input: {
  organizationId: string;
  chatId: string;
}): RawBuilder<{ zohoModule: string; zohoId: string }> {
  return sql<{ zohoModule: string; zohoId: string }>`
    SELECT p.zoho_module AS "zohoModule", p.zoho_id AS "zohoId"
    FROM chat_patient_links l
    JOIN patients p ON p.organization_id = l.organization_id AND p.id = l.patient_id
    WHERE l.organization_id = ${input.organizationId} AND l.chat_id = ${input.chatId}
      AND l.valid_to IS NULL
    LIMIT 1
  `;
}

/**
 * Zaman kuralı: tüm sohbet geçmişinde en yeni mesaj (sent_at, sonra created_at,
 * sonra id). Yalnızca yön ve zaman okunur; içerik/medya/telefon okunmaz.
 */
export function findLastContactQuery(input: {
  organizationId: string;
  chatId: string;
}): RawBuilder<{ direction: "in" | "out"; sentAt: Date }> {
  return sql<{ direction: "in" | "out"; sentAt: Date }>`
    SELECT direction, sent_at AS "sentAt"
    FROM messages
    WHERE organization_id = ${input.organizationId} AND chat_id = ${input.chatId}
    ORDER BY sent_at DESC, created_at DESC, id DESC
    LIMIT 1
  `;
}

/** Durum yazan üç sorgu da lease sürümünü doğrular; satır dönmezse sonuç yazılmamıştır. */
export function completeFieldSyncJobQuery(input: {
  id: string;
  leaseVersion: number;
  zohoRef: string | null;
}): RawBuilder<{ id: string }> {
  return sql<{ id: string }>`
    UPDATE zoho_sync_jobs
    SET status = 'done', zoho_ref = ${input.zohoRef}, last_error = NULL,
        next_attempt_at = NULL, updated_at = now()
    WHERE id = ${input.id} AND status = 'running' AND lease_version = ${input.leaseVersion}
    RETURNING id
  `;
}

export function rescheduleFieldSyncJobQuery(input: {
  id: string;
  leaseVersion: number;
  attempts: number;
  nextAttemptAt: Date;
  lastError: string | null;
}): RawBuilder<{ id: string }> {
  return sql<{ id: string }>`
    UPDATE zoho_sync_jobs
    SET status = 'pending', attempts = ${input.attempts},
        next_attempt_at = ${input.nextAttemptAt.toISOString()}::timestamptz,
        last_error = ${input.lastError}, updated_at = now()
    WHERE id = ${input.id} AND status = 'running' AND lease_version = ${input.leaseVersion}
    RETURNING id
  `;
}

export function killFieldSyncJobQuery(input: {
  id: string;
  leaseVersion: number;
  attempts: number;
  lastError: string;
}): RawBuilder<{ id: string }> {
  return sql<{ id: string }>`
    UPDATE zoho_sync_jobs
    SET status = 'dead', attempts = ${input.attempts}, next_attempt_at = NULL,
        last_error = ${input.lastError}, updated_at = now()
    WHERE id = ${input.id} AND status = 'running' AND lease_version = ${input.leaseVersion}
    RETURNING id
  `;
}

/** GREATEST NULL'u yok sayar; sıra dışı eski mesaj zamanı geri almaz. */
export function touchChatInboundQuery(chatId: string, sentAt: Date): RawBuilder<unknown> {
  return sql`
    UPDATE chats
    SET last_inbound_at = GREATEST(last_inbound_at, ${sentAt.toISOString()}::timestamptz),
        unread_count = unread_count + 1
    WHERE id = ${chatId}
  `;
}

export function finishEventQuery(input: {
  id: string;
  status: FinalStatus;
  organizationId: string | null;
  channelId: string | null;
}): RawBuilder<unknown> {
  return sql`
    UPDATE webhook_events
    SET status = ${input.status}, processed_at = now(),
        organization_id = COALESCE(${input.organizationId}::uuid, organization_id),
        channel_id = COALESCE(${input.channelId}::uuid, channel_id)
    WHERE id = ${input.id}
  `;
}

export function markFailedQuery(id: string): RawBuilder<unknown> {
  return sql`
    UPDATE webhook_events SET status = 'failed', processed_at = now()
    WHERE id = ${id} AND status = 'received'
  `;
}

export function selectStaleReceivedQuery(input: {
  graceSeconds: number;
  limit: number;
}): RawBuilder<{ id: string }> {
  return sql<{ id: string }>`
    SELECT id FROM webhook_events
    WHERE status = 'received' AND received_at < now() - make_interval(secs => ${input.graceSeconds})
    ORDER BY received_at
    LIMIT ${input.limit}
  `;
}
