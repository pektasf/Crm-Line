import type { PoolConfig } from "pg";

export interface DatabaseConfig {
  /** postgres://kullanici:parola@host:port/veritabani */
  connectionString: string;
  /** Havuzdaki en fazla bağlantı sayısı. */
  maxConnections: number;
  /** Uygulama adı; pg_stat_activity içinde görünür. */
  applicationName: string;
}

const DEFAULT_MAX_CONNECTIONS = 10;
const DEFAULT_APPLICATION_NAME = "izgi";

/**
 * Ortam değişkenlerinden bağlantı ayarlarını okur ve doğrular.
 * Gizli değer içeren bağlantı dizesi hata mesajlarına yazılmaz.
 */
export function readDatabaseConfig(env: NodeJS.ProcessEnv = process.env): DatabaseConfig {
  const connectionString = env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL tanımlı değil.");
  }

  let protocol: string;
  try {
    protocol = new URL(connectionString).protocol;
  } catch {
    throw new Error("DATABASE_URL geçerli bir URL değil.");
  }
  if (protocol !== "postgres:" && protocol !== "postgresql:") {
    throw new Error("DATABASE_URL postgres:// veya postgresql:// ile başlamalı.");
  }

  const rawMax = env.DATABASE_POOL_MAX?.trim();
  const maxConnections = rawMax ? Number(rawMax) : DEFAULT_MAX_CONNECTIONS;
  if (!Number.isInteger(maxConnections) || maxConnections < 1) {
    throw new Error("DATABASE_POOL_MAX pozitif bir tam sayı olmalı.");
  }

  return {
    connectionString,
    maxConnections,
    applicationName: env.DATABASE_APPLICATION_NAME?.trim() || DEFAULT_APPLICATION_NAME,
  };
}

export function toPoolConfig(config: DatabaseConfig): PoolConfig {
  return {
    connectionString: config.connectionString,
    max: config.maxConnections,
    application_name: config.applicationName,
  };
}
