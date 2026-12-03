import { Queue } from "bullmq";
import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";

import { buildApp } from "./app.js";
import { readWebhookConfig } from "./config.js";
import { createWebhookQueue, WEBHOOK_QUEUE_NAME, type MetaEventJobData } from "./queue.js";
import { createWebhookEventStore } from "./store.js";

const config = readWebhookConfig();

const db = new Kysely<unknown>({
  dialect: new PostgresDialect({
    pool: new pg.Pool({ connectionString: config.databaseUrl, application_name: "izgi-webhook" }),
  }),
});
const bullQueue = new Queue<MetaEventJobData>(WEBHOOK_QUEUE_NAME, {
  connection: { url: config.redisUrl },
});

const app = await buildApp(
  {
    config,
    store: createWebhookEventStore(db),
    queue: createWebhookQueue(bullQueue),
  },
  { logger: true },
);

async function shutdown(): Promise<void> {
  await app.close();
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

await app.listen({ host: config.host, port: config.port });
