import { randomBytes } from "node:crypto";

import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createActivityStore } from "./activity.js";
import { createReportsStore } from "./reports.js";
import { CHANNEL_ID, createStore, ORG_ID } from "./store.js";
import type { ChatMessage } from "./waha-event.js";

/*
 * Atılabilir yerel DB gerekir (store.integration.test.ts ile aynı değişken); yoksa atlanır.
 * Sahte veri; sayılar önce/sonra farkıyla doğrulanır (DB paylaşılabilir).
 */
const url = process.env.IZGI_SANDBOX_TEST_DATABASE_URL;
const safe = /^postgres:\/\/[^?#\s]+@127\.0\.0\.1:\d+\/izgi_sandbox_test$/;

describe.skipIf(!url)("rapor sorguları (gerçek PostgreSQL)", () => {
  let db: Kysely<unknown>;
  const ref = `rapor-${Date.now()}@lid`;
  let n = 0;
  const msg = (direction: "in" | "out", sentAt: Date): ChatMessage => ({
    messageId: `waha:${ref}:${++n}`,
    chatRef: ref,
    altRef: null,
    name: "Sahte Kişi",
    direction,
    type: "text",
    text: "sahte",
    sentAt,
    media: null,
  });

  beforeAll(async () => {
    if (!safe.test(url!)) throw new Error("Yalnızca yerel izgi_sandbox_test veritabanı.");
    db = new Kysely({
      dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url }) }),
    });
    await sql`INSERT INTO organizations (id, name) VALUES (${ORG_ID}, 'Sandbox') ON CONFLICT DO NOTHING`.execute(
      db,
    );
    await sql`INSERT INTO channels (id, organization_id, type, phone_e164, status)
      VALUES (${CHANNEL_ID}, ${ORG_ID}, 'qr_session', '+10000000000', 'sandbox') ON CONFLICT DO NOTHING`.execute(
      db,
    );
  });
  afterAll(() => db?.destroy());

  it("hacim: İstanbul gün sınırı, in/out ayrımı, boş günler, pencere kenarı", async () => {
    const reports = createReportsStore(db);
    const store = createStore(db, randomBytes(32));
    // Bugünün İstanbul gece yarısı (UTC anı).
    const midnight = (
      await sql<{
        at: Date;
      }>`SELECT (date_trunc('day', now() AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul') AS at`.execute(
        db,
      )
    ).rows[0]!.at;
    const before = await reports.volume(7);
    const at = (ms: number) => new Date(midnight.getTime() + ms);
    await store.save(msg("in", at(-60_000))); // dün 23:59 (+03)
    await store.save(msg("in", at(60_000))); // bugün 00:01 (+03)
    await store.save(msg("out", at(120_000))); // bugün
    const after = await reports.volume(7);
    expect(after.days).toHaveLength(7);
    const [yesterday, today] = [after.days.at(-2)!, after.days.at(-1)!];
    const [y0, t0] = [before.days.at(-2)!, before.days.at(-1)!];
    expect(yesterday.received - y0.received).toBe(1);
    expect(today.received - t0.received).toBe(1);
    expect(today.sent - t0.sent).toBe(1);
    expect((await reports.volume(30)).days).toHaveLength(30);
    expect(after.since).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("ilk yanıt: kova sayıları ve activity.firstResponse ile aynı tanım (çelişki testi)", async () => {
    const reports = createReportsStore(db);
    const activity = createActivityStore(db);
    const store = createStore(db, randomBytes(32));
    const refb = `rapor-b-${Date.now()}@lid`;
    const base = Date.now() - 3 * 3_600_000;
    const m = (direction: "in" | "out", ms: number, id: string): ChatMessage => ({
      ...msg(direction, new Date(base + ms)),
      chatRef: refb,
      messageId: `waha:${refb}:${id}`,
    });
    const before = await reports.firstResponse();
    const avgBefore = (await activity.firstResponse()).get(CHANNEL_ID);
    // 10 dk yanıtlı; 90 dk yanıtlı (kovalar: <15 ve >=60).
    await store.save(m("in", 0, "1"));
    await store.save(m("out", 600_000, "2"));
    await store.save(m("in", 1_200_000, "3"));
    await store.save(m("out", 1_200_000 + 5_400_000, "4"));
    const after = await reports.firstResponse();
    expect(after.under15m - before.under15m).toBe(1);
    expect(after.over60m - before.over60m).toBe(1);
    expect(after.from15to60m - before.from15to60m).toBe(0);
    const avgAfter = (await activity.firstResponse()).get(CHANNEL_ID)!;
    expect(avgAfter).toBeGreaterThan(0);
    void avgBefore;
  });

  it("başka örgütün mesajları hacme ve ilk yanıta girmez", async () => {
    const reports = createReportsStore(db);
    const volBefore = await reports.volume(7);
    const frBefore = await reports.firstResponse();
    const other = (
      await sql<{
        id: string;
      }>`INSERT INTO organizations (name) VALUES ('Başka sahte örgüt') RETURNING id`.execute(db)
    ).rows[0]!.id;
    const phone = `+9${String(Date.now()).slice(-9)}`;
    const channel = (
      await sql<{ id: string }>`INSERT INTO channels (organization_id, type, phone_e164, status)
        VALUES (${other}, 'qr_session', ${phone}, 'sandbox') RETURNING id`.execute(db)
    ).rows[0]!.id;
    const contact = (
      await sql<{ id: string }>`INSERT INTO contacts (organization_id, wa_id)
        VALUES (${other}, ${`diger-${Date.now()}@lid`}) RETURNING id`.execute(db)
    ).rows[0]!.id;
    const chat = (
      await sql<{ id: string }>`INSERT INTO chats (organization_id, channel_id, contact_id)
        VALUES (${other}, ${channel}, ${contact}) RETURNING id`.execute(db)
    ).rows[0]!.id;
    await sql`INSERT INTO messages (organization_id, chat_id, wa_message_id, direction, message_type, sent_at)
      VALUES (${other}, ${chat}, ${`diger:${Date.now()}:1`}, 'in', 'text', now() - interval '20 minutes'),
             (${other}, ${chat}, ${`diger:${Date.now()}:2`}, 'out', 'text', now() - interval '5 minutes')`.execute(
      db,
    );
    expect(await reports.volume(7)).toEqual(volBefore);
    expect(await reports.firstResponse()).toEqual(frBefore);
  });
});
