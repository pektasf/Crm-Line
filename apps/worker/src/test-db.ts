import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";

/**
 * Gerçek PostgreSQL entegrasyon testleri için ortak güvenlik korumaları (T-07, T-09).
 * Veritabanı atılabilir, yerel, adı izgi_*_test olan ve 0001-0004 uygulanmış olmalıdır
 * (migration'ı testler uygulamaz). Tüm veri sahtedir.
 */
export const testDatabaseUrl = process.env.IZGI_TEST_DATABASE_URL;

/**
 * Yalnızca yerel, atılabilir ve adı izgi_<ad>_test kalıbındaki bir veritabanına izin verir.
 * Port bilerek serbesttir: yerel Docker/SSH'sız Postgres farklı port kullanabilir; koruma
 * port'a değil host ve veritabanı adına dayanır. Sorgu (`?host=`, `?port=`) ve parça (`#`)
 * yasaktır: pg sorgu parametresiyle hostname'i ezebilir.
 */
export function assertSafeTarget(value: string): void {
  const reject = (): never => {
    throw new Error(
      "IZGI_TEST_DATABASE_URL yerel (127.0.0.1/localhost), sorgusuz ve adı izgi_*_test kalıbında bir postgres URL'i olmalı.",
    );
  };
  // new URL baştaki/sondaki boşluğu ve kontrol karakterlerini sessizce temizler; pg ise aynı
  // dizeyi farklı ayrıştırır (ör. başta boşlukla host "base" olur). İki ayrıştırıcının aynı
  // hedefi görmesi için boşluk ve kontrol karakterleri baştan reddedilir.
  if (
    /\s/.test(value) ||
    [...value].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f)
  )
    reject();
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return reject();
  }
  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") reject();
  if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") reject();
  if (parsed.search !== "" || parsed.hash !== "") reject();
  let name: string;
  try {
    name = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  } catch {
    return reject();
  }
  // "izgi_test" ve "izgi__test" reddedilir: araya en az bir boş olmayan parça gerekir.
  if (!/^izgi_[a-z0-9]+(?:_[a-z0-9]+)*_test$/.test(name)) reject();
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
