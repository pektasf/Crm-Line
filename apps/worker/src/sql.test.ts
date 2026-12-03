import { Kysely, PostgresDialect, type RawBuilder } from "kysely";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";

import * as q from "./sql.js";

// Bağlantı açılmaz; yalnızca SQL derlenir. Veriler sahtedir.
const db = new Kysely<unknown>({
  dialect: new PostgresDialect({
    pool: new pg.Pool({ connectionString: "postgres://test:test@127.0.0.1:5432/izgi_test" }),
  }),
});

afterAll(async () => {
  await db.destroy();
});

const ORG = "00000000-0000-4000-8000-000000000001";
const CHANNEL = "00000000-0000-4000-8000-0000000000c1";
const CONTACT = "00000000-0000-4000-8000-0000000000d1";
const CHAT = "00000000-0000-4000-8000-0000000000f1";
const EVENT = "00000000-0000-4000-8000-0000000000e1";
const SENT_AT = new Date("2023-11-14T22:13:20.000Z");

function compile(builder: RawBuilder<unknown>) {
  const compiled = builder.compile(db);
  return { sql: compiled.sql.replace(/\s+/g, " ").trim(), parameters: compiled.parameters };
}

describe("worker SQL", () => {
  it("olay satırını kilitleyerek okur", () => {
    expect(compile(q.lockEventQuery(EVENT))).toEqual({
      sql: "SELECT id, status, payload FROM webhook_events WHERE id = $1 FOR UPDATE",
      parameters: [EVENT],
    });
  });

  it("kanalı meta_phone_number_id ile çözer; belirsizliği görmek için 2 satır okur", () => {
    expect(compile(q.findCloudChannelQuery("000000000000001"))).toEqual({
      sql:
        'SELECT id, organization_id AS "organizationId" FROM channels ' +
        "WHERE type = 'cloud_api' AND meta_phone_number_id = $1 LIMIT 2",
      parameters: ["000000000000001"],
    });
  });

  it("contact'ı (organization_id, wa_id) kısmi tekilliğiyle idempotent ekler", () => {
    expect(
      compile(q.upsertContactQuery({ organizationId: ORG, waId: "900000000001", waName: "Sahte" })),
    ).toEqual({
      sql:
        "INSERT INTO contacts (organization_id, wa_id, wa_name) VALUES ($1, $2, $3) " +
        "ON CONFLICT (organization_id, wa_id) WHERE wa_id IS NOT NULL " +
        "DO UPDATE SET wa_name = COALESCE(EXCLUDED.wa_name, contacts.wa_name) RETURNING id",
      parameters: [ORG, "900000000001", "Sahte"],
    });
  });

  it("chat'i (channel_id, contact_id) tekilliğiyle idempotent ekler", () => {
    expect(
      compile(q.upsertChatQuery({ organizationId: ORG, channelId: CHANNEL, contactId: CONTACT })),
    ).toEqual({
      sql:
        "INSERT INTO chats (organization_id, channel_id, contact_id) VALUES ($1, $2, $3) " +
        "ON CONFLICT (channel_id, contact_id) DO UPDATE SET status = chats.status RETURNING id",
      parameters: [ORG, CHANNEL, CONTACT],
    });
  });

  it("mesajı wa_message_id tekilliğiyle ekler, çakışmada hiçbir şey yapmaz; içerik yazmaz", () => {
    const compiled = compile(
      q.insertInboundMessageQuery({
        organizationId: ORG,
        chatId: CHAT,
        waMessageId: "wamid.fake-1",
        messageType: "text",
        sentAt: SENT_AT,
        webhookEventId: EVENT,
      }),
    );
    expect(compiled).toEqual({
      sql:
        "INSERT INTO messages (organization_id, chat_id, wa_message_id, direction, " +
        "message_type, source_ref, sent_at) " +
        "VALUES ($1, $2, $3, 'in', $4, $5::jsonb, $6::timestamptz) " +
        "ON CONFLICT (wa_message_id) DO NOTHING RETURNING id",
      parameters: [
        ORG,
        CHAT,
        "wamid.fake-1",
        "text",
        JSON.stringify({ webhook_event_id: EVENT }),
        SENT_AT.toISOString(),
      ],
    });
    expect(compiled.sql).not.toContain("content");
  });

  it("chat'in son gelen zamanını geri almadan günceller, okunmamışı artırır", () => {
    expect(compile(q.touchChatInboundQuery(CHAT, SENT_AT))).toEqual({
      sql:
        "UPDATE chats SET last_inbound_at = GREATEST(last_inbound_at, $1::timestamptz), " +
        "unread_count = unread_count + 1 WHERE id = $2",
      parameters: [SENT_AT.toISOString(), CHAT],
    });
  });

  it("olayı sonuç durumu, işlenme zamanı ve çözülen kanalla kapatır", () => {
    expect(
      compile(
        q.finishEventQuery({
          id: EVENT,
          status: "processed",
          organizationId: ORG,
          channelId: CHANNEL,
        }),
      ),
    ).toEqual({
      sql:
        "UPDATE webhook_events SET status = $1, processed_at = now(), " +
        "organization_id = COALESCE($2::uuid, organization_id), " +
        "channel_id = COALESCE($3::uuid, channel_id) WHERE id = $4",
      parameters: ["processed", ORG, CHANNEL, EVENT],
    });
  });

  it("son denemede yalnızca hâlâ received olan olayı failed yapar", () => {
    expect(compile(q.markFailedQuery(EVENT))).toEqual({
      sql:
        "UPDATE webhook_events SET status = 'failed', processed_at = now() " +
        "WHERE id = $1 AND status = 'received'",
      parameters: [EVENT],
    });
  });

  it("süpürücü bekleme süresini geçmiş received olayları eskiden yeniye seçer", () => {
    expect(compile(q.selectStaleReceivedQuery({ graceSeconds: 60, limit: 100 }))).toEqual({
      sql:
        "SELECT id FROM webhook_events WHERE status = 'received' " +
        "AND received_at < now() - make_interval(secs => $1) ORDER BY received_at LIMIT $2",
      parameters: [60, 100],
    });
  });

  it("hiçbir sorgu messages/audit_logs üzerinde UPDATE veya DELETE yapmaz (append-only)", () => {
    const all = [
      q.lockEventQuery(EVENT),
      q.findCloudChannelQuery("1"),
      q.upsertContactQuery({ organizationId: ORG, waId: "1", waName: null }),
      q.upsertChatQuery({ organizationId: ORG, channelId: CHANNEL, contactId: CONTACT }),
      q.insertInboundMessageQuery({
        organizationId: ORG,
        chatId: CHAT,
        waMessageId: "w",
        messageType: "text",
        sentAt: SENT_AT,
        webhookEventId: EVENT,
      }),
      q.touchChatInboundQuery(CHAT, SENT_AT),
      q.finishEventQuery({ id: EVENT, status: "orphan", organizationId: null, channelId: null }),
      q.markFailedQuery(EVENT),
      q.selectStaleReceivedQuery({ graceSeconds: 1, limit: 1 }),
    ].map((b) => compile(b).sql);

    for (const text of all) {
      expect(text).not.toMatch(/UPDATE\s+(messages|audit_logs)\b/i);
      expect(text).not.toMatch(/DELETE\s+FROM\s+(messages|audit_logs)\b/i);
      expect(text).not.toMatch(/ON CONFLICT \(wa_message_id\) DO UPDATE/i);
    }
  });
});
