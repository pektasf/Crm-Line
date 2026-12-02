import type { JobsOptions } from "bullmq";

export const WEBHOOK_QUEUE_NAME = "webhook-events";
export const META_EVENT_JOB = "meta-event";

export interface MetaEventJobData {
  webhookEventId: string;
}

export interface WebhookQueue {
  enqueueMetaEvent(webhookEventId: string): Promise<void>;
}

/** BullMQ `Queue`'nun burada kullanılan kısmı (testte sahtelenir). */
export interface JobAdder {
  add(name: string, data: MetaEventJobData, opts?: JobsOptions): Promise<unknown>;
}

/**
 * Kuyruğa yalnızca `webhook_events.id` yazılır; ham yük ve hasta verisi
 * Redis'e gitmez. Redis kaynak değildir: kuyruğa atılamayan olay
 * PostgreSQL'de `status='received'` olarak kalır ve yeniden kuyruğa alınabilir.
 * jobId = olay kimliği, aynı olayın iki kez kuyruğa girmesini önler.
 */
export function createWebhookQueue(queue: JobAdder): WebhookQueue {
  return {
    async enqueueMetaEvent(webhookEventId) {
      await queue.add(
        META_EVENT_JOB,
        { webhookEventId },
        {
          jobId: webhookEventId,
          attempts: 5,
          backoff: { type: "exponential", delay: 1000 },
          removeOnComplete: true,
          removeOnFail: 1000,
        },
      );
    },
  };
}
