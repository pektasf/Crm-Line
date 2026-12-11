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
  META_GRAPH_API_BASE: "https://graph.facebook.com/vX",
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
      metaApiBase: "https://graph.facebook.com/vX",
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
      readMediaConfig({ ...MEDIA_ENV, META_GRAPH_API_BASE: "http://graph.facebook.com" }),
    ).toThrow("META_GRAPH_API_BASE");
  });

  it.each([
    "https://graph.example.test/vX",
    "https://graph.facebook.com.evil.example/vX",
    "https://evil.example/graph.facebook.com",
    "https://user:pw@graph.facebook.com/vX",
    "https://graph.facebook.com:8443/vX",
    "https://graph.facebook.com/vX?x=1",
    "https://graph.facebook.com/vX#f",
    String.raw`https://evil.example\@graph.facebook.com/vX`,
    "https://127.0.0.1:8445/vX",
  ])("T-19: izinsiz Meta API tabanı (%s) reddedilir (token oraya gider)", (value) => {
    expect(() => readMediaConfig({ ...MEDIA_ENV, META_GRAPH_API_BASE: value })).toThrow(
      "META_GRAPH_API_BASE",
    );
  });

  it("T-19: graph.facebook.com büyük harf ve sondaki eğik çizgiyle kabul edilir, normalize döner", () => {
    expect(
      readMediaConfig({ ...MEDIA_ENV, META_GRAPH_API_BASE: "https://Graph.Facebook.com/v21.0/" })
        .metaApiBase,
    ).toBe("https://graph.facebook.com/v21.0");
  });

  it.each(["development", "test"])("T-19: NODE_ENV=%s iken 127.0.0.1 (port dahil) serbest", (n) => {
    expect(
      readMediaConfig({
        ...MEDIA_ENV,
        NODE_ENV: n,
        META_GRAPH_API_BASE: "https://127.0.0.1:8445/vX",
      }).metaApiBase,
    ).toBe("https://127.0.0.1:8445/vX");
  });

  it.each([undefined, "production", "prod", ""])(
    "T-19: NODE_ENV=%j iken 127.0.0.1 reddedilir (fail-closed)",
    (n) => {
      expect(() =>
        readMediaConfig({
          ...MEDIA_ENV,
          ...(n === undefined ? {} : { NODE_ENV: n }),
          META_GRAPH_API_BASE: "https://127.0.0.1/vX",
        }),
      ).toThrow("META_GRAPH_API_BASE");
    },
  );

  it.each([
    "*.com",
    "*.co.uk",
    // T-19 D3: paylaşımlı barındırma alanları (PSL özel bölümü): joker tüm kiracılara token verir.
    "*.github.io",
    "*.cloudfront.net",
    "*.amazonaws.com",
    "*.vercel.app",
    "*.herokuapp.com",
    "*.blogspot.com",
    "10.0.0.5",
    "169.254.169.254",
    "192.168.1.10",
    "1.2.3.4,cdn.example.test",
  ])("K3: IP veya genel son ek jokeri (%s) indirme host'u olamaz", (value) => {
    expect(() => readMediaConfig({ ...MEDIA_ENV, META_MEDIA_DOWNLOAD_HOSTS: value })).toThrow(
      "META_MEDIA_DOWNLOAD_HOSTS",
    );
  });

  it("K3: yerel stub için 127.0.0.1 ve *.alan.adi jokeri kabul edilir", () => {
    expect(
      readMediaConfig({
        ...MEDIA_ENV,
        META_MEDIA_DOWNLOAD_HOSTS: "127.0.0.1,*.fbsbx.com,lookaside.fbsbx.com",
      }).metaDownloadHosts,
    ).toEqual(["127.0.0.1", "*.fbsbx.com", "lookaside.fbsbx.com"]);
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
  NODE_ENV: "test",
  ZOHO_API_BASE: "https://www.zohoapis.eu/crm/v8",
  ZOHO_ACCESS_TOKEN: "sahte-zoho-token",
  ZOHO_FIELD_LAST_CONTACT_AT: "Ornek_Zaman",
  ZOHO_FIELD_LAST_CONTACT_DIRECTION: "Ornek_Yon",
  ZOHO_DIRECTION_IN_VALUE: "Gelen",
  ZOHO_DIRECTION_OUT_VALUE: "Giden",
};

describe("readZohoFieldSyncConfig", () => {
  it("varsayılanlarla geçerli ayarı döner", () => {
    expect(readZohoFieldSyncConfig(ZOHO_ENV)).toEqual({
      apiBase: "https://www.zohoapis.eu/crm/v8",
      auth: { kind: "static", accessToken: "sahte-zoho-token" },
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

  it.each(Object.keys(ZOHO_ENV).filter((k) => k !== "ZOHO_ACCESS_TOKEN"))(
    "%s yoksa hata verir",
    (key) => {
      const without: Record<string, string> = { ...ZOHO_ENV };
      delete without[key];
      expect(() => readZohoFieldSyncConfig(without)).toThrow(key);
    },
  );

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

  describe("K3: ZOHO_API_BASE host allowlist", () => {
    it.each([
      "https://www.zohoapis.com/crm/v8",
      "https://www.zohoapis.eu/crm/v8",
      "https://www.zohoapis.in/crm/v8",
      "https://www.zohoapis.com.au/crm/v8",
      "https://www.zohoapis.jp/crm/v8",
      "https://www.zohoapis.com.cn/crm/v8",
      "https://sandbox.zohoapis.eu/crm/v8",
      "https://developer.zohoapis.com/crm/v8",
    ])("belgelenmiş API adresi (%s) kabul edilir", (value) => {
      expect(readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_API_BASE: value }).apiBase).toBe(value);
    });

    it.each([
      "https://evil.example/crm/v8",
      "https://www.zohoapis.eu.evil.example/crm/v8",
      "https://zohoapis.eu.evil.example/crm/v8",
      "https://www.zohoapis.evil/crm/v8",
      "https://api.zohoapis.eu/crm/v8",
    ])("izinsiz API adresi (%s) reddedilir (access token oraya gider)", (value) => {
      expect(() => readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_API_BASE: value })).toThrow(
        "ZOHO_API_BASE",
      );
    });

    it("ZOHO_API_ALLOWED_HOSTS ile belgelenmemiş host açıkça eklenebilir", () => {
      const env = { ...ZOHO_ENV, ZOHO_API_BASE: "https://www.zohoapis.example-dc.test/crm/v8" };
      expect(() => readZohoFieldSyncConfig(env)).toThrow("ZOHO_API_BASE");
      expect(
        readZohoFieldSyncConfig({ ...env, ZOHO_API_ALLOWED_HOSTS: "www.zohoapis.example-dc.test" })
          .apiBase,
      ).toBe("https://www.zohoapis.example-dc.test/crm/v8");
    });

    it("T-19: ZOHO_API_ALLOWED_HOSTS içinde 127.0.0.1 yalnızca dev/test'te serbest", () => {
      expect(() =>
        readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_API_ALLOWED_HOSTS: "127.0.0.1" }),
      ).not.toThrow();
      expect(() =>
        readZohoFieldSyncConfig({
          ...ZOHO_ENV,
          NODE_ENV: "production",
          ZOHO_API_ALLOWED_HOSTS: "127.0.0.1",
        }),
      ).toThrow("ZOHO_API_ALLOWED_HOSTS");
    });

    it.each(["evil_host.test", "tek-etiket", "a..b.test", "-x.example.test", "host.test/yol"])(
      "T-19: ZOHO_API_ALLOWED_HOSTS içinde biçimi geçersiz %s sessizce atılmaz",
      (value) => {
        expect(() =>
          readZohoFieldSyncConfig({
            ...ZOHO_ENV,
            ZOHO_API_ALLOWED_HOSTS: `www.zohoapis.example-dc.test,${value}`,
          }),
        ).toThrow("ZOHO_API_ALLOWED_HOSTS");
      },
    );

    it.each([
      "10.0.0.5",
      "169.254.169.254",
      "*.zohoapis.eu",
      "*.com",
      "com.au",
      "co.uk",
      "www.zohoapis.example-dc.test,192.168.1.10",
    ])("T-19: ZOHO_API_ALLOWED_HOSTS içinde %s reddedilir", (value) => {
      expect(() => readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_API_ALLOWED_HOSTS: value })).toThrow(
        "ZOHO_API_ALLOWED_HOSTS",
      );
    });
  });

  describe("K3: statik token production'da kapalı", () => {
    it("NODE_ENV=production iken ZOHO_ACCESS_TOKEN reddedilir", () => {
      expect(() => readZohoFieldSyncConfig({ ...ZOHO_ENV, NODE_ENV: "production" })).toThrow(
        "ZOHO_ACCESS_TOKEN",
      );
    });

    it("NODE_ENV=production iken OAuth kipi çalışır", () => {
      const { ZOHO_ACCESS_TOKEN: _t, ...rest } = ZOHO_ENV;
      void _t;
      expect(
        readZohoFieldSyncConfig({
          ...rest,
          NODE_ENV: "production",
          ZOHO_ACCOUNTS_BASE: "https://accounts.zoho.eu",
          ZOHO_CLIENT_ID: "sahte-id",
          ZOHO_CLIENT_SECRET: "sahte-sir",
          ZOHO_REFRESH_TOKEN: "sahte-yenileme",
        }).auth,
      ).toMatchObject({ kind: "oauth" });
    });

    it.each([undefined, "", "Production", "PRODUCTION", " production ", "prod", "staging"])(
      "K3/O1: NODE_ENV=%j iken statik token reddedilir (yalnızca development/test kabul; fail-closed)",
      (nodeEnv) => {
        expect(() => readZohoFieldSyncConfig({ ...ZOHO_ENV, NODE_ENV: nodeEnv })).toThrow(
          "ZOHO_ACCESS_TOKEN",
        );
      },
    );

    it.each(["test", "Test", " development "])(
      "K3/O1: NODE_ENV=%j (kırpılıp küçük harfe çevrilince development/test) statik token kabul",
      (nodeEnv) => {
        expect(readZohoFieldSyncConfig({ ...ZOHO_ENV, NODE_ENV: nodeEnv }).auth.kind).toBe(
          "static",
        );
      },
    );

    it("geliştirmede (development) statik token çalışır", () => {
      expect(readZohoFieldSyncConfig({ ...ZOHO_ENV, NODE_ENV: "development" }).auth).toEqual({
        kind: "static",
        accessToken: "sahte-zoho-token",
      });
    });
  });

  it("Zoho API tabanı https değilse reddedilir", () => {
    expect(() => readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_API_BASE: "http://x.test" })).toThrow(
      "ZOHO_API_BASE",
    );
  });

  describe("kimlik doğrulama", () => {
    const BASE_ENV: Record<string, string> = { ...ZOHO_ENV };
    delete BASE_ENV.ZOHO_ACCESS_TOKEN;
    const OAUTH_ENV = {
      ...BASE_ENV,
      ZOHO_ACCOUNTS_BASE: "https://accounts.zoho.eu",
      ZOHO_CLIENT_ID: "sahte-id",
      ZOHO_CLIENT_SECRET: "sahte-sir",
      ZOHO_REFRESH_TOKEN: "sahte-yenileme",
    };

    it("ZOHO_ACCESS_TOKEN yoksa ve OAuth da yoksa ZOHO_ACCESS_TOKEN hatası verir", () => {
      expect(() => readZohoFieldSyncConfig(BASE_ENV)).toThrow("ZOHO_ACCESS_TOKEN");
    });

    it("OAuth değişkenleri tam ise oauth kipi", () => {
      expect(readZohoFieldSyncConfig(OAUTH_ENV).auth).toEqual({
        kind: "oauth",
        accountsBase: "https://accounts.zoho.eu",
        clientId: "sahte-id",
        clientSecret: "sahte-sir",
        refreshToken: "sahte-yenileme",
      });
    });

    it.each(["ZOHO_ACCOUNTS_BASE", "ZOHO_CLIENT_ID", "ZOHO_CLIENT_SECRET", "ZOHO_REFRESH_TOKEN"])(
      "OAuth kipinde %s eksikse hata verir (değer yazmaz)",
      (key) => {
        const env: Record<string, string> = { ...OAUTH_ENV };
        delete env[key];
        expect(() => readZohoFieldSyncConfig(env)).toThrow(
          expect.objectContaining({
            message: expect.stringContaining(key),
          }),
        );
        expect(() => readZohoFieldSyncConfig(env)).toThrow(
          expect.objectContaining({ message: expect.not.stringContaining("sahte-sir") }),
        );
      },
    );

    it("hesaplar adresi https değilse reddedilir", () => {
      expect(() =>
        readZohoFieldSyncConfig({ ...OAUTH_ENV, ZOHO_ACCOUNTS_BASE: "http://x.test" }),
      ).toThrow("ZOHO_ACCOUNTS_BASE");
    });

    it.each([
      "https://accounts.zoho.eu.evil.example",
      "https://evil.example",
      "https://accounts.zoho.eu@evil.example",
      "https://user:pw@accounts.zoho.eu",
      "https://accounts.zoho.eu:8443",
      "https://accounts.zoho.eu/oauth",
      "https://accounts.z0ho.eu",
    ])("ZOHO_ACCOUNTS_BASE geçersiz/şüpheli adres (%s) reddedilir", (value) => {
      expect(() => readZohoFieldSyncConfig({ ...OAUTH_ENV, ZOHO_ACCOUNTS_BASE: value })).toThrow(
        "ZOHO_ACCOUNTS_BASE",
      );
    });

    it.each([
      "https://accounts.zoho.com",
      "https://accounts.zoho.eu",
      "https://accounts.zoho.in",
      "https://accounts.zoho.com.au",
      "https://accounts.zoho.jp",
      "https://accounts.zoho.com.cn",
      "https://accounts.zoho.sa",
      "https://accounts.zohocloud.ca",
      "https://accounts.zoho.eu/",
    ])("belgelenmiş hesaplar adresi (%s) kabul edilir", (value) => {
      expect(
        readZohoFieldSyncConfig({ ...OAUTH_ENV, ZOHO_ACCOUNTS_BASE: value }).auth,
      ).toMatchObject({ kind: "oauth" });
    });

    it("ZOHO_ACCOUNTS_ALLOWED_HOSTS ile belgelenmemiş veri merkezi (ör. TR) açıkça eklenebilir", () => {
      const env = { ...OAUTH_ENV, ZOHO_ACCOUNTS_BASE: "https://accounts.zoho.example-dc.test" };
      expect(() => readZohoFieldSyncConfig(env)).toThrow("ZOHO_ACCOUNTS_BASE");
      expect(
        readZohoFieldSyncConfig({
          ...env,
          ZOHO_ACCOUNTS_ALLOWED_HOSTS: "accounts.zoho.example-dc.test",
        }).auth,
      ).toMatchObject({ kind: "oauth" });
    });

    it.each(["evil_host.test", "tek-etiket", "a..b.test", "host.test/yol"])(
      "T-19: ZOHO_ACCOUNTS_ALLOWED_HOSTS içinde biçimi geçersiz %s sessizce atılmaz",
      (value) => {
        expect(() =>
          readZohoFieldSyncConfig({
            ...OAUTH_ENV,
            ZOHO_ACCOUNTS_ALLOWED_HOSTS: `accounts.zoho.example-dc.test,${value}`,
          }),
        ).toThrow("ZOHO_ACCOUNTS_ALLOWED_HOSTS");
      },
    );

    it.each([
      "10.0.0.5",
      "169.254.169.254",
      "*.zoho.eu",
      "*.com",
      "com.au",
      "co.uk",
      "accounts.zoho.example-dc.test,192.168.1.10",
    ])("T-19: ZOHO_ACCOUNTS_ALLOWED_HOSTS içinde %s reddedilir", (value) => {
      expect(() =>
        readZohoFieldSyncConfig({ ...OAUTH_ENV, ZOHO_ACCOUNTS_ALLOWED_HOSTS: value }),
      ).toThrow("ZOHO_ACCOUNTS_ALLOWED_HOSTS");
    });

    it.each([
      String.raw`https://evil.example\@www.zohoapis.eu/crm/vX`,
      "https://www.zohoapis.eu/crm/v8?x=1",
      "https://www.zohoapis.eu/crm/v8#frag",
    ])("ZOHO_API_BASE ters eğik çizgi/sorgu/fragment içeriyorsa (%s) reddedilir", (value) => {
      expect(() => readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_API_BASE: value })).toThrow(
        "ZOHO_API_BASE",
      );
    });

    it("ZOHO_API_BASE 127.0.0.1'de port serbesttir (yerel stub/smoke, yalnızca development/test)", () => {
      const value = "https://127.0.0.1:8444/crm/vX";
      expect(readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_API_BASE: value }).apiBase).toBe(value);
    });

    it.each(["https://localhost:8444/crm/vX", "https://evil.localhost/crm/v8"])(
      "K3/D1: localhost (%s) loopback istisnası değildir",
      (value) => {
        expect(() => readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_API_BASE: value })).toThrow(
          "ZOHO_API_BASE",
        );
      },
    );

    it.each([undefined, "", "production", "Production", "prod", "staging"])(
      "K3/O1: NODE_ENV=%j iken 127.0.0.1 istisnası kapalı (fail-closed)",
      (nodeEnv) => {
        expect(() =>
          readZohoFieldSyncConfig({
            ...ZOHO_ENV,
            NODE_ENV: nodeEnv,
            ZOHO_API_BASE: "https://127.0.0.1:8444/crm/vX",
          }),
        ).toThrow("ZOHO_API_BASE");
      },
    );

    it("ZOHO_API_BASE sondaki eğik çizgiyi atar ve ayrıştırılmış biçimi (origin+yol) döner", () => {
      expect(
        readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_API_BASE: "https://WWW.zohoapis.eu/crm/v8/" })
          .apiBase,
      ).toBe("https://www.zohoapis.eu/crm/v8");
    });

    it.each(["https://user:pw@www.zohoapis.eu/crm/vX", "https://www.zohoapis.eu:8443/crm/vX"])(
      "ZOHO_API_BASE userinfo/port içeriyorsa (%s) reddedilir",
      (value) => {
        expect(() => readZohoFieldSyncConfig({ ...ZOHO_ENV, ZOHO_API_BASE: value })).toThrow(
          "ZOHO_API_BASE",
        );
      },
    );

    it("statik token ile OAuth birlikte verilirse belirsizliği reddeder", () => {
      expect(() =>
        readZohoFieldSyncConfig({ ...OAUTH_ENV, ZOHO_ACCESS_TOKEN: "sahte-zoho-token" }),
      ).toThrow("birlikte");
    });
  });
});
