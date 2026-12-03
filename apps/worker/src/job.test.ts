import { UnrecoverableError } from "bullmq";
import { describe, expect, it, vi } from "vitest";

import {
  createEventQueue,
  handleMetaEventJob,
  META_EVENT_JOB,
  WEBHOOK_QUEUE_NAME,
  type MetaEventJob,
} from "./job.js";

const EVENT_ID = "8f0c6a3e-1d2b-4c5d-9e8f-0a1b2c3d4e5f";

function job(overrides: Partial<MetaEventJob> = {}): MetaEventJob {
  return {
    data: { webhookEventId: EVENT_ID },
    attemptsMade: 0,
    opts: { attempts: 5 },
    ...overrides,
  };
}

function deps() {
  return {
    process: vi.fn().mockResolvedValue({ kind: "done", status: "processed" }),
    markFailed: vi.fn().mockResolvedValue(undefined),
  };
}

describe("kuyruk sözleşmesi (apps/webhook ile aynı olmalı)", () => {
  it("kuyruk ve iş adları sabittir", () => {
    expect(WEBHOOK_QUEUE_NAME).toBe("webhook-events");
    expect(META_EVENT_JOB).toBe("meta-event");
  });

  it("yalnızca olay kimliğini, jobId=id ve webhook ile aynı seçeneklerle kuyruğa atar", async () => {
    const add = vi.fn().mockResolvedValue({ id: EVENT_ID });
    await createEventQueue({ add }).enqueueMetaEvent(EVENT_ID);

    expect(add).toHaveBeenCalledExactlyOnceWith(
      META_EVENT_JOB,
      { webhookEventId: EVENT_ID },
      {
        jobId: EVENT_ID,
        attempts: 5,
        backoff: { type: "exponential", delay: 1000 },
        removeOnComplete: true,
        removeOnFail: 1000,
      },
    );
  });
});

describe("handleMetaEventJob", () => {
  it("olay kimliğini işleyiciye verir ve sonucu döner", async () => {
    const d = deps();
    await expect(handleMetaEventJob(job(), d)).resolves.toEqual({
      kind: "done",
      status: "processed",
    });
    expect(d.process).toHaveBeenCalledExactlyOnceWith(EVENT_ID);
  });

  it.each([
    ["uuid değil", "not-a-uuid"],
    ["boş", ""],
    ["sayı", 42],
  ])("geçersiz kimlikte (%s) yeniden denenmeyen hata atar", async (_name, id) => {
    const d = deps();
    await expect(
      handleMetaEventJob(job({ data: { webhookEventId: id as string } }), d),
    ).rejects.toBeInstanceOf(UnrecoverableError);
    expect(d.process).not.toHaveBeenCalled();
  });

  it("ara denemede hata yükselir, olay failed yapılmaz (BullMQ yeniden dener)", async () => {
    const d = deps();
    d.process.mockRejectedValueOnce(new Error("db down"));
    await expect(handleMetaEventJob(job({ attemptsMade: 3 }), d)).rejects.toThrow("db down");
    expect(d.markFailed).not.toHaveBeenCalled();
  });

  it("son denemede hata olursa olayı failed yapar ve hatayı yükseltir", async () => {
    const d = deps();
    d.process.mockRejectedValueOnce(new Error("db down"));
    await expect(handleMetaEventJob(job({ attemptsMade: 4 }), d)).rejects.toThrow("db down");
    expect(d.markFailed).toHaveBeenCalledExactlyOnceWith(EVENT_ID);
  });

  it("failed işaretleme de başarısızsa özgün hata yükselir", async () => {
    const d = deps();
    d.process.mockRejectedValueOnce(new Error("db down"));
    d.markFailed.mockRejectedValueOnce(new Error("still down"));
    await expect(
      handleMetaEventJob(job({ attemptsMade: 0, opts: { attempts: 1 } }), d),
    ).rejects.toThrow("db down");
  });

  it("attempts tanımsızsa tek deneme sayılır", async () => {
    const d = deps();
    d.process.mockRejectedValueOnce(new Error("x"));
    await expect(handleMetaEventJob(job({ opts: {} }), d)).rejects.toThrow("x");
    expect(d.markFailed).toHaveBeenCalledOnce();
  });
});
