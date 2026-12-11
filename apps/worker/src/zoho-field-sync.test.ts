import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createZohoRecordsApi,
  ZohoPermanentError,
  ZohoRateLimitError,
  ZohoTransientError,
} from "./zoho-client.js";
import type { ZohoRecordsApi } from "./zoho-client.js";
import { ZohoAuthError } from "./zoho-token-provider.js";
import {
  authRetryDelayMs,
  backoffDelayMs,
  buildFieldUpdate,
  FIELD_SYNC_DELAY_MS,
  formatZohoDateTime,
  runFieldSyncJobs,
  type ClaimedFieldSyncJob,
  type FieldSyncJobStore,
  type LastContact,
  type ZohoFieldMapping,
} from "./zoho-field-sync.js";

// Yalnızca sahte kimlikler ve alan adları; gerçek Zoho'ya istek atılmaz.
const ORG = "00000000-0000-4000-8000-000000000001";
const CHAT = "00000000-0000-4000-8000-0000000000f1";
const JOB_1 = "00000000-0000-4000-8000-0000000000a1";
const JOB_2 = "00000000-0000-4000-8000-0000000000a2";
const CREATED = new Date("2026-12-03T07:00:00.000Z");
const NOW = new Date("2026-12-03T07:31:00.000Z");
const BACKOFF = { baseMs: 60_000, maxMs: 3_600_000 };
const MAPPING: ZohoFieldMapping = {
  lastContactAt: "Ornek_Zaman",
  lastContactDirection: "Ornek_Yon",
  directionIn: "Gelen",
  directionOut: "Giden",
};
const LAST: LastContact = { direction: "in", sentAt: new Date("2026-12-03T07:20:00.000Z") };

function job(overrides: Partial<ClaimedFieldSyncJob> = {}): ClaimedFieldSyncJob {
  return {
    id: JOB_1,
    organizationId: ORG,
    chatId: CHAT,
    attempts: 0,
    createdAt: CREATED,
    leaseVersion: 1,
    ...overrides,
  };
}

function fakeStore(jobs: ClaimedFieldSyncJob[] = [job()]) {
  return {
    claimDueJobs: vi.fn<FieldSyncJobStore["claimDueJobs"]>(async () => jobs),
    findTarget: vi.fn<FieldSyncJobStore["findTarget"]>(async () => ({
      zohoModule: "Leads",
      zohoId: "100000000000001",
    })),
    findLastContact: vi.fn<FieldSyncJobStore["findLastContact"]>(async () => LAST),
    renewLease: vi.fn<FieldSyncJobStore["renewLease"]>(async () => true),
    completeJob: vi.fn<FieldSyncJobStore["completeJob"]>(async () => true),
    rescheduleJob: vi.fn<FieldSyncJobStore["rescheduleJob"]>(async () => true),
    killJob: vi.fn<FieldSyncJobStore["killJob"]>(async () => true),
  } satisfies FieldSyncJobStore;
}

function fakeZoho() {
  return {
    updateFields: vi.fn<ZohoRecordsApi["updateFields"]>(async () => ({
      recordId: "100000000000001",
    })),
  };
}

let store: ReturnType<typeof fakeStore>;
let zoho: ReturnType<typeof fakeZoho>;

function run(
  overrides: { maxAttempts?: number; backoff?: { baseMs: number; maxMs: number } } = {},
) {
  return runFieldSyncJobs({
    store,
    zoho,
    mapping: MAPPING,
    now: () => NOW,
    batchSize: 10,
    leaseSeconds: 600,
    maxAttempts: overrides.maxAttempts ?? 5,
    backoff: overrides.backoff ?? BACKOFF,
    noTargetRetryMs: 1_800_000,
    heartbeatIntervalMs: 200_000,
  });
}

beforeEach(() => {
  store = fakeStore();
  zoho = fakeZoho();
});

describe("backoffDelayMs", () => {
  it("üstel artar ve üst sınırda durur", () => {
    expect([1, 2, 3, 4].map((n) => backoffDelayMs(n, BACKOFF))).toEqual([
      60_000, 120_000, 240_000, 480_000,
    ]);
    expect(backoffDelayMs(20, BACKOFF)).toBe(3_600_000);
  });
});

describe("authRetryDelayMs (T-19)", () => {
  const now = new Date("2026-12-06T12:00:00Z");

  it("iş yaşının onda biri, [baseMs, maxMs] aralığında", () => {
    expect(authRetryDelayMs(now, now, BACKOFF)).toBe(60_000);
    expect(authRetryDelayMs(now, new Date(now.getTime() - 3_000_000), BACKOFF)).toBe(300_000);
    expect(authRetryDelayMs(now, new Date(now.getTime() - 1e12), BACKOFF)).toBe(3_600_000);
  });

  it("geçersiz tarih (NaN) ve gelecekteki createdAt baseMs'e düşer, NaN dönmez", () => {
    expect(authRetryDelayMs(now, new Date("geçersiz"), BACKOFF)).toBe(60_000);
    expect(authRetryDelayMs(new Date(Number.NaN), now, BACKOFF)).toBe(60_000);
    expect(authRetryDelayMs(now, new Date(now.getTime() + 1e9), BACKOFF)).toBe(60_000);
  });

  it.each([
    { baseMs: Number.NaN, maxMs: 3_600_000 },
    { baseMs: 60_000, maxMs: Number.NaN },
    { baseMs: -1, maxMs: 3_600_000 },
    { baseMs: 0, maxMs: 3_600_000 },
    { baseMs: 0, maxMs: 0 },
    { baseMs: 60_000, maxMs: -1 },
    { baseMs: Number.POSITIVE_INFINITY, maxMs: 3_600_000 },
    { baseMs: 120_000, maxMs: 60_000 },
  ])("geçersiz seçenek %j reddedilir (sıfır/NaN bekleme ile sıcak döngü olmaz)", (options) => {
    expect(() => authRetryDelayMs(now, now, options)).toThrow(RangeError);
  });
});

describe("formatZohoDateTime / buildFieldUpdate", () => {
  it("ISO 8601 açık UTC ofsetiyle, milisaniyesiz biçimler", () => {
    expect(formatZohoDateTime(new Date("2026-12-03T07:20:00.123Z"))).toBe(
      "2026-12-03T07:20:00+00:00",
    );
  });

  it("yalnızca iki eşlenmiş alan üretir; yön değeri yapılandırmadan gelir", () => {
    expect(buildFieldUpdate(MAPPING, LAST)).toEqual({
      Ornek_Zaman: "2026-12-03T07:20:00+00:00",
      Ornek_Yon: "Gelen",
    });
    expect(buildFieldUpdate(MAPPING, { ...LAST, direction: "out" })).toEqual({
      Ornek_Zaman: "2026-12-03T07:20:00+00:00",
      Ornek_Yon: "Giden",
    });
  });
});

describe("runFieldSyncJobs", () => {
  it("vadesi gelen işi alır, son iletişimi okur, yalnızca iki alanı yazar ve done yapar", async () => {
    await expect(run()).resolves.toEqual({
      claimed: 1,
      done: 1,
      retried: 0,
      dead: 0,
      waiting: 0,
      leaseLost: 0,
      authBlocked: 0,
    });

    expect(store.claimDueJobs).toHaveBeenCalledExactlyOnceWith({ limit: 10, leaseSeconds: 600 });
    expect(store.findLastContact).toHaveBeenCalledExactlyOnceWith({
      organizationId: ORG,
      chatId: CHAT,
    });
    expect(zoho.updateFields).toHaveBeenCalledExactlyOnceWith({
      module: "Leads",
      recordId: "100000000000001",
      fields: { Ornek_Zaman: "2026-12-03T07:20:00+00:00", Ornek_Yon: "Gelen" },
      signal: expect.any(AbortSignal),
    });
    expect(store.completeJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      leaseVersion: 1,
      zohoRef: "100000000000001",
    });
  });

  it("zaman kuralı: değer işin açıldığı pencereden değil, çalışma anındaki en yeni mesajdan gelir", async () => {
    // Çok eski bir iş (günler önce açılmış) geç çalışsa da güncel değeri yazar.
    const oldJob = job({ createdAt: new Date("2026-11-20T07:00:00.000Z") });
    store.claimDueJobs.mockResolvedValue([oldJob]);
    const newest: LastContact = { direction: "out", sentAt: new Date("2026-12-03T07:29:00.000Z") };
    store.findLastContact.mockResolvedValue(newest);

    await run();

    expect(zoho.updateFields.mock.calls[0]![0].fields).toEqual({
      Ornek_Zaman: "2026-12-03T07:29:00+00:00",
      Ornek_Yon: "Giden",
    });
  });

  it("aynı iş tekrar çalışınca aynı alanları yazar (idempotent)", async () => {
    await run();
    await run();
    // İptal sinyali her çağrıda yeni nesnedir; veri kısmı (modül, kayıt, alanlar) aynı olmalı.
    const strip = (input: Parameters<ZohoRecordsApi["updateFields"]>[0]) => ({
      module: input.module,
      recordId: input.recordId,
      fields: input.fields,
    });
    expect(strip(zoho.updateFields.mock.calls[0]![0])).toEqual(
      strip(zoho.updateFields.mock.calls[1]![0]),
    );
  });

  it.each(["Leads", "Contacts"])("K4: %s modülüne yazar", async (module) => {
    store.findTarget.mockResolvedValue({ zohoModule: module, zohoId: "1" });
    await run();
    expect(zoho.updateFields.mock.calls[0]![0].module).toBe(module);
  });

  it("desteklenmeyen modülde Zoho'ya gitmeden işi dead yapar", async () => {
    store.findTarget.mockResolvedValue({ zohoModule: "Deals", zohoId: "1" });

    await expect(run()).resolves.toMatchObject({ dead: 1 });

    expect(zoho.updateFields).not.toHaveBeenCalled();
    expect(store.killJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      leaseVersion: 1,
      attempts: 0,
      lastError: "unsupported_module",
    });
  });

  it("sohbet hastaya bağlı değilse denemeyi saymadan bekletir", async () => {
    store.findTarget.mockResolvedValue(null);

    await expect(run()).resolves.toMatchObject({ waiting: 1 });

    expect(zoho.updateFields).not.toHaveBeenCalled();
    expect(store.rescheduleJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      leaseVersion: 1,
      attempts: 0,
      nextAttemptAt: new Date(NOW.getTime() + 1_800_000),
      lastError: "no_patient_link",
    });
  });

  it("bekletme süresi dolmadıysa süre sonuna erteler (deneme sayılmaz)", async () => {
    store.claimDueJobs.mockResolvedValue([job({ createdAt: new Date(NOW.getTime() - 60_000) })]);

    await expect(run()).resolves.toMatchObject({ waiting: 1 });

    expect(store.findLastContact).not.toHaveBeenCalled();
    expect(store.rescheduleJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      leaseVersion: 1,
      attempts: 0,
      nextAttemptAt: new Date(NOW.getTime() - 60_000 + FIELD_SYNC_DELAY_MS),
      lastError: null,
    });
  });

  it("sohbette mesaj yoksa Zoho'ya yazmadan done yapar", async () => {
    store.findLastContact.mockResolvedValue(null);

    await expect(run()).resolves.toMatchObject({ done: 1 });

    expect(zoho.updateFields).not.toHaveBeenCalled();
    expect(store.completeJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      leaseVersion: 1,
      zohoRef: null,
    });
  });

  it("geçici hatada attempts artar, üstel beklemeyle next_attempt_at güncellenir", async () => {
    store.claimDueJobs.mockResolvedValue([job({ attempts: 2 })]);
    zoho.updateFields.mockRejectedValue(new ZohoTransientError("http_503"));

    await expect(run()).resolves.toMatchObject({ retried: 1 });

    expect(store.rescheduleJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      leaseVersion: 1,
      attempts: 3,
      nextAttemptAt: new Date(NOW.getTime() + 240_000),
      lastError: "http_503",
    });
  });

  it("429'da Retry-After üstel beklemeden uzunsa onu kullanır ve kalan işleri erteler", async () => {
    store.claimDueJobs.mockResolvedValue([job(), job({ id: JOB_2, attempts: 1 })]);
    zoho.updateFields.mockRejectedValueOnce(new ZohoRateLimitError(300_000));

    await expect(run()).resolves.toMatchObject({ retried: 1, waiting: 1 });

    expect(zoho.updateFields).toHaveBeenCalledTimes(1);
    expect(store.rescheduleJob.mock.calls).toEqual([
      [
        {
          id: JOB_1,
          leaseVersion: 1,
          attempts: 1,
          nextAttemptAt: new Date(NOW.getTime() + 300_000),
          lastError: "rate_limited",
        },
      ],
      [
        {
          id: JOB_2,
          leaseVersion: 1,
          attempts: 1,
          nextAttemptAt: new Date(NOW.getTime() + 300_000),
          lastError: "rate_limited",
        },
      ],
    ]);
  });

  it("429'da Retry-After yoksa üstel bekleme kullanılır", async () => {
    zoho.updateFields.mockRejectedValue(new ZohoRateLimitError(null));
    await run();
    expect(store.rescheduleJob.mock.calls[0]![0].nextAttemptAt).toEqual(
      new Date(NOW.getTime() + 60_000),
    );
  });

  it.each([
    "oauth_invalid_code",
    "oauth_invalid_client",
    "oauth_network",
    "oauth_redirect_blocked",
  ])(
    "OAuth hatasında (%s) deneme hakkı tüketilmez, iş dead olmaz; sabit aralıkla ertelenir",
    async (code) => {
      // maxAttempts sınırındaki iş bile: kimlik bilgisi sorunu işin suçu değildir.
      store.claimDueJobs.mockResolvedValue([job({ attempts: 7 })]);
      zoho.updateFields.mockRejectedValue(new ZohoAuthError(code));

      await expect(run({ maxAttempts: 8 })).resolves.toMatchObject({
        authBlocked: 1,
        dead: 0,
        retried: 0,
      });

      expect(store.killJob).not.toHaveBeenCalled();
      expect(store.rescheduleJob).toHaveBeenCalledExactlyOnceWith({
        id: JOB_1,
        leaseVersion: 1,
        attempts: 7,
        // İş 31 dk yaşında: yaş/10 = 186 sn (taban 60 sn, tavan backoff.maxMs).
        nextAttemptAt: new Date(NOW.getTime() + 186_000),
        lastError: code,
      });
    },
  );

  it("OAuth hatası sürerken peş peşe turlarda attempts hiç artmaz", async () => {
    store.claimDueJobs.mockResolvedValue([job({ attempts: 0 })]);
    zoho.updateFields.mockRejectedValue(new ZohoAuthError("oauth_invalid_code"));

    for (let i = 0; i < 20; i++) await run({ maxAttempts: 3 });

    expect(store.killJob).not.toHaveBeenCalled();
    for (const [arg] of store.rescheduleJob.mock.calls) {
      expect(arg).toMatchObject({ attempts: 0 });
    }
  });

  it("K3: OAuth bekleme süresi iş yaşıyla artar ve backoff.maxMs'te durur (sabit dakikada bir yoklama yok)", async () => {
    const old = job({ attempts: 0, createdAt: new Date(NOW.getTime() - 48 * 3_600_000) });
    store.claimDueJobs.mockResolvedValue([old]);
    zoho.updateFields.mockRejectedValue(new ZohoAuthError("oauth_invalid_code"));

    await run({ backoff: { baseMs: 60_000, maxMs: 1_800_000 } });

    expect(store.rescheduleJob).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        attempts: 0,
        nextAttemptAt: new Date(NOW.getTime() + 1_800_000),
      }),
    );
  });

  it("K3: yaştan hesaplanan bekleme tabandan (backoff.baseMs) küçükse taban uygulanır", async () => {
    // İş 31 dk yaşında (vadesi geldi): yaş/10 = 186 sn < taban 10 dk.
    store.claimDueJobs.mockResolvedValue([job()]);
    zoho.updateFields.mockRejectedValue(new ZohoAuthError("oauth_network"));

    await run({ backoff: { baseMs: 600_000, maxMs: 3_600_000 } });

    expect(store.rescheduleJob).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ nextAttemptAt: new Date(NOW.getTime() + 600_000) }),
    );
  });

  it("T-19/B12: kimlik hatası önekle değil sınıfla tanınır; oauth_ kodlu düz geçici hata hak tüketir", async () => {
    store.claimDueJobs.mockResolvedValue([job({ attempts: 7 })]);
    zoho.updateFields.mockRejectedValue(new ZohoTransientError("oauth_invalid_code"));

    await expect(run({ maxAttempts: 8 })).resolves.toMatchObject({ dead: 1, authBlocked: 0 });
  });

  it("Zoho API'den gelen geçici hata (oauth_ ile başlamayan) hâlâ hak tüketir", async () => {
    store.claimDueJobs.mockResolvedValue([job({ attempts: 7 })]);
    zoho.updateFields.mockRejectedValue(new ZohoTransientError("http_503"));

    await expect(run({ maxAttempts: 8 })).resolves.toMatchObject({ dead: 1, authBlocked: 0 });
  });

  it("son denemede de başarısızsa işi dead yapar", async () => {
    store.claimDueJobs.mockResolvedValue([job({ attempts: 4 })]);
    zoho.updateFields.mockRejectedValue(new ZohoTransientError("network"));

    await expect(run({ maxAttempts: 5 })).resolves.toMatchObject({ dead: 1 });

    expect(store.killJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      leaseVersion: 1,
      attempts: 5,
      lastError: "network",
    });
  });

  it("kalıcı Zoho hatasında yeniden denemeden dead yapar", async () => {
    zoho.updateFields.mockRejectedValue(new ZohoPermanentError("INVALID_DATA"));

    await expect(run()).resolves.toMatchObject({ dead: 1 });

    expect(store.killJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      leaseVersion: 1,
      attempts: 1,
      lastError: "zoho_INVALID_DATA",
    });
  });

  it("beklenmeyen hatanın mesajını last_error'a yazmaz (kişisel veri sızabilir)", async () => {
    zoho.updateFields.mockRejectedValue(new Error("detay: +90 sahte kisisel veri"));

    await run();

    expect(store.rescheduleJob.mock.calls[0]![0].lastError).toBe("Error");
  });

  it("bir işteki veritabanı hatası diğer işleri durdurmaz", async () => {
    store.claimDueJobs.mockResolvedValue([job(), job({ id: JOB_2 })]);
    store.findLastContact.mockRejectedValueOnce(new Error("db down"));

    await expect(run()).resolves.toMatchObject({ claimed: 2, done: 1, retried: 1 });
    expect(store.completeJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_2,
      leaseVersion: 1,
      zohoRef: "100000000000001",
    });
  });

  it("vadesi gelen iş yoksa Zoho'ya dokunmaz", async () => {
    store.claimDueJobs.mockResolvedValue([]);
    await expect(run()).resolves.toEqual({
      claimed: 0,
      done: 0,
      retried: 0,
      dead: 0,
      waiting: 0,
      leaseLost: 0,
      authBlocked: 0,
    });
    expect(zoho.updateFields).not.toHaveBeenCalled();
  });
});

describe("gizlilik: mesaj içeriği Zoho'ya sızmaz (uçtan uca, sahte fetch)", () => {
  it("depo fazladan içerik alanları döndürse bile giden gövde yalnızca iki alandır", async () => {
    // Sahte, kasıtlı olarak sızıntı denemesi: depo satırına yasak alanlar eklenmiş.
    const leaky = {
      ...LAST,
      content: "SAHTE-MESAJ-METNI",
      caption: "SAHTE-CAPTION",
      mediaUrl: "https://cdn.example.test/SAHTE-MEDYA",
      storageKey: "meta-media/SAHTE",
      phone: "+900000000000",
      chatId: CHAT,
    } as LastContact;
    store.findLastContact.mockResolvedValue(leaky);

    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ data: [{ code: "SUCCESS", details: { id: "1" } }] }), {
        status: 200,
      }),
    );
    const realClient = createZohoRecordsApi({
      apiBase: "https://zoho.example.test/crm/vX",
      getAccessToken: async () => "sahte-zoho-token",
      fetchImpl,
    });

    await runFieldSyncJobs({
      store,
      zoho: realClient,
      mapping: MAPPING,
      now: () => NOW,
      batchSize: 10,
      leaseSeconds: 600,
      maxAttempts: 5,
      backoff: BACKOFF,
      noTargetRetryMs: 1_800_000,
      heartbeatIntervalMs: 200_000,
    });

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).not.toContain("Notes");
    expect(init?.method).toBe("PUT");
    const body = String(init?.body);
    expect(JSON.parse(body)).toEqual({
      data: [
        { Ornek_Zaman: "2026-12-03T07:20:00+00:00", Ornek_Yon: "Gelen", id: "100000000000001" },
      ],
    });
    for (const secret of [
      "SAHTE-MESAJ-METNI",
      "SAHTE-CAPTION",
      "SAHTE-MEDYA",
      "SAHTE",
      "+900000000000",
      CHAT,
    ]) {
      expect(body).not.toContain(secret);
    }
  });
});

/**
 * Bellekte, gerçek SQL'in lease çitleme anlamını taklit eden depo: claim
 * sürümü artırır; complete/reschedule/kill yalnızca running + aynı sürümde yazar.
 */
class FencedStore implements FieldSyncJobStore {
  status: "pending" | "running" | "done" | "dead" = "pending";
  version = 0;
  zohoRef: string | null = null;
  lastError: string | null = null;
  attempts = 0;

  async claimDueJobs(): Promise<ClaimedFieldSyncJob[]> {
    this.status = "running";
    this.version += 1;
    return [job({ leaseVersion: this.version, attempts: this.attempts })];
  }
  async findTarget() {
    return { zohoModule: "Leads", zohoId: "100000000000001" };
  }
  /** Test: findLastContact bu söz çözülene kadar bekler (öncül sorgu gecikmesi). */
  gate: Promise<void> | null = null;
  async findLastContact() {
    if (this.gate) await this.gate;
    return LAST;
  }
  private holds(leaseVersion: number): boolean {
    return this.status === "running" && this.version === leaseVersion;
  }
  async renewLease(input: { id: string; leaseVersion: number }) {
    return this.holds(input.leaseVersion);
  }
  async completeJob(input: { id: string; leaseVersion: number; zohoRef: string | null }) {
    if (!this.holds(input.leaseVersion)) return false;
    this.status = "done";
    this.zohoRef = input.zohoRef;
    this.lastError = null;
    return true;
  }
  async rescheduleJob(input: {
    id: string;
    leaseVersion: number;
    attempts: number;
    nextAttemptAt: Date;
    lastError: string | null;
  }) {
    if (!this.holds(input.leaseVersion)) return false;
    this.status = "pending";
    this.attempts = input.attempts;
    this.lastError = input.lastError;
    return true;
  }
  async killJob(input: { id: string; leaseVersion: number; attempts: number; lastError: string }) {
    if (!this.holds(input.leaseVersion)) return false;
    this.status = "dead";
    this.lastError = input.lastError;
    return true;
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function runWith(fenced: FieldSyncJobStore, api: ZohoRecordsApi, heartbeatIntervalMs = 200_000) {
  return runFieldSyncJobs({
    store: fenced,
    zoho: api,
    mapping: MAPPING,
    now: () => NOW,
    batchSize: 10,
    leaseSeconds: 600,
    maxAttempts: 5,
    backoff: BACKOFF,
    noTargetRetryMs: 1_800_000,
    heartbeatIntervalMs,
  });
}

describe("lease çitleme (fencing)", () => {
  it("eski worker, işi devralan yeni worker'ın sonucunu ezemez (başarı sonrası)", async () => {
    const fenced = new FencedStore();
    const slow = deferred<{ recordId: string }>();
    const apiA: ZohoRecordsApi = { updateFields: vi.fn(() => slow.promise) };
    const apiB: ZohoRecordsApi = {
      updateFields: vi.fn(async () => ({ recordId: "B-KAYDI" })),
    };

    // Worker A işi alır (sürüm 1) ve Zoho çağrısında takılır.
    const runA = runWith(fenced, apiA);
    await vi.waitFor(() => expect(apiA.updateFields).toHaveBeenCalled());

    // Lease dolmuş sayılır; worker B işi devralır (sürüm 2) ve bitirir.
    const resultB = await runWith(fenced, apiB);
    expect(resultB).toMatchObject({ done: 1, leaseLost: 0 });
    expect(fenced.status).toBe("done");
    expect(fenced.zohoRef).toBe("B-KAYDI");

    // A'nın gecikmiş çağrısı şimdi döner: sonucu yazılamaz.
    slow.resolve({ recordId: "A-KAYDI" });
    const resultA = await runA;
    expect(resultA).toMatchObject({ done: 0, leaseLost: 1 });
    expect(fenced.status).toBe("done");
    expect(fenced.zohoRef).toBe("B-KAYDI");
  });

  it("eski worker'ın geç hatası, yeni worker'ın done sonucunu pending/dead yapamaz", async () => {
    const fenced = new FencedStore();
    const slow = deferred<{ recordId: string }>();
    const apiA: ZohoRecordsApi = { updateFields: vi.fn(() => slow.promise) };
    const apiB: ZohoRecordsApi = { updateFields: vi.fn(async () => ({ recordId: "B-KAYDI" })) };

    const runA = runWith(fenced, apiA);
    await vi.waitFor(() => expect(apiA.updateFields).toHaveBeenCalled());
    await runWith(fenced, apiB);

    slow.reject(new ZohoPermanentError("INVALID_DATA"));
    await expect(runA).resolves.toMatchObject({ dead: 0, retried: 0, leaseLost: 1 });
    expect(fenced.status).toBe("done");
    expect(fenced.lastError).toBeNull();
  });

  it("claim sürümü artırır; eski sürümle yazma reddedilir, yenisiyle kabul edilir", async () => {
    const fenced = new FencedStore();
    const [first] = await fenced.claimDueJobs();
    const [second] = await fenced.claimDueJobs();
    expect(second!.leaseVersion).toBe(first!.leaseVersion + 1);
    await expect(
      fenced.completeJob({ id: JOB_1, leaseVersion: first!.leaseVersion, zohoRef: "x" }),
    ).resolves.toBe(false);
    await expect(
      fenced.completeJob({ id: JOB_1, leaseVersion: second!.leaseVersion, zohoRef: "x" }),
    ).resolves.toBe(true);
  });

  it("çağrı sürerken lease düzenli yenilenir", async () => {
    vi.useFakeTimers();
    try {
      const slow = deferred<{ recordId: string }>();
      zoho.updateFields.mockImplementation(() => slow.promise);
      const running = runWith(store, zoho, 1_000);
      await vi.advanceTimersByTimeAsync(3_500);
      expect(store.renewLease.mock.calls.length).toBeGreaterThanOrEqual(3);
      expect(store.renewLease).toHaveBeenCalledWith({ id: JOB_1, leaseVersion: 1 });
      slow.resolve({ recordId: "1" });
      await expect(running).resolves.toMatchObject({ done: 1 });
      const calls = store.renewLease.mock.calls.length;
      await vi.advanceTimersByTimeAsync(5_000);
      expect(store.renewLease.mock.calls.length).toBe(calls); // iş bitince yenileme durur
    } finally {
      vi.useRealTimers();
    }
  });

  it("durum yazımı reddedilirse (lease kayıp) iş leaseLost sayılır ve hata zinciri yeniden yazmaz", async () => {
    store.completeJob.mockResolvedValue(false);
    await expect(run()).resolves.toMatchObject({ done: 0, leaseLost: 1 });
    expect(store.rescheduleJob).not.toHaveBeenCalled();
    expect(store.killJob).not.toHaveBeenCalled();
  });
});

describe("lease bekçisi: erken başlangıç, preflight, temizlik", () => {
  const noCalls = () => {
    expect(store.completeJob).not.toHaveBeenCalled();
    expect(store.rescheduleJob).not.toHaveBeenCalled();
    expect(store.killJob).not.toHaveBeenCalled();
  };

  it("heartbeat claim edilir edilmez başlar; hedef/son mesaj sorguları sürerken de yenilenir", async () => {
    vi.useFakeTimers();
    try {
      const slow = deferred<{ zohoModule: string; zohoId: string }>();
      store.findTarget.mockImplementation(() => slow.promise);
      const running = runWith(store, zoho, 1_000);
      await vi.advanceTimersByTimeAsync(2_500);
      // Zoho çağrısına henüz gelinmedi, ama lease zaten yenileniyor.
      expect(zoho.updateFields).not.toHaveBeenCalled();
      expect(store.renewLease.mock.calls.length).toBeGreaterThanOrEqual(2);
      slow.resolve({ zohoModule: "Leads", zohoId: "100000000000001" });
      await expect(running).resolves.toMatchObject({ done: 1 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("öncül sorgular lease'i aşarsa (heartbeat kaybı görür) Zoho isteği hiç gönderilmez", async () => {
    vi.useFakeTimers();
    try {
      const slow = deferred<LastContact | null>();
      store.findLastContact.mockImplementation(() => slow.promise);
      store.renewLease.mockResolvedValue(false);
      const running = runWith(store, zoho, 1_000);
      await vi.advanceTimersByTimeAsync(1_500);
      slow.resolve(LAST);
      await expect(running).resolves.toMatchObject({ leaseLost: 1, done: 0, retried: 0, dead: 0 });
      expect(zoho.updateFields).not.toHaveBeenCalled();
      noCalls();
    } finally {
      vi.useRealTimers();
    }
  });

  it("heartbeat kaybı henüz görmediyse bile preflight reddederse Zoho isteği gönderilmez", async () => {
    const fenced = new FencedStore();
    let release!: () => void;
    fenced.gate = new Promise<void>((r) => (release = r));
    const apiA: ZohoRecordsApi = { updateFields: vi.fn(async () => ({ recordId: "A-KAYDI" })) };
    const apiB: ZohoRecordsApi = { updateFields: vi.fn(async () => ({ recordId: "B-KAYDI" })) };

    // A claim eder (sürüm 1) ve son mesaj sorgusunda takılır (heartbeat 200 sn: tetiklenmez).
    const runA = runWith(fenced, apiA);
    await vi.waitFor(() => expect(fenced.status).toBe("running"));
    // Lease dolmuş sayılır; B devralır (sürüm 2) ve bitirir.
    fenced.gate = null;
    await runWith(fenced, apiB);
    expect(fenced.zohoRef).toBe("B-KAYDI");

    release(); // A'nın sorgusu şimdi döner
    await expect(runA).resolves.toMatchObject({ leaseLost: 1, done: 0 });
    expect(apiA.updateFields).not.toHaveBeenCalled(); // preflight engelledi
    expect(fenced.status).toBe("done");
    expect(fenced.zohoRef).toBe("B-KAYDI"); // yeni sahibin sonucu ezilmedi
  });

  it("preflight yenilemesi başarısızsa hiçbir DB sonuç yazılmaz ve Zoho çağrılmaz", async () => {
    store.renewLease.mockResolvedValue(false);
    await expect(run()).resolves.toMatchObject({ leaseLost: 1, done: 0, retried: 0, dead: 0 });
    expect(zoho.updateFields).not.toHaveBeenCalled();
    noCalls();
  });

  it("yenileme hata fırlatırsa sahiplik kanıtlanamaz: Zoho çağrılmaz, DB yazılmaz", async () => {
    store.renewLease.mockRejectedValue(new Error("db down"));
    await expect(run()).resolves.toMatchObject({ leaseLost: 1 });
    expect(zoho.updateFields).not.toHaveBeenCalled();
    noCalls();
  });

  it("çağrı sürerken heartbeat reddedilirse sinyal iptal edilir ve hiçbir DB sonuç yazılmaz", async () => {
    vi.useFakeTimers();
    try {
      let signal: AbortSignal | undefined;
      zoho.updateFields.mockImplementation(
        ({ signal: sig }) =>
          new Promise((_, reject) => {
            signal = sig;
            sig?.addEventListener("abort", () => reject(new Error("iptal")));
          }),
      );
      // İlk yenileme (preflight) geçer; sonraki heartbeat reddedilir.
      store.renewLease.mockResolvedValueOnce(true).mockResolvedValue(false);

      const running = runWith(store, zoho, 1_000);
      await vi.advanceTimersByTimeAsync(1_500);

      await expect(running).resolves.toMatchObject({ leaseLost: 1, done: 0, retried: 0, dead: 0 });
      expect(zoho.updateFields).toHaveBeenCalledTimes(1);
      expect(signal?.aborted).toBe(true);
      noCalls();
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["başarıyla biten", async () => undefined],
    [
      "geçici hatayla biten",
      async () => {
        zoho.updateFields.mockRejectedValue(new ZohoTransientError("http_503"));
      },
    ],
    [
      "kalıcı hatayla biten",
      async () => {
        zoho.updateFields.mockRejectedValue(new ZohoPermanentError("INVALID_DATA"));
      },
    ],
    [
      "lease kaybıyla biten",
      async () => {
        store.renewLease.mockResolvedValue(false);
      },
    ],
    [
      "hedefi olmayan",
      async () => {
        store.findTarget.mockResolvedValue(null);
      },
    ],
  ])("%s işte heartbeat iş bitince durur", async (_label, arrange) => {
    vi.useFakeTimers();
    try {
      await arrange();
      await runWith(store, zoho, 1_000);
      const calls = store.renewLease.mock.calls.length;
      await vi.advanceTimersByTimeAsync(10_000);
      expect(store.renewLease.mock.calls.length).toBe(calls);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("sıradaki işler de claim anından itibaren yenilenir ve hepsi bitince durur", async () => {
    vi.useFakeTimers();
    try {
      store.claimDueJobs.mockResolvedValue([job(), job({ id: JOB_2 })]);
      const slow = deferred<{ recordId: string }>();
      zoho.updateFields.mockImplementationOnce(() => slow.promise);
      const running = runWith(store, zoho, 1_000);
      await vi.advanceTimersByTimeAsync(2_500);
      // İlk iş Zoho'da beklerken, sıradaki JOB_2'nin lease'i de yenileniyor.
      expect(store.renewLease.mock.calls.some(([input]) => input.id === JOB_2)).toBe(true);
      slow.resolve({ recordId: "1" });
      await expect(running).resolves.toMatchObject({ done: 2 });
      const calls = store.renewLease.mock.calls.length;
      await vi.advanceTimersByTimeAsync(10_000);
      expect(store.renewLease.mock.calls.length).toBe(calls);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("eski worker, yeni lease sahibinin sonucunu ezemez (tüm yazma yolları)", async () => {
    const fenced = new FencedStore();
    const slow = deferred<{ recordId: string }>();
    const apiA: ZohoRecordsApi = { updateFields: vi.fn(() => slow.promise) };
    const apiB: ZohoRecordsApi = { updateFields: vi.fn(async () => ({ recordId: "B-KAYDI" })) };

    const runA = runWith(fenced, apiA);
    await vi.waitFor(() => expect(apiA.updateFields).toHaveBeenCalled());
    await runWith(fenced, apiB);

    slow.reject(new ZohoTransientError("http_503")); // A geç ve hatalı döner
    await expect(runA).resolves.toMatchObject({ retried: 0, dead: 0, leaseLost: 1 });
    expect(fenced.status).toBe("done");
    expect(fenced.zohoRef).toBe("B-KAYDI");
    expect(fenced.attempts).toBe(0);
  });
});
