import { type Kysely, sql, type Transaction } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ensureFieldSyncJobQuery, findFieldSyncTargetQuery, findLastContactQuery } from "./sql.js";
import { assertNoForeignOrganizations, createTestDb, testDatabaseUrl } from "./test-db.js";

/**
 * T-31: ensureFieldSyncJobQuery, findFieldSyncTargetQuery ve findLastContactQuery
 * gerçek PostgreSQL'e karşı (kopya yok; doğrudan sql.ts sorguları).
 *
 * Yalnızca IZGI_TEST_DATABASE_URL tanımlıysa çalışır (yerel, izgi_*_test, 0001-0004 uygulanmış,
 * boş DB). Diğer DB testleriyle sırayla koşmalıdır (vitest --no-file-parallelism).
 * Her senaryo tek transaction'da koşar ve ROLLBACK edilir; tüm veri sahtedir.
 * Not: tek transaction içinde now() sabittir; sıralama testlerinde created_at/id açıkça verilir.
 */
const url = testDatabaseUrl;

const ORG = "00000000-0000-4000-8000-0000000031a1";
const CHANNEL = "00000000-0000-4000-8000-0000000031c1";
const CONTACT_1 = "00000000-0000-4000-8000-0000000031d1";
const CONTACT_2 = "00000000-0000-4000-8000-0000000031d2";
const CHAT_1 = "00000000-0000-4000-8000-0000000031e1";
const CHAT_2 = "00000000-0000-4000-8000-0000000031e2";
const OTHER_ORG = "00000000-0000-4000-8000-0000000031b1";

class Rollback extends Error {}

describe.skipIf(!url)("T-31: sorgu davranışı (gerçek PostgreSQL, sql.ts sorguları)", () => {
  let db: Kysely<unknown>;

  beforeAll(async () => {
    db = createTestDb(url!, 2);
    await assertNoForeignOrganizations(db, []);
  });

  afterAll(async () => {
    await db?.destroy();
  });

  async function inRolledBackTx(fn: (trx: Transaction<unknown>) => Promise<void>): Promise<void> {
    await expect(
      db.transaction().execute(async (trx) => {
        await sql`INSERT INTO organizations (id, name) VALUES
                  (${ORG}, 'T-31 Test Org'), (${OTHER_ORG}, 'T-31 Other Org')`.execute(trx);
        await sql`INSERT INTO channels (id, organization_id, type, phone_e164, display_name, status)
                  VALUES (${CHANNEL}, ${ORG}, 'cloud_api', '+15555553100', 'T-31', 'test')`.execute(
          trx,
        );
        await sql`INSERT INTO contacts (id, organization_id, wa_id, phone_e164) VALUES
                  (${CONTACT_1}, ${ORG}, '15555553101', '+15555553101'),
                  (${CONTACT_2}, ${ORG}, '15555553102', '+15555553102')`.execute(trx);
        await sql`INSERT INTO chats (id, organization_id, channel_id, contact_id) VALUES
                  (${CHAT_1}, ${ORG}, ${CHANNEL}, ${CONTACT_1}),
                  (${CHAT_2}, ${ORG}, ${CHANNEL}, ${CONTACT_2})`.execute(trx);
        await fn(trx);
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
  }

  describe("ensureFieldSyncJobQuery", () => {
    const ensure = (trx: Transaction<unknown>, chatId: string) =>
      ensureFieldSyncJobQuery({ organizationId: ORG, chatId })
        .execute(trx)
        .then((r) => r.rows);
    const count = async (trx: Transaction<unknown>, chatId: string) =>
      (
        await sql<{ n: number }>`
          SELECT count(*)::int AS n FROM zoho_sync_jobs WHERE chat_id = ${chatId}`.execute(trx)
      ).rows[0]!.n;

    it("pending yokken iş açar (write_fields, pending, ~30 dk sonra)", async () => {
      await inRolledBackTx(async (trx) => {
        const rows = await ensure(trx, CHAT_1);
        expect(rows).toHaveLength(1);
        const job = (
          await sql<{ status: string; jobType: string; minutes: number }>`
            SELECT status, job_type AS "jobType",
                   extract(epoch FROM (next_attempt_at - now())) / 60 AS minutes
            FROM zoho_sync_jobs WHERE id = ${rows[0]!.id}`.execute(trx)
        ).rows[0]!;
        expect(job.status).toBe("pending");
        expect(job.jobType).toBe("write_fields");
        // Tek transaction'da now() sabit olduğundan fark tam 30 dakikadır.
        expect(Number(job.minutes)).toBeCloseTo(30, 2);
      });
    });

    it("pending varken ikinci çağrı iş açmaz", async () => {
      await inRolledBackTx(async (trx) => {
        expect(await ensure(trx, CHAT_1)).toHaveLength(1);
        expect(await ensure(trx, CHAT_1)).toHaveLength(0);
        expect(await count(trx, CHAT_1)).toBe(1);
      });
    });

    it("ilk iş done olunca yeni iş açılır", async () => {
      await inRolledBackTx(async (trx) => {
        await ensure(trx, CHAT_1);
        await sql`UPDATE zoho_sync_jobs SET status = 'done' WHERE chat_id = ${CHAT_1}`.execute(trx);
        expect(await ensure(trx, CHAT_1)).toHaveLength(1);
        expect(await count(trx, CHAT_1)).toBe(2);
      });
    });

    it("iş running iken yeni iş açılır (okuma sonrası gelen mesaj kaçmaz)", async () => {
      await inRolledBackTx(async (trx) => {
        await ensure(trx, CHAT_1);
        await sql`UPDATE zoho_sync_jobs SET status = 'running' WHERE chat_id = ${CHAT_1}`.execute(
          trx,
        );
        expect(await ensure(trx, CHAT_1)).toHaveLength(1);
        expect(await count(trx, CHAT_1)).toBe(2);
      });
    });

    it("başka kuruluşun kimliğiyle çağrı çapraz bağ kuramaz (bileşik FK reddeder, iş açılmaz)", async () => {
      await inRolledBackTx(async (trx) => {
        await sql`SAVEPOINT cross_org`.execute(trx);
        const error = await ensureFieldSyncJobQuery({ organizationId: OTHER_ORG, chatId: CHAT_1 })
          .execute(trx)
          .then(
            () => null,
            (e: unknown) => e as { code?: string; constraint?: string },
          );
        await sql`ROLLBACK TO SAVEPOINT cross_org`.execute(trx);
        expect(error?.code).toBe("23503");
        expect(error?.constraint).toBe("zoho_sync_jobs_chat_fk");
        expect(await count(trx, CHAT_1)).toBe(0);
      });
    });

    it("farklı sohbetler bağımsızdır", async () => {
      await inRolledBackTx(async (trx) => {
        expect(await ensure(trx, CHAT_1)).toHaveLength(1);
        expect(await ensure(trx, CHAT_2)).toHaveLength(1);
        expect(await ensure(trx, CHAT_1)).toHaveLength(0);
        expect(await count(trx, CHAT_2)).toBe(1);
      });
    });
  });

  describe("findFieldSyncTargetQuery", () => {
    const find = (trx: Transaction<unknown>, chatId: string) =>
      findFieldSyncTargetQuery({ organizationId: ORG, chatId })
        .execute(trx)
        .then((r) => r.rows);

    async function seedPatient(trx: Transaction<unknown>, zohoId: string): Promise<string> {
      return (
        await sql<{ id: string }>`
          INSERT INTO patients (organization_id, zoho_module, zoho_id)
          VALUES (${ORG}, 'Leads', ${zohoId}) RETURNING id`.execute(trx)
      ).rows[0]!.id;
    }

    const link = (trx: Transaction<unknown>, patientId: string, validTo: string | null) =>
      sql`INSERT INTO chat_patient_links (organization_id, chat_id, patient_id, link_reason, valid_from, valid_to)
          VALUES (${ORG}, ${CHAT_1}, ${patientId}, 'manual', '2025-01-01T00:00:00Z'::timestamptz,
                  ${validTo}::timestamptz)`.execute(trx);

    it("güncel bağlantının Zoho modülü ve kimliğini döndürür", async () => {
      await inRolledBackTx(async (trx) => {
        await link(trx, await seedPatient(trx, "TEST-1"), null);
        expect(await find(trx, CHAT_1)).toEqual([{ zohoModule: "Leads", zohoId: "TEST-1" }]);
      });
    });

    it("kapanmış (valid_to dolu) bağlantı sonuç vermez", async () => {
      await inRolledBackTx(async (trx) => {
        await link(trx, await seedPatient(trx, "TEST-OLD"), "2026-01-01T00:00:00Z");
        expect(await find(trx, CHAT_1)).toEqual([]);
      });
    });

    it("başka kuruluşun kimliğiyle sorgu boş döner (kuruluş filtresi)", async () => {
      await inRolledBackTx(async (trx) => {
        await link(trx, await seedPatient(trx, "TEST-1"), null);
        const rows = await findFieldSyncTargetQuery({ organizationId: OTHER_ORG, chatId: CHAT_1 })
          .execute(trx)
          .then((r) => r.rows);
        expect(rows).toEqual([]);
      });
    });

    it("bağlantı yoksa boş döner", async () => {
      await inRolledBackTx(async (trx) => {
        expect(await find(trx, CHAT_1)).toEqual([]);
      });
    });

    it("kapanmış eski bağlantı varken yalnızca güncel olan döner", async () => {
      await inRolledBackTx(async (trx) => {
        await link(trx, await seedPatient(trx, "TEST-OLD"), "2026-01-01T00:00:00Z");
        await link(trx, await seedPatient(trx, "TEST-2"), null);
        expect(await find(trx, CHAT_1)).toEqual([{ zohoModule: "Leads", zohoId: "TEST-2" }]);
      });
    });

    it("ikinci güncel bağlantı veritabanı tarafından reddedilir (chat_patient_links_one_current)", async () => {
      await inRolledBackTx(async (trx) => {
        await link(trx, await seedPatient(trx, "TEST-1"), null);
        const second = await seedPatient(trx, "TEST-3");
        // Hata transaction'ı bozmasın diye SAVEPOINT içinde denenir.
        await sql`SAVEPOINT second_link`.execute(trx);
        const error = await link(trx, second, null).then(
          () => null,
          (e: unknown) => e as { code?: string; constraint?: string },
        );
        await sql`ROLLBACK TO SAVEPOINT second_link`.execute(trx);
        expect(error?.code).toBe("23505");
        expect(error?.constraint).toBe("chat_patient_links_one_current");
        expect(await find(trx, CHAT_1)).toEqual([{ zohoModule: "Leads", zohoId: "TEST-1" }]);
      });
    });
  });

  describe("findLastContactQuery", () => {
    const last = (trx: Transaction<unknown>, chatId: string) =>
      findLastContactQuery({ organizationId: ORG, chatId })
        .execute(trx)
        .then((r) => r.rows);

    async function message(
      trx: Transaction<unknown>,
      m: {
        id: string;
        chatId?: string;
        direction: "in" | "out";
        sentAt: string;
        createdAt: string;
      },
    ): Promise<void> {
      await sql`INSERT INTO messages (id, organization_id, chat_id, direction, message_type, sent_at, created_at)
                VALUES (${m.id}, ${ORG}, ${m.chatId ?? CHAT_1}, ${m.direction}, 'text',
                        ${m.sentAt}::timestamptz, ${m.createdAt}::timestamptz)`.execute(trx);
    }
    const id = (n: number) => `00000000-0000-4000-8000-00000000310${n}`;
    const T1 = "2026-03-01T10:00:00Z";
    const T2 = "2026-03-01T11:00:00Z";

    it("en yeni sent_at kazanır", async () => {
      await inRolledBackTx(async (trx) => {
        await message(trx, { id: id(1), direction: "in", sentAt: T1, createdAt: T2 });
        await message(trx, { id: id(2), direction: "out", sentAt: T2, createdAt: T1 });
        const rows = await last(trx, CHAT_1);
        expect(rows).toHaveLength(1);
        expect(rows[0]!.direction).toBe("out");
        expect(rows[0]!.sentAt.toISOString()).toBe("2026-03-01T11:00:00.000Z");
      });
    });

    it("sent_at eşitse büyük created_at kazanır", async () => {
      await inRolledBackTx(async (trx) => {
        await message(trx, { id: id(2), direction: "in", sentAt: T1, createdAt: T1 });
        await message(trx, { id: id(1), direction: "out", sentAt: T1, createdAt: T2 });
        expect((await last(trx, CHAT_1))[0]!.direction).toBe("out");
      });
    });

    it("sent_at ve created_at eşitse büyük id kazanır", async () => {
      await inRolledBackTx(async (trx) => {
        await message(trx, { id: id(1), direction: "in", sentAt: T1, createdAt: T1 });
        await message(trx, { id: id(2), direction: "out", sentAt: T1, createdAt: T1 });
        expect((await last(trx, CHAT_1))[0]!.direction).toBe("out");
      });
    });

    it("başka sohbetin daha yeni mesajı seçilmez", async () => {
      await inRolledBackTx(async (trx) => {
        await message(trx, { id: id(1), direction: "in", sentAt: T1, createdAt: T1 });
        await message(trx, {
          id: id(2),
          chatId: CHAT_2,
          direction: "out",
          sentAt: T2,
          createdAt: T2,
        });
        const rows = await last(trx, CHAT_1);
        expect(rows).toHaveLength(1);
        expect(rows[0]!.direction).toBe("in");
      });
    });

    it("başka kuruluşun kimliğiyle sorgu boş döner (kuruluş filtresi)", async () => {
      await inRolledBackTx(async (trx) => {
        await message(trx, { id: id(1), direction: "in", sentAt: T1, createdAt: T1 });
        const rows = await findLastContactQuery({ organizationId: OTHER_ORG, chatId: CHAT_1 })
          .execute(trx)
          .then((r) => r.rows);
        expect(rows).toEqual([]);
      });
    });

    it("mesaj yoksa boş döner", async () => {
      await inRolledBackTx(async (trx) => {
        expect(await last(trx, CHAT_1)).toEqual([]);
      });
    });

    it("yalnızca yön ve zaman döner (içerik/medya/telefon okunmaz)", async () => {
      await inRolledBackTx(async (trx) => {
        await message(trx, { id: id(1), direction: "in", sentAt: T1, createdAt: T1 });
        expect(Object.keys((await last(trx, CHAT_1))[0]!).sort()).toEqual(["direction", "sentAt"]);
      });
    });
  });
});
