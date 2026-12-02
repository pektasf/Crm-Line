import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import { afterAll, describe, expect, it } from "vitest";

import { buildInsertMetaEventQuery } from "./store.js";

// Bağlantı açılmaz; yalnızca SQL derlenir.
const db = new Kysely<unknown>({
  dialect: new PostgresDialect({
    pool: new pg.Pool({ connectionString: "postgres://test:test@127.0.0.1:5432/izgi_test" }),
  }),
});

afterAll(async () => {
  await db.destroy();
});

describe("buildInsertMetaEventQuery", () => {
  it("ham gövdeyi tek parametre olarak jsonb'ye yazar, sabit alanları ayarlar", () => {
    const raw = '{"object":"whatsapp_business_account","entry":[]}';
    const compiled = buildInsertMetaEventQuery(raw).compile(db);

    expect(compiled.parameters).toEqual([raw]);
    expect(compiled.sql.replace(/\s+/g, " ").trim()).toBe(
      "INSERT INTO webhook_events (source, payload, signature_valid, status) " +
        "VALUES ('meta', $1::jsonb, true, 'received') RETURNING id",
    );
  });

  it("yükü SQL metnine gömmez", () => {
    const raw = JSON.stringify({ x: "'); DROP TABLE messages; --" });
    const compiled = buildInsertMetaEventQuery(raw).compile(db);
    expect(compiled.sql).not.toContain("DROP");
    expect(compiled.parameters).toEqual([raw]);
  });
});
