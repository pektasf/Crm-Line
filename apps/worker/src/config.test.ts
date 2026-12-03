import { describe, expect, it } from "vitest";

import { readMediaConfig, readWorkerConfig, readZohoFieldSyncConfig } from "./config.js";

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

const MEDIA_ENV = {
  META_GRAPH_API_BASE: "https://graph.example.test/vX",
  META_ACCESS_TOKEN: "sahte-meta-token",
  META_MEDIA_DOWNLOAD_HOSTS: "cdn.example.test, *.media.example.test",
  S3_ENDPOINT: "http://127.0.0.1:9000",
  S3_ACCESS_KEY: "minio-local",
  S3_SECRET_KEY: "sahte-gizli",
  S3_BUCKET: "izgi-media",
};

describe("readMediaConfig", () => {
  it("varsayılanlarla geçerli ayarı döner", () => {
    expect(readMediaConfig(MEDIA_ENV)).toEqual({
      metaApiBase: "https://graph.example.test/vX",
      metaAccessToken: "sahte-meta-token",
      metaDownloadHosts: ["cdn.example.test", "*.media.example.test"],
      maxBytes: 104_857_600,
      s3: {
        endpoint: "http://127.0.0.1:9000",
        region: "us-east-1",
        accessKeyId: "minio-local",
        secretAccessKey: "sahte-gizli",
        bucket: "izgi-media",
        forcePathStyle: true,
        serverSideEncryption: false,
      },
    });
  });

  it("isteğe bağlı ayarları okur", () => {
    expect(
      readMediaConfig({
        ...MEDIA_ENV,
        MEDIA_MAX_BYTES: "1024",
        S3_REGION: "eu-central-1",
        S3_FORCE_PATH_STYLE: "false",
        S3_SSE: "true",
      }),
    ).toMatchObject({
      maxBytes: 1024,
      s3: { region: "eu-central-1", forcePathStyle: false, serverSideEncryption: true },
    });
  });

  it.each(Object.keys(MEDIA_ENV))("%s yoksa hata verir", (key) => {
    const without: Record<string, string> = { ...MEDIA_ENV };
    delete without[key];
    expect(() => readMediaConfig(without)).toThrow(key);
  });

  it("Meta API tabanı https değilse reddedilir (token düz metin gitmez)", () => {
    expect(() =>
      readMediaConfig({ ...MEDIA_ENV, META_GRAPH_API_BASE: "http://graph.example.test" }),
    ).toThrow("META_GRAPH_API_BASE");
  });

  it.each(["https://cdn.example.test", "cdn.example.test/yol", "*", "localhost", " , "])(
    "geçersiz indirme host listesi (%s) reddedilir",
    (value) => {
      expect(() => readMediaConfig({ ...MEDIA_ENV, META_MEDIA_DOWNLOAD_HOSTS: value })).toThrow(
        "META_MEDIA_DOWNLOAD_HOSTS",
      );
    },
  );

  it("geçersiz boolean reddedilir", () => {
    expect(() => readMediaConfig({ ...MEDIA_ENV, S3_SSE: "evet" })).toThrow("S3_SSE");
  });

  it("hata mesajına gizli değer yazmaz", () => {
    expect(() => readMediaConfig({ ...MEDIA_ENV, S3_SSE: "sahte-gizli" })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("sahte-gizli") }),
    );
  });
});

const ZOHO_ENV = {
  ZOHO_API_BASE: "https://zoho.example.test/crm/vX",
  ZOHO_ACCESS_TOKEN: "sahte-zoho-token",
  ZOHO_FIELD_LAST_CONTACT_AT: "Ornek_Zaman",
  ZOHO_FIELD_LAST_CONTACT_DIRECTION: "Ornek_Yon",
  ZOHO_DIRECTION_IN_VALUE: "Gelen",
  ZOHO_DIRECTION_OUT_VALUE: "Giden",
};

describe("readZohoFieldSyncConfig", () => {
  it("varsayılanlarla geçerli ayarı döner", () => {
    expect(readZohoFieldSyncConfig(ZOHO_ENV)).toEqual({
      apiBase: "https://zoho.example.test/crm/vX",
      accessToken: "sahte-zoho-token",
      pollIntervalMs: 60_000,
      batchSize: 20,
      maxAttempts: 8,
      backoffBaseMs: 60_000,
      backoffMaxMs: 3_600_000,
      leaseSeconds: 600,
      requestTimeoutMs: 30_000,
      noTargetRetryMs: 1_800_000,
      fields: {
        lastContactAt: "Ornek_Zaman",
        lastContactDirection: "Ornek_Yon",
        directionIn: "Gelen",
        directionOut: "Giden",
      },
    });
  });

  it("sayısal ayarları okur ve doğrular", () => {
    expect(readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_MAX_ATTEMPTS: "3" })).toMatchObject({
      maxAttempts: 3,
    });
    expect(() => readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_BATCH_SIZE: "0" })).toThrow(
      "ZOHO_BATCH_SIZE",
    );
  });

  it.each(Object.keys(ZOHO_ENV))("%s yoksa hata verir", (key) => {
    const without: Record<string, string> = { ...ZOHO_ENV };
    delete without[key];
    expect(() => readZohoFieldSyncConfig(without)).toThrow(key);
  });

  it.each([
    ["ZOHO_FIELD_LAST_CONTACT_AT", "1gecersiz"],
    ["ZOHO_FIELD_LAST_CONTACT_AT", "alan adi; drop"],
    ["ZOHO_FIELD_LAST_CONTACT_DIRECTION", "Ornek_Zaman"], // iki alan aynı olamaz
    ["ZOHO_DIRECTION_OUT_VALUE", "Gelen"], // iki yön değeri aynı olamaz
    ["ZOHO_DIRECTION_IN_VALUE", "a" + String.fromCharCode(10) + "b"],
  ])("geçersiz alan eşlemesi (%s=%j) reddedilir", (key, value) => {
    expect(() => readZohoFieldSyncConfig({ ...ZOHO_ENV, [key]: value })).toThrow("ZOHO_");
  });

  it("lease süresi istek zaman aşımının en az 4 katı değilse reddedilir (çitleme güvenliği)", () => {
    expect(() =>
      readZohoFieldSyncConfig({
        ...ZOHO_ENV,
        ZOHO_LEASE_SECONDS: "60",
        ZOHO_REQUEST_TIMEOUT_MS: "30000",
      }),
    ).toThrow("ZOHO_LEASE_SECONDS");
    expect(
      readZohoFieldSyncConfig({
        ...ZOHO_ENV,
        ZOHO_LEASE_SECONDS: "120",
        ZOHO_REQUEST_TIMEOUT_MS: "30000",
      }),
    ).toMatchObject({ leaseSeconds: 120, requestTimeoutMs: 30_000 });
  });

  it("Zoho API tabanı https değilse reddedilir", () => {
    expect(() => readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_API_BASE: "http://x.test" })).toThrow(
      "ZOHO_API_BASE",
    );
  });
});
