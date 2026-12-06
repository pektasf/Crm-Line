import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { claimDueFieldSyncJobsQuery } from "./sql.js";

/**
 * T-07: gerçek eşzamanlı claim yarışı (birden çok bağlantı, aynı anda).
 *
 * Yalnızca IZGI_TEST_DATABASE_URL tanımlıysa çalışır; yoksa atlanır (varsayılan
 * `vitest run` ve CI etkilenmez). Veritabanı atılabilir, yerel, adı izgi_*_test olan ve 0001-0004 uygulanmış olmalı (migration'ı bu test uygulamaz).
 * Tüm veri sahtedir; test kendi satırlarını sonunda siler.
 */
const url = process.env.IZGI_TEST_DATABASE_URL;

function assertSafeTarget(value: string): void {
  const parsed = new URL(value);
  const local = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  // Dar ad kalıbı: yalnızca izgi_<ad>_test (ör. izgi_t07_test); "test" içeren her ad kabul edilmez.
  const name = parsed.pathname.replace(/^\//, "");
  if (!local || !/^izgi_[a-z0-9_]*_test$/.test(name)) {
    throw new Error(
      "IZGI_TEST_DATABASE_URL yerel ve adı izgi_*_test kalıbında bir veritabanı olmalı.",
    );
  }
}

const WORKERS = 8;
const ROUNDS = 15;
const LEASE_SECONDS = 600;
const ORG = "00000000-0000-4000-8000-0000000007a1";
const CHANNEL = "00000000-0000-4000-8000-0000000007c1";

describe.skipIf(!url)("T-07: eşzamanlı claim (gerçek PostgreSQL)", () => {
  let db: Kysely<unknown>;

  beforeAll(async () => {
    assertSafeTarget(url!);
    db = new Kysely<unknown>({
      dialect: new PostgresDialect({
        pool: new pg.Pool({ connectionString: url, max: WORKERS + 2 }),
      }),
    });
    // İkinci koruma: veritabanında bu testin kuruluşu dışında veri varsa durur (silme yalnızca bu testin sabit kimliğiyle sınırlıdır).
    const foreign = await sql<{ n: number }>`
      SELECT count(*)::int AS n FROM organizations WHERE id <> ${ORG}`.execute(db);
    if (foreign.rows[0]!.n > 0) {
      throw new Error("Test veritabanı boş değil (başka kuruluş var); güvenlik için durduruldu.");
    }
    await cleanup();
    await sql`INSERT INTO organizations (id, name) VALUES (${ORG}, 'T-07 Test Org')`.execute(db);
    await sql`INSERT INTO channels (id, organization_id, type, phone_e164, display_name, status)
              VALUES (${CHANNEL}, ${ORG}, 'cloud_api', '+15555550701', 'T-07', 'test')`.execute(db);
  });

  afterAll(async () => {
    if (db) {
      await cleanup();
      await db.destroy();
    }
  });

  async function cleanup(): Promise<void> {
    await sql`DELETE FROM zoho_sync_jobs WHERE organization_id = ${ORG}`.execute(db);
    await sql`DELETE FROM chats WHERE organization_id = ${ORG}`.execute(db);
    await sql`DELETE FROM contacts WHERE organization_id = ${ORG}`.execute(db);
    await sql`DELETE FROM channels WHERE organization_id = ${ORG}`.execute(db);
    await sql`DELETE FROM organizations WHERE id = ${ORG}`.execute(db);
  }

  /** n sohbet; her sohbete jobsPerChat vadesi gelmiş write_fields işi (sahte). */
  async function seed(chatCount: number, jobsPerChat: number): Promise<void> {
    await sql`DELETE FROM zoho_sync_jobs WHERE organization_id = ${ORG}`.execute(db);
    await sql`DELETE FROM chats WHERE organization_id = ${ORG}`.execute(db);
    await sql`DELETE FROM contacts WHERE organization_id = ${ORG}`.execute(db);
    await sql`
      INSERT INTO contacts (organization_id, wa_id, phone_e164)
      SELECT ${ORG}, '1555555' || lpad(g::text, 4, '0'), '+1555555' || lpad(g::text, 4, '0')
      FROM generate_series(1, ${chatCount}) g`.execute(db);
    await sql`
      INSERT INTO chats (organization_id, channel_id, contact_id)
      SELECT ${ORG}, ${CHANNEL}, id FROM contacts WHERE organization_id = ${ORG}`.execute(db);
    await sql`
      INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status, created_at, next_attempt_at)
      SELECT ${ORG}, c.id, 'write_fields', 'pending',
             now() - interval '2 hours' + (n * interval '1 second'),
             now() - interval '1 hour'
      FROM chats c CROSS JOIN generate_series(1, ${jobsPerChat}) n
      WHERE c.organization_id = ${ORG}`.execute(db);
  }

  /**
   * Aynı anda WORKERS bağlantıdan claim. Önce her worker kendi bağlantısını alır ve
   * bariyerde bekler; hepsi hazır olunca sorgular birlikte salınır.
   */
  async function raceClaims(limit: number) {
    let ready = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const results = await Promise.all(
      Array.from({ length: WORKERS }, () =>
        db.connection().execute(async (conn) => {
          ready += 1;
          if (ready === WORKERS) release();
          await gate;
          const res = await claimDueFieldSyncJobsQuery({
            limit,
            leaseSeconds: LEASE_SECONDS,
          }).execute(conn);
          return res.rows;
        }),
      ),
    );
    return results.flat();
  }

  it("farklı sohbetlerin işleri: her iş yalnızca bir worker'a gider (kayıp 0, çift 0)", async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      await seed(40, 1);
      const claimed = await raceClaims(10);
      const ids = claimed.map((r) => r.id);
      expect(new Set(ids).size, `tur ${round}: çift claim`).toBe(ids.length);
      // 8 worker × limit 10 ≥ 40: hepsi alınabilir; kaçan iş SKIP LOCKED'dan olabilir,
      // ama alınanlar tekil olmalı ve alınmayan iş pending kalmalı (kaybolmamalı).
      const remaining = await sql<{ n: number }>`
        SELECT count(*)::int AS n FROM zoho_sync_jobs
        WHERE organization_id = ${ORG} AND status = 'pending'`.execute(db);
      expect(ids.length + remaining.rows[0]!.n, `tur ${round}: kayıp`).toBe(40);
      expect(claimed.every((r) => r.leaseVersion === 1)).toBe(true);
    }
  });

  it("aynı sohbetin birden çok işi: aynı anda en fazla bir iş çalışır, sıra korunur", async () => {
    for (let round = 0; round < ROUNDS; round += 1) {
      await seed(1, 5);
      const claimed = await raceClaims(10);
      expect(claimed.length, `tur ${round}: aynı sohbetten >1 iş`).toBeLessThanOrEqual(1);
      const running = await sql<{ n: number }>`
        SELECT count(*)::int AS n FROM zoho_sync_jobs
        WHERE organization_id = ${ORG} AND status = 'running'`.execute(db);
      expect(running.rows[0]!.n, `tur ${round}: running sayısı`).toBeLessThanOrEqual(1);
      if (claimed.length === 1) {
        // Alınan iş sohbetin en eskisi olmalı.
        const oldest = await sql<{ id: string }>`
          SELECT id FROM zoho_sync_jobs WHERE organization_id = ${ORG}
          ORDER BY created_at, id LIMIT 1`.execute(db);
        expect(claimed[0]!.id).toBe(oldest.rows[0]!.id);
      }
    }
  });
});
