import { Queue, Worker } from "bullmq";
import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

import { readMediaConfig, readWorkerConfig, readZohoNoteConfig } from "./config.js";
import {
  createEventQueue,
  handleMetaEventJob,
  WEBHOOK_QUEUE_NAME,
  type MetaEventJobData,
} from "./job.js";
import { prepareEventMedia, transferMedia } from "./media.js";
import { createMetaMediaClient } from "./meta-media-client.js";
import { startPeriodic } from "./periodic.js";
import { processWebhookEvent } from "./process-event.js";
import { createS3Client, createS3Storage } from "./s3-storage.js";
import { createNoteJobStore, createWorkerStore } from "./store.js";
import { startSweeper } from "./sweeper.js";
import { createZohoNotesApi } from "./zoho-client.js";
import { runNoteJobs } from "./zoho-note.js";

/**
 * Yalnızca kimlik, durum ve sayılar loglanır. Hata mesajı loglanmaz:
 * PostgreSQL hata ayrıntısı (ör. "Key (wa_id)=(...)") kişisel veri taşıyabilir.
 */
function log(level: "info" | "error", msg: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ level, time: new Date().toISOString(), msg, ...fields });
  (level === "error" ? process.stderr : process.stdout).write(`${line}\n`);
}

function errorFields(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { errName: typeof error };
  const code = (error as { code?: unknown }).code;
  return { errName: error.name, ...(typeof code === "string" ? { errCode: code } : {}) };
}

const config = readWorkerConfig();
const mediaConfig = readMediaConfig();
const zohoConfig = readZohoNoteConfig();

const db = new Kysely<unknown>({
  dialect: new PostgresDialect({
    pool: new pg.Pool({ connectionString: config.databaseUrl, application_name: "izgi-worker" }),
  }),
});
const store = createWorkerStore(db);

const meta = createMetaMediaClient({
  apiBase: mediaConfig.metaApiBase,
  accessToken: mediaConfig.metaAccessToken,
  maxBytes: mediaConfig.maxBytes,
  downloadHosts: mediaConfig.metaDownloadHosts,
});
const s3 = createS3Client(mediaConfig.s3);
const storage = createS3Storage({
  client: s3,
  bucket: mediaConfig.s3.bucket,
  serverSideEncryption: mediaConfig.s3.serverSideEncryption,
});

/** Medya transaction'dan önce S3'e aktarılır, sonra olay tek transaction'da işlenir (ADR-005). */
async function processWithMedia(id: string) {
  const media = await prepareEventMedia(store, (ref) => transferMedia({ meta, storage }, ref), id);
  return processWebhookEvent(store, id, media);
}
const connection = { url: config.redisUrl };

const bullQueue = new Queue<MetaEventJobData>(WEBHOOK_QUEUE_NAME, { connection });
const queue = createEventQueue(bullQueue);

const worker = new Worker<MetaEventJobData>(
  WEBHOOK_QUEUE_NAME,
  (job) =>
    handleMetaEventJob(job, {
      process: processWithMedia,
      markFailed: (id) => store.markFailed(id),
    }),
  { connection, concurrency: config.concurrency },
);

worker.on("completed", (job, outcome) => {
  log("info", "Olay işlendi.", { jobId: job.id, outcome });
});
worker.on("failed", (job, error) => {
  log("error", "Olay işlenemedi.", {
    jobId: job?.id,
    attemptsMade: job?.attemptsMade,
    ...errorFields(error),
  });
});
worker.on("error", (error) => log("error", "Worker hatası.", errorFields(error)));

const sweeper = startSweeper({
  store,
  queue,
  intervalMs: config.sweepIntervalMs,
  graceSeconds: config.sweepGraceSeconds,
  batchSize: config.sweepBatchSize,
  onResult: (result) => {
    if (result.found > 0) log("info", "Süpürücü turu.", { ...result });
  },
  onError: (error) => log("error", "Süpürücü turu başarısız.", errorFields(error)),
});

const zoho = createZohoNotesApi({
  apiBase: zohoConfig.apiBase,
  getAccessToken: async () => zohoConfig.accessToken,
});
const noteJobs = startPeriodic(
  () =>
    runNoteJobs({
      store: createNoteJobStore(db),
      zoho,
      now: () => new Date(),
      batchSize: zohoConfig.batchSize,
      leaseSeconds: zohoConfig.leaseSeconds,
      maxAttempts: zohoConfig.maxAttempts,
      backoff: { baseMs: zohoConfig.backoffBaseMs, maxMs: zohoConfig.backoffMaxMs },
      noTargetRetryMs: zohoConfig.noTargetRetryMs,
    }),
  {
    intervalMs: zohoConfig.pollIntervalMs,
    onResult: (result) => {
      if (result.claimed > 0) log("info", "Zoho not turu.", { ...result });
    },
    onError: (error) => log("error", "Zoho not turu başarısız.", errorFields(error)),
  },
);

async function shutdown(): Promise<void> {
  await noteJobs.stop();
  await sweeper.stop();
  await worker.close();
  await bullQueue.close();
  await db.destroy();
  s3.destroy();
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    shutdown().then(
      () => process.exit(0),
      () => process.exit(1),
    );
  });
}

log("info", "Worker başladı.", { queue: WEBHOOK_QUEUE_NAME, concurrency: config.concurrency });
