import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";

/**
 * Gerçek PostgreSQL entegrasyon testleri için ortak güvenlik korumaları (T-07, T-09).
 * Veritabanı atılabilir, yerel, adı izgi_*_test olan ve 0001-0004 uygulanmış olmalıdır
 * (migration'ı testler uygulamaz). Tüm veri sahtedir.
 */
export const testDatabaseUrl = process.env.IZGI_TEST_DATABASE_URL;

export function assertSafeTarget(value: string): void {
  const parsed = new URL(value);
  // `?host=` / `?port=` gibi sorgu parametreleri pg tarafından hostname'in yerine geçer; yasak.
  if (parsed.search !== "") {
    throw new Error("IZGI_TEST_DATABASE_URL sorgu parametresi (?...) içeremez.");
  }
  const local = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  // Dar ad kalıbı: yalnızca izgi_<ad>_test (ör. izgi_t07_test); "test" içeren her ad kabul edilmez.
  const name = parsed.pathname.replace(/^\//, "");
  if (!local || !/^izgi_[a-z0-9_]*_test$/.test(name)) {
    throw new Error(
      "IZGI_TEST_DATABASE_URL yerel ve adı izgi_*_test kalıbında bir veritabanı olmalı.",
    );
  }
}

export function createTestDb(url: string, maxConnections: number): Kysely<unknown> {
  assertSafeTarget(url);
  return new Kysely<unknown>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({ connectionString: url, max: maxConnections }),
    }),
  });
}

/** İkinci koruma: kuruluşlar izin verilenlerden ibaretse devam eder; yoksa durur. */
export async function assertNoForeignOrganizations(
  db: Kysely<unknown>,
  allowedOrgIds: string[],
): Promise<void> {
  const foreign = await sql<{ n: number }>`
    SELECT count(*)::int AS n FROM organizations WHERE id <> ALL(${allowedOrgIds}::uuid[])`.execute(
    db,
  );
  if (foreign.rows[0]!.n > 0) {
    throw new Error("Test veritabanı boş değil (başka kuruluş var); güvenlik için durduruldu.");
  }
}
