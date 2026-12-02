import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startSweeper, sweepReceivedEvents, type SweeperDeps } from "./sweeper.js";

const IDS = [
  "00000000-0000-4000-8000-0000000000e1",
  "00000000-0000-4000-8000-0000000000e2",
  "00000000-0000-4000-8000-0000000000e3",
];

function deps(ids: string[] = IDS) {
  const store = { findStaleReceived: vi.fn().mockResolvedValue(ids) };
  const queue = { enqueueMetaEvent: vi.fn().mockResolvedValue(undefined) };
  const d: SweeperDeps = { store, queue, graceSeconds: 60, batchSize: 100 };
  return { d, store, queue };
}

describe("sweepReceivedEvents", () => {
  it("received kalmış olayları jobId=id ile yeniden kuyruğa atar", async () => {
    const { d, store, queue } = deps();

    await expect(sweepReceivedEvents(d)).resolves.toEqual({ found: 3, enqueued: 3, failed: 0 });

    expect(store.findStaleReceived).toHaveBeenCalledExactlyOnceWith({
      graceSeconds: 60,
      limit: 100,
    });
    expect(queue.enqueueMetaEvent.mock.calls.map((c) => c[0])).toEqual(IDS);
  });

  it("bir olay kuyruğa atılamazsa diğerlerine devam eder", async () => {
    const { d, queue } = deps();
    queue.enqueueMetaEvent.mockRejectedValueOnce(new Error("redis down"));

    await expect(sweepReceivedEvents(d)).resolves.toEqual({ found: 3, enqueued: 2, failed: 1 });
    expect(queue.enqueueMetaEvent).toHaveBeenCalledTimes(3);
  });

  it("bekleyen olay yoksa kuyruğa dokunmaz", async () => {
    const { d, queue } = deps([]);
    await expect(sweepReceivedEvents(d)).resolves.toEqual({ found: 0, enqueued: 0, failed: 0 });
    expect(queue.enqueueMetaEvent).not.toHaveBeenCalled();
  });
});

describe("startSweeper", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("aralıkla periyodik çalışır ve stop sonrası durur", async () => {
    const { d, store } = deps([]);
    const onResult = vi.fn();
    const sweeper = startSweeper({ ...d, intervalMs: 1000, onResult });

    await vi.advanceTimersByTimeAsync(0);
    expect(store.findStaleReceived).toHaveBeenCalledTimes(1); // başlangıçta hemen
    await vi.advanceTimersByTimeAsync(2000);
    expect(store.findStaleReceived).toHaveBeenCalledTimes(3);
    expect(onResult).toHaveBeenCalledWith({ found: 0, enqueued: 0, failed: 0 });

    await sweeper.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(store.findStaleReceived).toHaveBeenCalledTimes(3);
  });

  it("bir tur sürerken yenisini başlatmaz (üst üste binme yok)", async () => {
    const { d, store } = deps();
    let release!: () => void;
    store.findStaleReceived.mockImplementationOnce(
      () => new Promise<string[]>((resolve) => (release = () => resolve([]))),
    );
    const sweeper = startSweeper({ ...d, intervalMs: 1000 });

    await vi.advanceTimersByTimeAsync(5000);
    expect(store.findStaleReceived).toHaveBeenCalledTimes(1);

    release();
    await vi.advanceTimersByTimeAsync(1000);
    expect(store.findStaleReceived).toHaveBeenCalledTimes(2);
    await sweeper.stop();
  });

  it("tur hatası döngüyü durdurmaz ve onError'a iletilir", async () => {
    const { d, store } = deps([]);
    store.findStaleReceived.mockRejectedValueOnce(new Error("db down"));
    const onError = vi.fn();
    const sweeper = startSweeper({ ...d, intervalMs: 1000, onError });

    await vi.advanceTimersByTimeAsync(0);
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "db down" }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(store.findStaleReceived).toHaveBeenCalledTimes(2);
    await sweeper.stop();
  });

  it("stop, süren turun bitmesini bekler", async () => {
    const { d, store } = deps();
    let release!: () => void;
    store.findStaleReceived.mockImplementationOnce(
      () => new Promise<string[]>((resolve) => (release = () => resolve([]))),
    );
    const sweeper = startSweeper({ ...d, intervalMs: 1000 });
    await vi.advanceTimersByTimeAsync(0);

    let stopped = false;
    const stopping = sweeper.stop().then(() => (stopped = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(stopped).toBe(false);

    release();
    await stopping;
    expect(stopped).toBe(true);
  });
});
