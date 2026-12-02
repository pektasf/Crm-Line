import { describe, expect, it } from "vitest";

import { readWorkerConfig } from "./config.js";

// Yalnızca sahte değerler.
const BASE = {
  DATABASE_URL: "postgres://test:test@127.0.0.1:5432/izgi_test",
  REDIS_URL: "redis://127.0.0.1:6379",
};

describe("readWorkerConfig", () => {
  it("varsayılanlarla geçerli ayarı döner", () => {
    expect(readWorkerConfig(BASE)).toEqual({
      databaseUrl: BASE.DATABASE_URL,
      redisUrl: BASE.REDIS_URL,
      concurrency: 5,
      sweepIntervalMs: 30_000,
      sweepGraceSeconds: 60,
      sweepBatchSize: 100,
    });
  });

  it("sayısal ayarları okur", () => {
    expect(
      readWorkerConfig({
        ...BASE,
        WORKER_CONCURRENCY: "2",
        SWEEP_INTERVAL_MS: "5000",
        SWEEP_GRACE_SECONDS: "10",
        SWEEP_BATCH_SIZE: "50",
      }),
    ).toMatchObject({
      concurrency: 2,
      sweepIntervalMs: 5000,
      sweepGraceSeconds: 10,
      sweepBatchSize: 50,
    });
  });

  it.each(["DATABASE_URL", "REDIS_URL"] as const)("%s yoksa veya boşsa hata verir", (key) => {
    expect(() => readWorkerConfig({ ...BASE, [key]: " " })).toThrow(key);
    const without: Record<string, string> = { ...BASE };
    delete without[key];
    expect(() => readWorkerConfig(without)).toThrow(key);
  });

  it.each([
    ["WORKER_CONCURRENCY", "0"],
    ["SWEEP_INTERVAL_MS", "-1"],
    ["SWEEP_GRACE_SECONDS", "1.5"],
    ["SWEEP_BATCH_SIZE", "abc"],
  ])("geçersiz %s=%s reddedilir", (key, value) => {
    expect(() => readWorkerConfig({ ...BASE, [key]: value })).toThrow(key);
  });

  it("hata mesajına bağlantı dizesini yazmaz", () => {
    expect(() => readWorkerConfig({ ...BASE, REDIS_URL: "" })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("test:test") }),
    );
  });
});
