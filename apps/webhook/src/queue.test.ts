import { describe, expect, it, vi } from "vitest";

import { createWebhookQueue, META_EVENT_JOB, WEBHOOK_QUEUE_NAME } from "./queue.js";

const EVENT_ID = "8f0c6a3e-1d2b-4c5d-9e8f-0a1b2c3d4e5f";

describe("createWebhookQueue", () => {
  it("yalnızca olay kimliğini, kimliği jobId yaparak kuyruğa atar", async () => {
    const add = vi.fn().mockResolvedValue({ id: EVENT_ID });
    const queue = createWebhookQueue({ add });

    await queue.enqueueMetaEvent(EVENT_ID);

    expect(add).toHaveBeenCalledOnce();
    const [name, data, opts] = add.mock.calls[0]!;
    expect(name).toBe(META_EVENT_JOB);
    // Redis'e hasta verisi gitmez; kaynak PostgreSQL'deki satırdır.
    expect(data).toEqual({ webhookEventId: EVENT_ID });
    // Sözleşme: apps/worker/src/job.ts (süpürücü aynı seçeneklerle yeniden ekler).
    expect(opts).toEqual({
      jobId: EVENT_ID,
      attempts: 5,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: true,
      removeOnFail: 1000,
    });
  });

  it("kuyruk adı sabittir", () => {
    expect(WEBHOOK_QUEUE_NAME).toBe("webhook-events");
  });
});
