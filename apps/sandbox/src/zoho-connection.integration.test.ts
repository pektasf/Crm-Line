import { randomBytes } from "node:crypto";

import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createAuthStore } from "./auth-store.js";
import { decryptContent, encryptContent } from "./crypto.js";
import { ORG_ID } from "./store.js";
import { createZohoConnectionStore, MAX_OPEN_STATES } from "./zoho-connection-store.js";

/*
 * Atılabilir yerel DB: 0001-0006 uygulanmış olmalı (0006 insan onayıyla uygulanır).
 * Yalnızca IZGI_SANDBOX_TEST_DATABASE_URL verilirse koşar.
 */
const url = process.env.IZGI_SANDBOX_TEST_DATABASE_URL;
const safe = /^postgres:\/\/[^?#\s]+@127\.0\.0\.1:\d+\/izgi_sandbox_test$/;

describe.skipIf(!url)("Zoho bağlantı deposu (gerçek PostgreSQL)", () => {
  let db: Kysely<unknown>;
  const key = randomBytes(32);
  const tag = `${Date.now()}`;
  let adminId = "";
  let agentId = "";

  beforeAll(async () => {
    if (!safe.test(url!)) throw new Error("Yalnızca yerel izgi_sandbox_test veritabanı.");
    db = new Kysely({
      dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url }) }),
    });
    const present = await sql<{
      t: string | null;
    }>`SELECT to_regclass('zoho_connection')::text AS t`.execute(db);
    if (!present.rows[0]?.t) throw new Error("0006 uygulanmamış (zoho_connection yok).");
    await sql`INSERT INTO organizations (id, name) VALUES (${ORG_ID}, 'Sandbox') ON CONFLICT DO NOTHING`.execute(
      db,
    );
    const auth = createAuthStore(db);
    const mk = (who: string, role: "admin" | "agent") =>
      auth.createUser({
        email: `${who}-${tag}@example.invalid`,
        name: `Sahte ${who}`,
        role,
        passwordHash: "x:y",
      });
    adminId = (await mk("yonetici", "admin"))!;
    agentId = (await mk("danisman", "agent"))!;
    await sql`DELETE FROM zoho_connection WHERE organization_id = ${ORG_ID}`.execute(db);
  });
  afterAll(() => db?.destroy());

  it("state yalnız bir kez tüketilir; süresi dolan tüketilemez", async () => {
    const store = createZohoConnectionStore(db);
    await store.createState(`h1-${tag}`, adminId, 600);
    expect(await store.consumeState(`h1-${tag}`)).toBe(adminId);
    expect(await store.consumeState(`h1-${tag}`)).toBeNull();
    await store.createState(`h2-${tag}`, adminId, -1);
    expect(await store.consumeState(`h2-${tag}`)).toBeNull();
    expect(await store.consumeState(`yok-${tag}`)).toBeNull();
  });

  it("kişi başına açık durum kaydı üst sınırı aşılmaz; en eski silinir, en yeni geçerli kalır", async () => {
    const store = createZohoConnectionStore(db);
    const total = MAX_OPEN_STATES + 3;
    for (let i = 0; i < total; i++) {
      await store.createState(`s${String(i).padStart(2, "0")}-${tag}`, agentId, 600);
    }
    const { rows } = await sql<{ n: number }>`
      SELECT count(*)::int AS n FROM zoho_oauth_states
      WHERE user_id = ${agentId} AND used_at IS NULL`.execute(db);
    expect(rows[0]?.n).toBe(MAX_OPEN_STATES);
    expect(await store.consumeState(`s00-${tag}`)).toBeNull();
    expect(await store.consumeState(`s${String(total - 1).padStart(2, "0")}-${tag}`)).toBe(agentId);
  });

  it("eşzamanlı iki tüketimden yalnız biri kazanır", async () => {
    const store = createZohoConnectionStore(db);
    await store.createState(`h3-${tag}`, adminId, 600);
    const results = await Promise.all([
      store.consumeState(`h3-${tag}`),
      store.consumeState(`h3-${tag}`),
    ]);
    expect(results.filter((r) => r === adminId)).toHaveLength(1);
  });

  it("yönetici denetimi: danışman ve bilinmeyen kullanıcı yönetici değildir", async () => {
    const store = createZohoConnectionStore(db);
    expect(await store.isAdmin(adminId)).toBe(true);
    expect(await store.isAdmin(agentId)).toBe(false);
    expect(await store.isAdmin("00000000-0000-4000-8000-000000000000")).toBe(false);
  });

  it("bağlantı yaz, değiştir, hata işle, sil; belirteç şifreli kalır", async () => {
    const store = createZohoConnectionStore(db);
    expect(await store.get()).toBeNull();
    const base = {
      accountsBase: "https://accounts.zoho.eu",
      apiBase: "https://www.zohoapis.eu/crm/v8",
      scopes: "ZohoCRM.modules.ALL",
      connectedBy: adminId,
    };
    await store.save({ ...base, refreshTokenEnc: encryptContent("sahte-bir", key) });
    await store.setError("oauth_invalid_code");
    expect(await store.get()).toMatchObject({
      lastError: "oauth_invalid_code",
      connectedByName: "Sahte yonetici",
    });

    // Yeniden bağlanınca tek satır kalır, son hata temizlenir.
    await store.save({ ...base, refreshTokenEnc: encryptContent("sahte-iki", key) });
    const row = (await store.get())!;
    expect(row.lastError).toBeNull();
    expect(row.refreshTokenEnc).not.toContain("sahte-iki");
    expect(decryptContent(row.refreshTokenEnc, key)).toBe("sahte-iki");
    const count = await sql<{ n: string }>`SELECT count(*)::text AS n FROM zoho_connection
      WHERE organization_id = ${ORG_ID}`.execute(db);
    expect(count.rows[0]!.n).toBe("1");

    expect(await store.remove()).toBe(true);
    expect(await store.remove()).toBe(false);
    expect(await store.get()).toBeNull();
  });
});
