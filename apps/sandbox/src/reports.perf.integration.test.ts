import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createReportsStore } from "./reports.js";
import { ORG_ID } from "./store.js";

/*
 * Performans ölçümü (ADR-020 test planı): 500 sohbet x 100 sahte mesaj = 50 bin satır, son 30 güne
 * yayılı. Yalnız IZGI_SANDBOX_TEST_DATABASE_URL ve IZGI_SANDBOX_PERF=1 ile koşar. messages
 * append-only olduğundan satırlar silinmez; yalnız atılabilir yerel test DB'sinde çalıştırın.
 * Süreler konsola yazılır (PR notu); eşik 500 ms aşılırsa migration önerisi ayrı ADR/PR'dır.
 */
const url = process.env.IZGI_SANDBOX_TEST_DATABASE_URL;
const safe = /^postgres:\/\/[^?#\s]+@127\.0\.0\.1:\d+\/izgi_sandbox_test$/;

describe.skipIf(!url || process.env.IZGI_SANDBOX_PERF !== "1")("rapor performansı", () => {
  let db: Kysely<unknown>;
  beforeAll(async () => {
    if (!safe.test(url!)) throw new Error("Yalnızca yerel izgi_sandbox_test veritabanı.");
    db = new Kysely({
      dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url }) }),
    });
    const tag = Date.now();
    await sql`INSERT INTO organizations (id, name) VALUES (${ORG_ID}, 'Sandbox') ON CONFLICT DO NOTHING`.execute(
      db,
    );
    await sql`INSERT INTO channels (id, organization_id, type, phone_e164, status)
      VALUES ('00000000-0000-4000-8000-0000000000c1', ${ORG_ID}, 'qr_session', '+10000000001', 'sandbox')
      ON CONFLICT DO NOTHING`.execute(db);
    await sql`INSERT INTO contacts (organization_id, wa_id)
      SELECT ${ORG_ID}, ${`perf-${tag}-`} || g FROM generate_series(1, 500) g`.execute(db);
    await sql`INSERT INTO chats (organization_id, channel_id, contact_id)
      SELECT ${ORG_ID}, '00000000-0000-4000-8000-0000000000c1', c.id FROM contacts c
      WHERE c.wa_id LIKE ${`perf-${tag}-%`}`.execute(db);
    await sql`INSERT INTO messages (organization_id, chat_id, wa_message_id, direction, message_type, sent_at)
      SELECT ${ORG_ID}, ch.id, ${`perf:${tag}:`} || ch.id || ':' || g,
             CASE WHEN g % 2 = 1 THEN 'in' ELSE 'out' END, 'text',
             now() - (g * interval '7 hours') - (random() * interval '1 hour')
      FROM chats ch JOIN contacts c ON c.id = ch.contact_id AND c.wa_id LIKE ${`perf-${tag}-%`}
      CROSS JOIN generate_series(1, 100) g`.execute(db);
  }, 120_000);
  afterAll(() => db?.destroy());

  it("30 gün hacim ve ilk yanıt sorguları ölçülür", async () => {
    const reports = createReportsStore(db);
    const time = async <T>(f: () => Promise<T>) => {
      const t = performance.now();
      const r = await f();
      return [r, Math.round(performance.now() - t)] as const;
    };
    const [vol, volMs] = await time(() => reports.volume(30));
    const [, frMs] = await time(() => reports.firstResponse());
    process.stdout.write(
      `rapor performansı (50 bin mesaj): volume(30)=${volMs} ms, first-response=${frMs} ms`,
    );
    expect(vol.days).toHaveLength(30);
  });
});
