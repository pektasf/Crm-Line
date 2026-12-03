import type { EventQueue } from "./job.js";
import { startPeriodic, type PeriodicOptions } from "./periodic.js";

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

export interface SweeperOptions extends SweeperDeps, PeriodicOptions<SweepResult> {}

/** Hemen ve sonra her turun bitiminden `intervalMs` sonra çalışır; turlar üst üste binmez. */
export function startSweeper(options: SweeperOptions): { stop(): Promise<void> } {
  return startPeriodic(() => sweepReceivedEvents(options), options);
}
