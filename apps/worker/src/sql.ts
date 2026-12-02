import { sql, type RawBuilder } from "kysely";

import type { ChannelRef, FinalStatus, InboundMessageRow, LockedEvent } from "./process-event.js";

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

/** Tekrar gelen wa_message_id satır döndürmez (DO NOTHING). */
export function insertInboundMessageQuery(input: InboundMessageRow): RawBuilder<{ id: string }> {
  const sourceRef = JSON.stringify({ webhook_event_id: input.webhookEventId });
  return sql<{ id: string }>`
    INSERT INTO messages (organization_id, chat_id, wa_message_id, direction, message_type, source_ref, sent_at)
    VALUES (${input.organizationId}, ${input.chatId}, ${input.waMessageId}, 'in',
            ${input.messageType}, ${sourceRef}::jsonb, ${input.sentAt.toISOString()}::timestamptz)
    ON CONFLICT (wa_message_id) DO NOTHING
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
