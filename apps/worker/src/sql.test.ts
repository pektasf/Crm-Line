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
const MEDIA = "00000000-0000-4000-8000-0000000000b1";
const JOB = "00000000-0000-4000-8000-0000000000a1";
const MSG = {
  organizationId: ORG,
  chatId: CHAT,
  waMessageId: "w",
  messageType: "image",
  sentAt: SENT_AT,
  webhookEventId: EVENT,
};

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
        mediaId: null,
        mediaObjectId: null,
        mediaUnavailable: false,
      }),
    );
    expect(compiled).toEqual({
      sql:
        "INSERT INTO messages (organization_id, chat_id, wa_message_id, direction, " +
        "message_type, media_object_id, source_ref, sent_at) " +
        "VALUES ($1, $2, $3, 'in', $4, $5::uuid, $6::jsonb, $7::timestamptz) " +
        "ON CONFLICT (wa_message_id) DO NOTHING RETURNING id",
      parameters: [
        ORG,
        CHAT,
        "wamid.fake-1",
        "text",
        null,
        JSON.stringify({ webhook_event_id: EVENT }),
        SENT_AT.toISOString(),
      ],
    });
    expect(compiled.sql).not.toContain("content");
  });

  it("medya mesajını media_object_id ile ekler; source_ref media_id ve durumu taşır", () => {
    const stored = compile(
      q.insertInboundMessageQuery({
        ...MSG,
        mediaId: "000000000000777",
        mediaObjectId: MEDIA,
        mediaUnavailable: false,
      }),
    );
    expect(stored.parameters[4]).toBe(MEDIA);
    expect(stored.parameters[5]).toBe(
      JSON.stringify({ webhook_event_id: EVENT, media_id: "000000000000777" }),
    );

    const unavailable = compile(
      q.insertInboundMessageQuery({
        ...MSG,
        mediaId: "000000000000777",
        mediaObjectId: null,
        mediaUnavailable: true,
      }),
    );
    expect(unavailable.parameters[5]).toBe(
      JSON.stringify({
        webhook_event_id: EVENT,
        media_id: "000000000000777",
        media_unavailable: true,
      }),
    );
  });

  it("olayı kilitsiz okur (medya hazırlığı)", () => {
    expect(compile(q.readEventQuery(EVENT))).toEqual({
      sql: "SELECT status, payload FROM webhook_events WHERE id = $1",
      parameters: [EVENT],
    });
  });

  it("mesaj varlığını wa_message_id ile denetler", () => {
    expect(compile(q.messageExistsQuery("w1"))).toEqual({
      sql: "SELECT 1 AS found FROM messages WHERE wa_message_id = $1",
      parameters: ["w1"],
    });
    expect(compile(q.findExistingWaMessageIdsQuery(["w1", "w2"]))).toEqual({
      sql:
        'SELECT wa_message_id AS "waMessageId" FROM messages ' +
        "WHERE wa_message_id = ANY($1::text[])",
      parameters: [["w1", "w2"]],
    });
  });

  it("media_objects: ON CONFLICT ile yarış güvenli, çakışmada mevcut id döner", () => {
    const compiled = compile(
      q.findOrInsertMediaObjectQuery({
        organizationId: ORG,
        storageKey: "meta-media/abc",
        mimeType: "image/jpeg",
        sizeBytes: 4,
        sha256: "sahte",
        encrypted: true,
      }),
    );
    expect(compiled).toEqual({
      sql:
        "INSERT INTO media_objects " +
        "(organization_id, storage_key, mime_type, size_bytes, sha256, encrypted) " +
        "VALUES ($1::uuid, $2::text, $3::text, $4::bigint, $5::text, $6::boolean) " +
        "ON CONFLICT (organization_id, storage_key) " +
        "DO UPDATE SET storage_key = EXCLUDED.storage_key RETURNING id",
      parameters: [ORG, "meta-media/abc", "image/jpeg", 4, "sahte", true],
    });
  });

  it("sohbette bekleyen write_fields işi yoksa yeni iş açar (K5)", () => {
    expect(compile(q.ensureFieldSyncJobQuery({ organizationId: ORG, chatId: CHAT }))).toEqual({
      sql:
        "INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status, next_attempt_at) " +
        "SELECT $1::uuid, $2::uuid, 'write_fields', 'pending', now() + make_interval(mins => 30) " +
        "WHERE NOT EXISTS ( SELECT 1 FROM zoho_sync_jobs WHERE chat_id = $3 " +
        "AND job_type = 'write_fields' AND status = 'pending' ) " +
        "RETURNING id",
      parameters: [ORG, CHAT, CHAT],
    });
  });

  it("vadesi gelen işleri SKIP LOCKED ile, sohbet başına sırayla ve tek tek alır", () => {
    const compiled = compile(q.claimDueFieldSyncJobsQuery({ limit: 20, leaseSeconds: 600 }));
    expect(compiled).toEqual({
      sql:
        "UPDATE zoho_sync_jobs SET status = 'running', lease_version = lease_version + 1, " +
        "updated_at = now() WHERE id IN ( " +
        "SELECT j.id FROM zoho_sync_jobs j WHERE j.job_type = 'write_fields' AND ( " +
        "(j.status = 'pending' AND " +
        "COALESCE(j.next_attempt_at, j.created_at + make_interval(mins => 30)) <= now()) " +
        "OR (j.status = 'running' AND j.updated_at < now() - make_interval(secs => $1)) ) " +
        "AND NOT EXISTS ( SELECT 1 FROM zoho_sync_jobs o " +
        "WHERE o.chat_id = j.chat_id AND o.job_type = 'write_fields' AND o.id <> j.id AND ( " +
        "(o.status = 'running' AND o.updated_at >= now() - make_interval(secs => $2)) " +
        "OR (o.status IN ('pending', 'running') AND (o.created_at, o.id) < (j.created_at, j.id)) ) ) " +
        "ORDER BY COALESCE(j.next_attempt_at, j.created_at) LIMIT $3 FOR UPDATE OF j SKIP LOCKED ) " +
        'RETURNING id, organization_id AS "organizationId", chat_id AS "chatId", attempts, ' +
        'created_at AS "createdAt", lease_version AS "leaseVersion"',
      parameters: [600, 600, 20],
    });
    expect(compiled.sql).not.toContain("upsert_note");
  });

  it("hedefi sohbetin güncel hasta bağlantısından (Leads/Contacts) çözer", () => {
    expect(compile(q.findFieldSyncTargetQuery({ organizationId: ORG, chatId: CHAT }))).toEqual({
      sql:
        'SELECT p.zoho_module AS "zohoModule", p.zoho_id AS "zohoId" FROM chat_patient_links l ' +
        "JOIN patients p ON p.organization_id = l.organization_id AND p.id = l.patient_id " +
        "WHERE l.organization_id = $1 AND l.chat_id = $2 AND l.valid_to IS NULL LIMIT 1",
      parameters: [ORG, CHAT],
    });
  });

  it("son iletişimi tüm geçmişte en yeni sent_at ile bulur; yalnızca yön ve zaman okunur", () => {
    const compiled = compile(q.findLastContactQuery({ organizationId: ORG, chatId: CHAT }));
    expect(compiled).toEqual({
      sql:
        'SELECT direction, sent_at AS "sentAt" FROM messages ' +
        "WHERE organization_id = $1 AND chat_id = $2 " +
        "ORDER BY sent_at DESC, created_at DESC, id DESC LIMIT 1",
      parameters: [ORG, CHAT],
    });
    for (const forbidden of ["content", "media", "source_ref", "phone", "wa_id", "caption"]) {
      expect(compiled.sql).not.toContain(forbidden);
    }
  });

  it("işi yalnızca running ve aynı lease sürümüyle done / pending / dead yapar (çitleme)", () => {
    const at = new Date("2026-12-03T08:00:00.000Z");
    expect(
      compile(q.completeFieldSyncJobQuery({ id: JOB, leaseVersion: 7, zohoRef: "200" })),
    ).toEqual({
      sql:
        "UPDATE zoho_sync_jobs SET status = 'done', zoho_ref = $1, last_error = NULL, " +
        "next_attempt_at = NULL, updated_at = now() " +
        "WHERE id = $2 AND status = 'running' AND lease_version = $3 RETURNING id",
      parameters: ["200", JOB, 7],
    });
    expect(
      compile(
        q.rescheduleFieldSyncJobQuery({
          id: JOB,
          leaseVersion: 7,
          attempts: 3,
          nextAttemptAt: at,
          lastError: "http_503",
        }),
      ),
    ).toEqual({
      sql:
        "UPDATE zoho_sync_jobs SET status = 'pending', attempts = $1, " +
        "next_attempt_at = $2::timestamptz, last_error = $3, updated_at = now() " +
        "WHERE id = $4 AND status = 'running' AND lease_version = $5 RETURNING id",
      parameters: [3, at.toISOString(), "http_503", JOB, 7],
    });
    expect(
      compile(
        q.killFieldSyncJobQuery({ id: JOB, leaseVersion: 7, attempts: 5, lastError: "network" }),
      ),
    ).toEqual({
      sql:
        "UPDATE zoho_sync_jobs SET status = 'dead', attempts = $1, next_attempt_at = NULL, " +
        "last_error = $2, updated_at = now() " +
        "WHERE id = $3 AND status = 'running' AND lease_version = $4 RETURNING id",
      parameters: [5, "network", JOB, 7],
    });
  });

  it("lease yenileme yalnızca aynı sürümü tutan running işte çalışır", () => {
    expect(compile(q.renewFieldSyncLeaseQuery({ id: JOB, leaseVersion: 7 }))).toEqual({
      sql:
        "UPDATE zoho_sync_jobs SET updated_at = now() " +
        "WHERE id = $1 AND status = 'running' AND lease_version = $2 RETURNING id",
      parameters: [JOB, 7],
    });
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
        ...MSG,
        mediaId: "m",
        mediaObjectId: MEDIA,
        mediaUnavailable: false,
      }),
      q.readEventQuery(EVENT),
      q.messageExistsQuery("w"),
      q.findExistingWaMessageIdsQuery(["w"]),
      q.findOrInsertMediaObjectQuery({
        organizationId: ORG,
        storageKey: "k",
        mimeType: null,
        sizeBytes: 0,
        sha256: "s",
        encrypted: false,
      }),
      q.ensureFieldSyncJobQuery({ organizationId: ORG, chatId: CHAT }),
      q.claimDueFieldSyncJobsQuery({ limit: 1, leaseSeconds: 1 }),
      q.findFieldSyncTargetQuery({ organizationId: ORG, chatId: CHAT }),
      q.findLastContactQuery({ organizationId: ORG, chatId: CHAT }),
      q.completeFieldSyncJobQuery({ id: JOB, leaseVersion: 1, zohoRef: null }),
      q.rescheduleFieldSyncJobQuery({
        id: JOB,
        leaseVersion: 1,
        attempts: 1,
        nextAttemptAt: SENT_AT,
        lastError: null,
      }),
      q.killFieldSyncJobQuery({ id: JOB, leaseVersion: 1, attempts: 1, lastError: "x" }),
      q.renewFieldSyncLeaseQuery({ id: JOB, leaseVersion: 1 }),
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
