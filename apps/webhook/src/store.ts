import { sql, type Kysely, type RawBuilder } from "kysely";

export interface WebhookEventStore {
  /** Doğrulanmış ham Meta olayını kaydeder; yeni satırın kimliğini döner. */
  insertMetaEvent(rawJson: string): Promise<{ id: string }>;
}

/**
 * Ham gövde metni olduğu gibi parametre olarak gönderilir ve jsonb'ye
 * PostgreSQL tarafında çevrilir (şema: 0001_core.sql, webhook_events).
 * organization_id / channel_id burada çözülmez; NULL kalır (ADR-002 §6).
 */
export function buildInsertMetaEventQuery(rawJson: string): RawBuilder<{ id: string }> {
  return sql<{ id: string }>`
    INSERT INTO webhook_events (source, payload, signature_valid, status)
    VALUES ('meta', ${rawJson}::jsonb, true, 'received')
    RETURNING id
  `;
}

// Tablo tip haritası henüz üretilmedi (packages/database/src/types.ts);
// sorgu ham SQL ile yazıldığından şema tipi gerekmez.
export function createWebhookEventStore(db: Kysely<unknown>): WebhookEventStore {
  return {
    async insertMetaEvent(rawJson) {
      const result = await buildInsertMetaEventQuery(rawJson).execute(db);
      const row = result.rows[0];
      if (!row) throw new Error("webhook_events kaydı kimlik döndürmedi.");
      return row;
    },
  };
}
