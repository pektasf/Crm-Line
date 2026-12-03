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

function bool(env: NodeJS.ProcessEnv, key: string, fallback: boolean): boolean {
  const raw = env[key]?.trim();
  if (!raw) return fallback;
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw new Error(`${key} true veya false olmalı.`);
}

/** Token taşıyan dış API tabanı yalnızca https olabilir. */
function httpsUrl(env: NodeJS.ProcessEnv, key: string): string {
  const value = required(env, key);
  if (!value.startsWith("https://")) throw new Error(`${key} https ile başlamalı.`);
  return value;
}

/** Virgülle ayrılmış host listesi: "host" veya "*.alanadi"; şema/yol/port yok. */
function hostList(env: NodeJS.ProcessEnv, key: string): string[] {
  const hosts = required(env, key)
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter((h) => h.length > 0);
  const valid = /^(\*\.)?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
  if (hosts.length === 0 || !hosts.every((h) => valid.test(h))) {
    throw new Error(`${key} geçerli host listesi olmalı (ör. cdn.example.test,*.example.test).`);
  }
  return hosts;
}

export interface MediaConfig {
  /** [DOĞRULANACAK] Graph API tabanı ve sürümü; varsayılan yok. */
  metaApiBase: string;
  metaAccessToken: string;
  /** [DOĞRULANACAK] Token'ın gidebileceği indirme hostları; varsayılan yok. */
  metaDownloadHosts: string[];
  maxBytes: number;
  s3: {
    endpoint: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucket: string;
    forcePathStyle: boolean;
    serverSideEncryption: boolean;
  };
}

/** Medya aktarımı (ADR-005): Meta Cloud API → S3/MinIO. */
export function readMediaConfig(env: NodeJS.ProcessEnv = process.env): MediaConfig {
  return {
    metaApiBase: httpsUrl(env, "META_GRAPH_API_BASE"),
    metaAccessToken: required(env, "META_ACCESS_TOKEN"),
    metaDownloadHosts: hostList(env, "META_MEDIA_DOWNLOAD_HOSTS"),
    maxBytes: positiveInt(env, "MEDIA_MAX_BYTES", 104_857_600),
    s3: {
      endpoint: required(env, "S3_ENDPOINT"),
      // MinIO bölgeyi yok sayar; SDK bir değer ister.
      region: env.S3_REGION?.trim() || "us-east-1",
      accessKeyId: required(env, "S3_ACCESS_KEY"),
      secretAccessKey: required(env, "S3_SECRET_KEY"),
      bucket: required(env, "S3_BUCKET"),
      forcePathStyle: bool(env, "S3_FORCE_PATH_STYLE", true),
      serverSideEncryption: bool(env, "S3_SSE", false),
    },
  };
}

export interface ZohoNoteConfig {
  /** [DOĞRULANACAK] Zoho CRM API tabanı (EU/TR veri merkezi, K9). */
  apiBase: string;
  /** [AÇIK] OAuth yenileme akışı yok; statik erişim token'ı. */
  accessToken: string;
  pollIntervalMs: number;
  batchSize: number;
  maxAttempts: number;
  backoffBaseMs: number;
  backoffMaxMs: number;
  leaseSeconds: number;
  noTargetRetryMs: number;
}

/** Zoho 30 dk özet not işleyicisi (K5, ADR-005). */
export function readZohoNoteConfig(env: NodeJS.ProcessEnv = process.env): ZohoNoteConfig {
  return {
    apiBase: httpsUrl(env, "ZOHO_API_BASE"),
    accessToken: required(env, "ZOHO_ACCESS_TOKEN"),
    pollIntervalMs: positiveInt(env, "ZOHO_POLL_INTERVAL_MS", 60_000),
    batchSize: positiveInt(env, "ZOHO_BATCH_SIZE", 20),
    maxAttempts: positiveInt(env, "ZOHO_MAX_ATTEMPTS", 8),
    backoffBaseMs: positiveInt(env, "ZOHO_BACKOFF_BASE_MS", 60_000),
    backoffMaxMs: positiveInt(env, "ZOHO_BACKOFF_MAX_MS", 3_600_000),
    leaseSeconds: positiveInt(env, "ZOHO_LEASE_SECONDS", 600),
    noTargetRetryMs: positiveInt(env, "ZOHO_NO_TARGET_RETRY_MS", 1_800_000),
  };
}
