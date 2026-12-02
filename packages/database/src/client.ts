import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

import { toPoolConfig, type DatabaseConfig } from "./config.js";
import type { Database } from "./types.js";

export type Db = Kysely<Database>;

/**
 * Kysely örneği oluşturur. Bağlantı ilk sorguda açılır; havuz `db.destroy()`
 * ile kapatılır. Migration çalıştırmaz (migration'lar insan onayıyla uygulanır).
 */
export function createDb(config: DatabaseConfig): Db {
  const pool = new pg.Pool(toPoolConfig(config));
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
}
