import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createAuthStore, type AuthStore } from "./auth-store.js";
import { ORG_ID } from "./store.js";

/*
 * O1: yönetici sayısını değiştiren işlemler seri çalışmalı; iki eşzamanlı düşürmede sistemde en az
 * bir aktif yönetici kalır. Atılabilir yerel DB (0001-0006 uygulanmış) gerekir; yalnızca
 * IZGI_SANDBOX_TEST_DATABASE_URL verilirse koşar. Test, DB'deki diğer aktif yöneticileri askıya
 * alır: DB'yi paylaşan dosyalarla paralel koşmayın (--no-file-parallelism). Dosya adı, boş kimlik tablosu bekleyen store.integration
 * testinden SONRA sıralanacak biçimde seçildi.
 */
const url = process.env.IZGI_SANDBOX_TEST_DATABASE_URL;
const safe = /^postgres:\/\/[^?#\s]+@127\.0\.0\.1:\d+\/izgi_sandbox_test$/;

describe.skipIf(!url)("yönetici değişiklikleri serileşir (gerçek PostgreSQL)", () => {
  let db: Kysely<unknown>;
  let store: AuthStore;
  const tag = `${Date.now()}`;

  const activeAdmins = async () =>
    (
      await sql<{ id: string }>`
        SELECT u.id FROM users u
        WHERE u.organization_id = ${ORG_ID} AND u.status = 'active'
          AND EXISTS (SELECT 1 FROM role_assignments a JOIN roles r ON r.id = a.role_id
            WHERE a.user_id = u.id AND a.valid_to IS NULL AND r.code = 'super_admin')`.execute(db)
    ).rows;

  const mk = async (who: string, role: "admin" | "agent") =>
    (await store.createUser({
      email: `${who}-${tag}@example.invalid`,
      name: `Sahte ${who}`,
      role,
      passwordHash: "x:y",
    }))!;

  beforeAll(async () => {
    if (!safe.test(url!)) throw new Error("Yalnızca yerel izgi_sandbox_test veritabanı.");
    db = new Kysely({
      dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url, max: 8 }) }),
    });
    store = createAuthStore(db);
    await sql`INSERT INTO organizations (id, name) VALUES (${ORG_ID}, 'Sandbox') ON CONFLICT DO NOTHING`.execute(
      db,
    );
  });
  afterAll(() => db?.destroy());

  async function freshPair(round: number) {
    // Önceki turun ve başka testlerin yöneticileri askıya alınır; geriye yalnız bu çift kalır.
    await sql`UPDATE users SET status = 'suspended' WHERE id IN (
      SELECT u.id FROM users u WHERE u.organization_id = ${ORG_ID} AND u.status = 'active'
        AND EXISTS (SELECT 1 FROM role_assignments a JOIN roles r ON r.id = a.role_id
          WHERE a.user_id = u.id AND a.valid_to IS NULL AND r.code = 'super_admin'))`.execute(db);
    const a = await mk(`ya${round}`, "admin");
    const b = await mk(`yb${round}`, "admin");
    expect(await activeAdmins()).toHaveLength(2);
    return [a, b] as const;
  }

  it("iki eşzamanlı rol düşürmede en az bir yönetici kalır", async () => {
    for (let round = 0; round < 12; round++) {
      const [a, b] = await freshPair(round);
      const results = await Promise.all([
        store.updateUser(a, { role: "agent" }),
        store.updateUser(b, { role: "agent" }),
      ]);
      expect(results.filter((r) => r === "ok")).toHaveLength(1);
      expect(results).toContain("last_admin");
      expect(await activeAdmins()).toHaveLength(1);
    }
  });

  it("eşzamanlı askıya alma ile rol düşürme karışımında da en az bir yönetici kalır", async () => {
    for (let round = 100; round < 112; round++) {
      const [a, b] = await freshPair(round);
      const results = await Promise.all([
        store.setActive(a, false),
        store.updateUser(b, { role: "agent" }),
      ]);
      expect(results.filter((r) => r === "ok")).toHaveLength(1);
      expect(await activeAdmins()).toHaveLength(1);
    }
  });

  it("iki eşzamanlı askıya almada en az bir yönetici kalır", async () => {
    for (let round = 200; round < 212; round++) {
      const [a, b] = await freshPair(round);
      const results = await Promise.all([store.setActive(a, false), store.setActive(b, false)]);
      expect(results.filter((r) => r === "ok")).toHaveLength(1);
      expect(await activeAdmins()).toHaveLength(1);
    }
  });
});
