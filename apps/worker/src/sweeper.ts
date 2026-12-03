import type { EventQueue } from "./job.js";

export interface StaleEventFinder {
  findStaleReceived(input: { graceSeconds: number; limit: number }): Promise<string[]>;
}

export interface SweeperDeps {
  store: StaleEventFinder;
  queue: EventQueue;
  /** Webhook'un kendi kuyruğa atmasına zaman tanımak için bekleme (sn). */
  graceSeconds: number;
  batchSize: number;
}

export interface SweepResult {
  found: number;
  enqueued: number;
  failed: number;
}

/**
 * Outbox süpürücüsü (rapor 21.2): PostgreSQL kaynaktır. 'received' kalmış
 * olaylar jobId = id ile yeniden kuyruğa alınır; kuyrukta zaten bekleyen veya
 * çalışan iş varsa BullMQ eklemez, işleyici de idempotenttir.
 */
export async function sweepReceivedEvents(deps: SweeperDeps): Promise<SweepResult> {
  const ids = await deps.store.findStaleReceived({
    graceSeconds: deps.graceSeconds,
    limit: deps.batchSize,
  });
  let enqueued = 0;
  for (const id of ids) {
    try {
      await deps.queue.enqueueMetaEvent(id);
      enqueued++;
    } catch {
      // Sonraki turda yeniden denenir.
    }
  }
  return { found: ids.length, enqueued, failed: ids.length - enqueued };
}

export interface SweeperOptions extends SweeperDeps {
  intervalMs: number;
  onResult?: (result: SweepResult) => void;
  onError?: (error: unknown) => void;
}

/** Hemen ve sonra her turun bitiminden `intervalMs` sonra çalışır; turlar üst üste binmez. */
export function startSweeper(options: SweeperOptions): { stop(): Promise<void> } {
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> = Promise.resolve();

  const tick = () => {
    running = sweepReceivedEvents(options)
      .then(
        (result) => options.onResult?.(result),
        (error: unknown) => options.onError?.(error),
      )
      .finally(() => {
        if (!stopped) timer = setTimeout(tick, options.intervalMs);
      });
  };
  timer = setTimeout(tick, 0);

  return {
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await running;
    },
  };
}
