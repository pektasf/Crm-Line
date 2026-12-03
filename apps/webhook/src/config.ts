export interface WebhookConfig {
  metaAppSecret: string;
  metaVerifyToken: string;
  databaseUrl: string;
  redisUrl: string;
  host: string;
  port: number;
}

const DEFAULT_HOST = "0.0.0.0";
const DEFAULT_PORT = 3001;

function required(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]?.trim();
  // Hata mesajına yalnızca değişken adı yazılır, değer asla.
  if (!value) throw new Error(`${key} tanımlı değil.`);
  return value;
}

/** Ortam değişkenlerinden webhook servisi ayarlarını okur ve doğrular. */
export function readWebhookConfig(env: NodeJS.ProcessEnv = process.env): WebhookConfig {
  const rawPort = env.WEBHOOK_PORT?.trim();
  const port = rawPort ? Number(rawPort) : DEFAULT_PORT;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("WEBHOOK_PORT 1-65535 arasında bir tam sayı olmalı.");
  }

  return {
    metaAppSecret: required(env, "META_APP_SECRET"),
    metaVerifyToken: required(env, "META_VERIFY_TOKEN"),
    databaseUrl: required(env, "DATABASE_URL"),
    redisUrl: required(env, "REDIS_URL"),
    host: env.WEBHOOK_HOST?.trim() || DEFAULT_HOST,
    port,
  };
}
