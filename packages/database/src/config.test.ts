import { describe, expect, it } from "vitest";

import { createDb } from "./client.js";
import { readDatabaseConfig, toPoolConfig } from "./config.js";

// Yalnızca sahte değerler; bağlantı açılmaz.
const FAKE_URL = "postgres://test:test@127.0.0.1:5432/izgi_test";

describe("readDatabaseConfig", () => {
  it("varsayılanlarla geçerli ayarı döner", () => {
    expect(readDatabaseConfig({ DATABASE_URL: FAKE_URL })).toEqual({
      connectionString: FAKE_URL,
      maxConnections: 10,
      applicationName: "izgi",
    });
  });

  it("havuz boyutu ve uygulama adını okur", () => {
    const config = readDatabaseConfig({
      DATABASE_URL: FAKE_URL,
      DATABASE_POOL_MAX: "4",
      DATABASE_APPLICATION_NAME: "izgi-api",
    });
    expect(config.maxConnections).toBe(4);
    expect(config.applicationName).toBe("izgi-api");
  });

  it("DATABASE_URL yoksa hata verir", () => {
    expect(() => readDatabaseConfig({})).toThrow("DATABASE_URL tanımlı değil.");
  });

  it("postgres dışı şemayı reddeder", () => {
    expect(() => readDatabaseConfig({ DATABASE_URL: "mysql://a:b@localhost/x" })).toThrow(
      /postgres:\/\//,
    );
  });

  it("hata mesajına bağlantı dizesini yazmaz", () => {
    const secretish = "not a url but contains s3cr3t";
    expect(() => readDatabaseConfig({ DATABASE_URL: secretish })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("s3cr3t") }),
    );
  });

  it.each(["0", "-1", "2.5", "abc"])("geçersiz DATABASE_POOL_MAX=%s reddedilir", (value) => {
    expect(() => readDatabaseConfig({ DATABASE_URL: FAKE_URL, DATABASE_POOL_MAX: value })).toThrow(
      /DATABASE_POOL_MAX/,
    );
  });
});

describe("toPoolConfig", () => {
  it("pg havuz ayarına çevirir", () => {
    expect(
      toPoolConfig({ connectionString: FAKE_URL, maxConnections: 3, applicationName: "x" }),
    ).toEqual({ connectionString: FAKE_URL, max: 3, application_name: "x" });
  });
});

describe("createDb", () => {
  it("bağlantı açmadan Kysely örneği oluşturur ve kapatılabilir", async () => {
    const db = createDb(readDatabaseConfig({ DATABASE_URL: FAKE_URL }));
    await expect(db.destroy()).resolves.toBeUndefined();
  });
});
