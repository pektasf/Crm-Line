import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startPeriodic } from "./periodic.js";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("startPeriodic", () => {
  it("hemen ve her tur bitiminden sonra aralıkla çalışır; sonucu bildirir", async () => {
    const task = vi.fn().mockResolvedValue("ok");
    const onResult = vi.fn();
    const loop = startPeriodic(task, { intervalMs: 1000, onResult });

    await vi.advanceTimersByTimeAsync(0);
    expect(task).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenCalledWith("ok");

    await vi.advanceTimersByTimeAsync(1000);
    expect(task).toHaveBeenCalledTimes(2);

    await loop.stop();
    await vi.advanceTimersByTimeAsync(5000);
    expect(task).toHaveBeenCalledTimes(2);
  });

  it("hata döngüyü durdurmaz", async () => {
    const task = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValue("ok");
    const onError = vi.fn();
    const loop = startPeriodic(task, { intervalMs: 10, onError });

    await vi.advanceTimersByTimeAsync(0);
    expect(onError).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(10);
    expect(task).toHaveBeenCalledTimes(2);
    await loop.stop();
  });

  it("turlar üst üste binmez", async () => {
    let release!: () => void;
    const task = vi.fn(() => new Promise<void>((r) => (release = r)));
    const loop = startPeriodic(task, { intervalMs: 10 });

    await vi.advanceTimersByTimeAsync(100);
    expect(task).toHaveBeenCalledTimes(1);

    release();
    await vi.advanceTimersByTimeAsync(10);
    expect(task).toHaveBeenCalledTimes(2);
    release();
    await loop.stop();
  });
});
