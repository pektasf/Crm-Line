import { type Kysely, sql, type Transaction } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  claimDueFieldSyncJobsQuery,
  completeFieldSyncJobQuery,
  killFieldSyncJobQuery,
  renewFieldSyncLeaseQuery,
  rescheduleFieldSyncJobQuery,
} from "./sql.js";
import { assertNoForeignOrganizations, createTestDb, testDatabaseUrl } from "./test-db.js";

/**
 * T-09: lease çitleme (fencing) davranışı, gerçek `sql.ts` sorgularıyla.
 * packages/database/tests/0003_zoho_lease_fencing.constraints.sql dosyasının yerini alır;
 * sorgu kopyası yoktur, bu yüzden sql.ts ile sapma olamaz.
 *
 * Yalnızca IZGI_TEST_DATABASE_URL tanımlıysa çalışır. Veritabanı atılabilir, yerel,
 * adı izgi_*_test olan ve 0001-0004 uygulanmış olmalı (migration'ı bu test uygulamaz).
 * claim sorgusu kuruluşla sınırlı değildir; bu yüzden claim.concurrency.test.ts ile aynı
 * anda değil, sırayla çalıştırılmalıdır (vitest --no-file-parallelism).
 * Her senaryo tek transaction'da koşar ve ROLLBACK edilir; tüm veri sahtedir.
 * KAPSAM: sıralı (tek oturum) devralma. Gerçek eşzamanlı yarış claim.concurrency.test.ts'tedir.
 */
const url = testDatabaseUrl;

const ORG = "00000000-0000-4000-8000-0000000009a1";
const CHANNEL = "00000000-0000-4000-8000-0000000009c1";
const CONTACT_1 = "00000000-0000-4000-8000-0000000009d1";
const CONTACT_2 = "00000000-0000-4000-8000-0000000009d2";
const CHAT_1 = "00000000-0000-4000-8000-0000000009e1";
const CHAT_2 = "00000000-0000-4000-8000-0000000009e2";
const LEASE_SECONDS = 600;

class Rollback extends Error {}

describe.skipIf(!url)("T-09: lease çitleme (gerçek PostgreSQL, sql.ts sorguları)", () => {
  let db: Kysely<unknown>;

  beforeAll(async () => {
    db = createTestDb(url!, 2);
    await assertNoForeignOrganizations(db, []);
  });

  afterAll(async () => {
    await db?.destroy();
  });

  /** Senaryoyu tek transaction'da çalıştırır ve her durumda geri alır. */
  async function inRolledBackTx(fn: (trx: Transaction<unknown>) => Promise<void>): Promise<void> {
    await expect(
      db.transaction().execute(async (trx) => {
        await sql`INSERT INTO organizations (id, name) VALUES (${ORG}, 'T-09 Test Org')`.execute(
          trx,
        );
        await sql`INSERT INTO channels (id, organization_id, type, phone_e164, display_name, status)
                  VALUES (${CHANNEL}, ${ORG}, 'cloud_api', '+15555550990', 'T-09', 'test')`.execute(
          trx,
        );
        await sql`INSERT INTO contacts (id, organization_id, wa_id, phone_e164) VALUES
                  (${CONTACT_1}, ${ORG}, '15555550991', '+15555550991'),
                  (${CONTACT_2}, ${ORG}, '15555550992', '+15555550992')`.execute(trx);
        await sql`INSERT INTO chats (id, organization_id, channel_id, contact_id) VALUES
                  (${CHAT_1}, ${ORG}, ${CHANNEL}, ${CONTACT_1}),
                  (${CHAT_2}, ${ORG}, ${CHANNEL}, ${CONTACT_2})`.execute(trx);
        await fn(trx);
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
  }

  const claim = (trx: Transaction<unknown>) =>
    claimDueFieldSyncJobsQuery({ limit: 20, leaseSeconds: LEASE_SECONDS })
      .execute(trx)
      .then((r) => r.rows);

  it("A claim eder, lease dolar, B devralır; eski sahip hiçbir durum yazamaz", async () => {
    await inRolledBackTx(async (trx) => {
      await sql`INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status, next_attempt_at)
                VALUES (${ORG}, ${CHAT_1}, 'write_fields', 'pending', now() - interval '1 minute')`.execute(
        trx,
      );

      const [a] = await claim(trx);
      expect(a?.leaseVersion, "claim: ilk sürüm 1").toBe(1);
      const jobId = a!.id;
      const renew = async (leaseVersion: number) =>
        (await renewFieldSyncLeaseQuery({ id: jobId, leaseVersion }).execute(trx)).rows.length;
      const complete = async (leaseVersion: number, zohoRef: string) =>
        (await completeFieldSyncJobQuery({ id: jobId, leaseVersion, zohoRef }).execute(trx)).rows
          .length;
      const reschedule = async (leaseVersion: number) =>
        (
          await rescheduleFieldSyncJobQuery({
            id: jobId,
            leaseVersion,
            attempts: 1,
            nextAttemptAt: new Date(),
            lastError: "http_503",
          }).execute(trx)
        ).rows.length;
      const kill = async (leaseVersion: number) =>
        (
          await killFieldSyncJobQuery({
            id: jobId,
            leaseVersion,
            attempts: 5,
            lastError: "network",
          }).execute(trx)
        ).rows.length;
      const state = async () =>
        (
          await sql<{ status: string; zohoRef: string | null }>`
            SELECT status, zoho_ref AS "zohoRef" FROM zoho_sync_jobs WHERE id = ${jobId}`.execute(
            trx,
          )
        ).rows[0]!;

      expect(await renew(1), "A lease yeniler").toBe(1);

      await sql`UPDATE zoho_sync_jobs SET updated_at = now() - interval '1 hour'`.execute(trx); // A'nın lease'i doldu
      const [b] = await claim(trx);
      expect(b?.id).toBe(jobId);
      expect(b?.leaseVersion, "devralma: B sürüm 2 alır").toBe(2);

      expect(await renew(1), "A eski sürümle yenileyemez").toBe(0);
      // B hâlâ 'running' iken status kontrolü tek başına koruyamaz; yalnızca sürüm korur.
      expect(await complete(1, "A-REF"), "B çalışırken A done yazamaz").toBe(0);
      expect(await reschedule(1), "B çalışırken A pending yazamaz").toBe(0);
      expect(await kill(1), "B çalışırken A dead yazamaz").toBe(0);
      expect((await state()).status, "B çalışırken durum running kaldı").toBe("running");

      expect(await complete(2, "B-REF"), "B sonucunu yazar").toBe(1);
      expect(await complete(1, "A-REF"), "A done yazamaz").toBe(0);
      expect(await reschedule(1), "A pending yazamaz").toBe(0);
      expect(await kill(1), "A dead yazamaz").toBe(0);
      expect(await state(), "son durum B'nin sonucu: eski sahip ezemedi").toEqual({
        status: "done",
        zohoRef: "B-REF",
      });
      expect(await renew(2), "bitmiş işte (done) yenileme yok").toBe(0);
    });
  });

  it("aynı sohbetin işleri sıralı alınır; canlı lease varken sonraki iş alınmaz, başka sohbet engellenmez", async () => {
    await inRolledBackTx(async (trx) => {
      await sql`INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status, next_attempt_at, created_at) VALUES
        (${ORG}, ${CHAT_1}, 'write_fields', 'pending', now() - interval '2 minute', now() - interval '3 minute'),
        (${ORG}, ${CHAT_1}, 'write_fields', 'pending', now() - interval '1 minute', now() - interval '2 minute'),
        (${ORG}, ${CHAT_2}, 'write_fields', 'pending', now() - interval '1 minute', now() - interval '2 minute')`.execute(
        trx,
      );
      expect(
        (await claim(trx)).length,
        "aynı sohbetin yalnızca en eski işi + başka sohbetin işi alınır",
      ).toBe(2);
      expect(
        (await claim(trx)).length,
        "canlı lease varken aynı sohbetin sonraki işi alınmaz",
      ).toBe(0);
    });
  });
});
