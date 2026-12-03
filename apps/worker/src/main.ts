import { Queue, Worker } from "bullmq";
import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

import { readWorkerConfig } from "./config.js";
import {
  createEventQueue,
  handleMetaEventJob,
  WEBHOOK_QUEUE_NAME,
  type MetaEventJobData,
} from "./job.js";
import { processWebhookEvent } from "./process-event.js";
import { createWorkerStore } from "./store.js";
import { startSweeper } from "./sweeper.js";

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

const db = new Kysely<unknown>({
  dialect: new PostgresDialect({
    pool: new pg.Pool({ connectionString: config.databaseUrl, application_name: "izgi-worker" }),
  }),
});
const store = createWorkerStore(db);
const connection = { url: config.redisUrl };

const bullQueue = new Queue<MetaEventJobData>(WEBHOOK_QUEUE_NAME, { connection });
const queue = createEventQueue(bullQueue);

const worker = new Worker<MetaEventJobData>(
  WEBHOOK_QUEUE_NAME,
  (job) =>
    handleMetaEventJob(job, {
      process: (id) => processWebhookEvent(store, id),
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

async function shutdown(): Promise<void> {
  await sweeper.stop();
  await worker.close();
  await bullQueue.close();
  await db.destroy();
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
