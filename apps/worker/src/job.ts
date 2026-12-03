import { UnrecoverableError, type JobsOptions } from "bullmq";

/*
 * Kuyruk sözleşmesi apps/webhook/src/queue.ts ile aynıdır. apps birbirini
 * import etmez (AGENTS.md); ortak pakete taşınana kadar iki tarafta da
 * sözleşme testi vardır (ADR-004).
 */
export const WEBHOOK_QUEUE_NAME = "webhook-events";
export const META_EVENT_JOB = "meta-event";

export interface MetaEventJobData {
  webhookEventId: string;
}

export const META_EVENT_JOB_OPTIONS = {
  attempts: 5,
  backoff: { type: "exponential", delay: 1000 },
  removeOnComplete: true,
  removeOnFail: 1000,
} as const satisfies JobsOptions;

export interface JobAdder {
  add(name: string, data: MetaEventJobData, opts?: JobsOptions): Promise<unknown>;
}

export interface EventQueue {
  enqueueMetaEvent(webhookEventId: string): Promise<void>;
}

/** jobId = olay kimliği: kuyrukta bekleyen/çalışan aynı olay ikinci kez eklenmez. */
export function createEventQueue(queue: JobAdder): EventQueue {
  return {
    async enqueueMetaEvent(webhookEventId) {
      await queue.add(
        META_EVENT_JOB,
        { webhookEventId },
        { ...META_EVENT_JOB_OPTIONS, jobId: webhookEventId },
      );
    },
  };
}

/** BullMQ `Job`'un burada kullanılan kısmı. */
export interface MetaEventJob {
  data: MetaEventJobData;
  /** Önceki başarısız deneme sayısı (ilk denemede 0). */
  attemptsMade: number;
  opts: { attempts?: number };
}

export interface JobHandlerDeps<T> {
  process(webhookEventId: string): Promise<T>;
  markFailed(webhookEventId: string): Promise<void>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function handleMetaEventJob<T>(
  job: MetaEventJob,
  deps: JobHandlerDeps<T>,
): Promise<T> {
  const id: unknown = job.data?.webhookEventId;
  if (typeof id !== "string" || !UUID.test(id)) {
    throw new UnrecoverableError("Geçersiz webhookEventId.");
  }

  try {
    return await deps.process(id);
  } catch (error) {
    const isLastAttempt = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    if (isLastAttempt) {
      // Olay 'received' kalırsa süpürücü onu sonsuza dek yeniden kuyruğa alır.
      await deps.markFailed(id).catch(() => undefined);
    }
    throw error;
  }
}
