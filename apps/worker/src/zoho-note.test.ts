import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ZohoPermanentError,
  ZohoRateLimitError,
  ZohoTransientError,
  type ZohoNotesApi,
} from "./zoho-client.js";
import {
  backoffDelayMs,
  buildNoteContent,
  NOTE_WINDOW_MS,
  runNoteJobs,
  type ClaimedNoteJob,
  type NoteJobStore,
  type WindowSummaryRow,
} from "./zoho-note.js";

// Yalnızca sahte kimlikler; gerçek Zoho'ya istek atılmaz.
const ORG = "00000000-0000-4000-8000-000000000001";
const CHAT = "00000000-0000-4000-8000-0000000000f1";
const JOB_1 = "00000000-0000-4000-8000-0000000000a1";
const JOB_2 = "00000000-0000-4000-8000-0000000000a2";
const CREATED = new Date("2026-12-03T07:00:00.000Z"); // 10:00 Europe/Istanbul
const NOW = new Date("2026-12-03T07:31:00.000Z");
const BACKOFF = { baseMs: 60_000, maxMs: 3_600_000 };

const ROWS: WindowSummaryRow[] = [
  {
    direction: "in",
    messageType: "text",
    count: 2,
    mediaCount: 0,
    firstSentAt: new Date("2026-12-03T07:02:00.000Z"),
    lastSentAt: new Date("2026-12-03T07:20:00.000Z"),
  },
  {
    direction: "in",
    messageType: "image",
    count: 1,
    mediaCount: 1,
    firstSentAt: new Date("2026-12-03T07:05:00.000Z"),
    lastSentAt: new Date("2026-12-03T07:05:00.000Z"),
  },
  {
    direction: "out",
    messageType: "text",
    count: 1,
    mediaCount: 0,
    firstSentAt: new Date("2026-12-03T07:25:00.000Z"),
    lastSentAt: new Date("2026-12-03T07:25:00.000Z"),
  },
];

function job(overrides: Partial<ClaimedNoteJob> = {}): ClaimedNoteJob {
  return {
    id: JOB_1,
    organizationId: ORG,
    chatId: CHAT,
    attempts: 0,
    createdAt: CREATED,
    ...overrides,
  };
}

function fakeStore(jobs: ClaimedNoteJob[] = [job()]) {
  return {
    claimDueNoteJobs: vi.fn<NoteJobStore["claimDueNoteJobs"]>(async () => jobs),
    findNoteTarget: vi.fn<NoteJobStore["findNoteTarget"]>(async () => ({
      zohoModule: "Leads",
      zohoId: "100000000000001",
    })),
    summarizeWindow: vi.fn<NoteJobStore["summarizeWindow"]>(async () => ROWS),
    completeJob: vi.fn<NoteJobStore["completeJob"]>(async () => undefined),
    rescheduleJob: vi.fn<NoteJobStore["rescheduleJob"]>(async () => undefined),
    killJob: vi.fn<NoteJobStore["killJob"]>(async () => undefined),
  } satisfies NoteJobStore;
}

function fakeZoho() {
  return {
    createNote: vi.fn<ZohoNotesApi["createNote"]>(async () => ({ noteId: "200000000000001" })),
  };
}

let store: ReturnType<typeof fakeStore>;
let zoho: ReturnType<typeof fakeZoho>;

function run(overrides: { maxAttempts?: number } = {}) {
  return runNoteJobs({
    store,
    zoho,
    now: () => NOW,
    batchSize: 10,
    leaseSeconds: 600,
    maxAttempts: overrides.maxAttempts ?? 5,
    backoff: BACKOFF,
    noTargetRetryMs: 1_800_000,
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

describe("buildNoteContent", () => {
  it("yalnızca metadata içerir: pencere, sayılar, türler, medya, sohbet kimliği", () => {
    const note = buildNoteContent({
      chatId: CHAT,
      from: CREATED,
      to: new Date(CREATED.getTime() + NOTE_WINDOW_MS),
      rows: ROWS,
    });

    expect(note.title).toBe("WhatsApp özeti 03.12.2026 10:00–10:30");
    expect(note.content).toContain("Pencere: 03.12.2026 10:00 – 10:30 (Europe/Istanbul)");
    expect(note.content).toContain("Gelen: 3 mesaj (image: 1, text: 2)");
    expect(note.content).toContain("Giden: 1 mesaj (text: 1)");
    expect(note.content).toContain("Medya: 1 dosya");
    expect(note.content).toContain("İlk / son mesaj: 10:02 / 10:25");
    expect(note.content).toContain(`Sohbet: ${CHAT}`);
  });

  it("giden mesaj yoksa sıfır yazar", () => {
    const note = buildNoteContent({
      chatId: CHAT,
      from: CREATED,
      to: new Date(CREATED.getTime() + NOTE_WINDOW_MS),
      rows: ROWS.slice(0, 1),
    });
    expect(note.content).toContain("Giden: 0 mesaj");
  });
});

describe("runNoteJobs", () => {
  it("vadesi gelen işi alır, 30 dk penceresini özetler, Zoho'ya not yazar ve done yapar", async () => {
    await expect(run()).resolves.toEqual({ claimed: 1, done: 1, retried: 0, dead: 0, waiting: 0 });

    expect(store.claimDueNoteJobs).toHaveBeenCalledExactlyOnceWith({
      limit: 10,
      leaseSeconds: 600,
    });
    expect(store.summarizeWindow).toHaveBeenCalledExactlyOnceWith({
      organizationId: ORG,
      chatId: CHAT,
      from: CREATED,
      to: new Date(CREATED.getTime() + 30 * 60_000),
    });
    expect(zoho.createNote).toHaveBeenCalledExactlyOnceWith({
      module: "Leads",
      recordId: "100000000000001",
      title: expect.stringContaining("WhatsApp özeti"),
      content: expect.stringContaining(`Sohbet: ${CHAT}`),
    });
    expect(store.completeJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      zohoRef: "200000000000001",
    });
  });

  it.each(["Leads", "Contacts"])("K4: %s modülüne yazar", async (module) => {
    store.findNoteTarget.mockResolvedValue({ zohoModule: module, zohoId: "1" });
    await run();
    expect(zoho.createNote.mock.calls[0]![0].module).toBe(module);
  });

  it("desteklenmeyen modülde Zoho'ya gitmeden işi dead yapar", async () => {
    store.findNoteTarget.mockResolvedValue({ zohoModule: "Deals", zohoId: "1" });

    await expect(run()).resolves.toMatchObject({ dead: 1 });

    expect(zoho.createNote).not.toHaveBeenCalled();
    expect(store.killJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      attempts: 0,
      lastError: "unsupported_module",
    });
  });

  it("sohbet hastaya bağlı değilse denemeyi saymadan bekletir", async () => {
    store.findNoteTarget.mockResolvedValue(null);

    await expect(run()).resolves.toMatchObject({ waiting: 1 });

    expect(zoho.createNote).not.toHaveBeenCalled();
    expect(store.rescheduleJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      attempts: 0,
      nextAttemptAt: new Date(NOW.getTime() + 1_800_000),
      lastError: "no_patient_link",
    });
  });

  it("pencere henüz kapanmadıysa pencere sonuna erteler (deneme sayılmaz)", async () => {
    store.claimDueNoteJobs.mockResolvedValue([
      job({ createdAt: new Date(NOW.getTime() - 60_000) }),
    ]);

    await expect(run()).resolves.toMatchObject({ waiting: 1 });

    expect(store.summarizeWindow).not.toHaveBeenCalled();
    expect(store.rescheduleJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      attempts: 0,
      nextAttemptAt: new Date(NOW.getTime() - 60_000 + NOTE_WINDOW_MS),
      lastError: null,
    });
  });

  it("pencerede mesaj yoksa not yazmadan done yapar", async () => {
    store.summarizeWindow.mockResolvedValue([]);

    await expect(run()).resolves.toMatchObject({ done: 1 });

    expect(zoho.createNote).not.toHaveBeenCalled();
    expect(store.completeJob).toHaveBeenCalledExactlyOnceWith({ id: JOB_1, zohoRef: null });
  });

  it("geçici hatada attempts artar, üstel beklemeyle next_attempt_at güncellenir", async () => {
    store.claimDueNoteJobs.mockResolvedValue([job({ attempts: 2 })]);
    zoho.createNote.mockRejectedValue(new ZohoTransientError("http_503"));

    await expect(run()).resolves.toMatchObject({ retried: 1 });

    expect(store.rescheduleJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      attempts: 3,
      nextAttemptAt: new Date(NOW.getTime() + 240_000),
      lastError: "http_503",
    });
  });

  it("429'da Retry-After üstel beklemeden uzunsa onu kullanır ve kalan işleri erteler", async () => {
    store.claimDueNoteJobs.mockResolvedValue([job(), job({ id: JOB_2, attempts: 1 })]);
    zoho.createNote.mockRejectedValueOnce(new ZohoRateLimitError(300_000));

    await expect(run()).resolves.toMatchObject({ retried: 1, waiting: 1 });

    expect(zoho.createNote).toHaveBeenCalledTimes(1);
    expect(store.rescheduleJob.mock.calls).toEqual([
      [
        {
          id: JOB_1,
          attempts: 1,
          nextAttemptAt: new Date(NOW.getTime() + 300_000),
          lastError: "rate_limited",
        },
      ],
      // Denenmeyen iş: attempts değişmez, aynı zamana ertelenir.
      [
        {
          id: JOB_2,
          attempts: 1,
          nextAttemptAt: new Date(NOW.getTime() + 300_000),
          lastError: "rate_limited",
        },
      ],
    ]);
  });

  it("429'da Retry-After yoksa üstel bekleme kullanılır", async () => {
    zoho.createNote.mockRejectedValue(new ZohoRateLimitError(null));
    await run();
    expect(store.rescheduleJob.mock.calls[0]![0].nextAttemptAt).toEqual(
      new Date(NOW.getTime() + 60_000),
    );
  });

  it("son denemede de başarısızsa işi dead yapar", async () => {
    store.claimDueNoteJobs.mockResolvedValue([job({ attempts: 4 })]);
    zoho.createNote.mockRejectedValue(new ZohoTransientError("network"));

    await expect(run({ maxAttempts: 5 })).resolves.toMatchObject({ dead: 1 });

    expect(store.killJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      attempts: 5,
      lastError: "network",
    });
  });

  it("kalıcı Zoho hatasında yeniden denemeden dead yapar", async () => {
    zoho.createNote.mockRejectedValue(new ZohoPermanentError("INVALID_DATA"));

    await expect(run()).resolves.toMatchObject({ dead: 1 });

    expect(store.killJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_1,
      attempts: 1,
      lastError: "zoho_INVALID_DATA",
    });
  });

  it("beklenmeyen hatanın mesajını last_error'a yazmaz (kişisel veri sızabilir)", async () => {
    zoho.createNote.mockRejectedValue(new Error("detay: +90 sahte kisisel veri"));

    await run();

    expect(store.rescheduleJob.mock.calls[0]![0].lastError).toBe("Error");
  });

  it("bir işteki veritabanı hatası diğer işleri durdurmaz", async () => {
    store.claimDueNoteJobs.mockResolvedValue([job(), job({ id: JOB_2 })]);
    store.summarizeWindow.mockRejectedValueOnce(new Error("db down"));

    await expect(run()).resolves.toMatchObject({ claimed: 2, done: 1, retried: 1 });
    expect(store.completeJob).toHaveBeenCalledExactlyOnceWith({
      id: JOB_2,
      zohoRef: "200000000000001",
    });
  });

  it("vadesi gelen iş yoksa Zoho'ya dokunmaz", async () => {
    store.claimDueNoteJobs.mockResolvedValue([]);
    await expect(run()).resolves.toEqual({ claimed: 0, done: 0, retried: 0, dead: 0, waiting: 0 });
    expect(zoho.createNote).not.toHaveBeenCalled();
  });
});
