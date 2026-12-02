import { describe, expect, it } from "vitest";

import { readWebhookConfig } from "./config.js";

// Yalnızca sahte değerler.
const BASE = {
  META_APP_SECRET: "test-app-secret",
  META_VERIFY_TOKEN: "test-verify-token",
  DATABASE_URL: "postgres://test:test@127.0.0.1:5432/izgi_test",
  REDIS_URL: "redis://127.0.0.1:6379",
};

describe("readWebhookConfig", () => {
  it("varsayılanlarla geçerli ayarı döner", () => {
    expect(readWebhookConfig(BASE)).toEqual({
      metaAppSecret: "test-app-secret",
      metaVerifyToken: "test-verify-token",
      databaseUrl: BASE.DATABASE_URL,
      redisUrl: BASE.REDIS_URL,
      host: "0.0.0.0",
      port: 3001,
    });
  });

  it("host ve portu okur", () => {
    const config = readWebhookConfig({ ...BASE, WEBHOOK_HOST: "127.0.0.1", WEBHOOK_PORT: "8080" });
    expect(config.host).toBe("127.0.0.1");
    expect(config.port).toBe(8080);
  });

  it.each(["META_APP_SECRET", "META_VERIFY_TOKEN", "DATABASE_URL", "REDIS_URL"] as const)(
    "%s yoksa veya boşsa hata verir",
    (key) => {
      expect(() => readWebhookConfig({ ...BASE, [key]: "  " })).toThrow(key);
      const without: Record<string, string> = { ...BASE };
      delete without[key];
      expect(() => readWebhookConfig(without)).toThrow(key);
    },
  );

  it.each(["0", "70000", "abc", "1.5"])("geçersiz WEBHOOK_PORT=%s reddedilir", (value) => {
    expect(() => readWebhookConfig({ ...BASE, WEBHOOK_PORT: value })).toThrow(/WEBHOOK_PORT/);
  });

  it("hata mesajına gizli değer yazmaz", () => {
    expect(() => readWebhookConfig({ ...BASE, META_VERIFY_TOKEN: "" })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("test-app-secret") }),
    );
  });
});
