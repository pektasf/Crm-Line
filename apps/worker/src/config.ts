export interface WorkerConfig {
  databaseUrl: string;
  redisUrl: string;
  concurrency: number;
  sweepIntervalMs: number;
  sweepGraceSeconds: number;
  sweepBatchSize: number;
}

function required(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]?.trim();
  // Hata mesajına yalnızca değişken adı yazılır, değer asla.
  if (!value) throw new Error(`${key} tanımlı değil.`);
  return value;
}

function positiveInt(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const raw = env[key]?.trim();
  const value = raw ? Number(raw) : fallback;
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${key} pozitif bir tam sayı olmalı.`);
  }
  return value;
}

/** Ortam değişkenlerinden worker ayarlarını okur ve doğrular. */
export function readWorkerConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  return {
    databaseUrl: required(env, "DATABASE_URL"),
    redisUrl: required(env, "REDIS_URL"),
    concurrency: positiveInt(env, "WORKER_CONCURRENCY", 5),
    sweepIntervalMs: positiveInt(env, "SWEEP_INTERVAL_MS", 30_000),
    sweepGraceSeconds: positiveInt(env, "SWEEP_GRACE_SECONDS", 60),
    sweepBatchSize: positiveInt(env, "SWEEP_BATCH_SIZE", 100),
  };
}
