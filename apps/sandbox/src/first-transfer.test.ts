import { describe, expect, it, vi } from "vitest";

import {
  clip,
  createFirstTransfer,
  readTransferConfig,
  stamp,
  type TransferMessage,
  type TransferState,
} from "./first-transfer.js";
import type { JsonFile } from "./json-file.js";
import { ZohoError } from "./zoho.js";

// Yalnız sahte içerik.
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]);
const at = (minute: number) => new Date(Date.UTC(2026, 11, 1, 9, minute));

const text = (id: string, minute: number, body = `sahte mesaj ${id}`): TransferMessage => ({
  id,
  sentAt: at(minute),
  text: body,
  media: null,
});
const image = (id: string, minute: number, key = `k${id}`): TransferMessage => ({
  id,
  sentAt: at(minute),
  text: null,
  media: { key, mime: "image/png", fileName: null },
});

function memoryFile(initial: TransferState = {}) {
  let value = structuredClone(initial);
  const file: JsonFile<TransferState> = {
    load: () => structuredClone(value),
    save: (v) => (value = structuredClone(v)),
  };
  return { file, value: () => value };
}

function setup(
  messages: TransferMessage[],
  opts: {
    file?: ReturnType<typeof memoryFile>;
    allowed?: () => boolean;
    config?: Partial<ReturnType<typeof readTransferConfig>>;
    media?: Record<string, Buffer>;
  } = {},
) {
  let time = Date.UTC(2026, 11, 1, 10);
  const calls: string[] = [];
  const zoho = {
    createNote: vi.fn(async (leadId: string, note: { title: string; content: string }) => {
      calls.push(`not ${leadId} ${note.content}`);
      return "n";
    }),
    uploadAttachment: vi.fn(async (leadId: string, file: { name: string }) => {
      calls.push(`ek ${leadId} ${file.name}`);
      return "a";
    }),
  };
  const until = vi.fn();
  const file = opts.file ?? memoryFile();
  const logError = vi.fn();
  const transfer = createFirstTransfer({
    file: file.file,
    source: {
      firstInbound: async (_chatId, u, limit) => {
        until(u);
        return {
          name: "Sahte Kişi",
          messages: messages.filter((m) => m.sentAt <= u).slice(0, limit),
        };
      },
    },
    zoho,
    readMedia: async (key) => {
      const data = opts.media?.[key] ?? PNG;
      return data;
    },
    config: { ...readTransferConfig({}), ...opts.config },
    logError,
    ...(opts.allowed && { allowed: opts.allowed }),
    now: () => time,
  });
  return { transfer, zoho, calls, file, logError, advance: (ms: number) => (time += ms), until };
}

describe("ilk aktarım (K40)", () => {
  it("yalnız kuyruğa alınan (yeni açılan) Lead'e yazar; kuyruk yoksa hiçbir şey gitmez", async () => {
    const { transfer, zoho } = setup([text("m1", 1)]);
    await transfer.run();
    expect(zoho.createNote).not.toHaveBeenCalled();
    expect(zoho.uploadAttachment).not.toHaveBeenCalled();
  });

  it("ilk N mesajı ve ilk M görseli eski → yeni sırayla yazar, başlık ve tarih biçimi", async () => {
    const messages = [
      text("m1", 1),
      image("m2", 2),
      text("m3", 3),
      image("m4", 4),
      text("m5", 5),
      image("m6", 6),
    ];
    const { transfer, calls, zoho } = setup(messages, { config: { messages: 2, media: 1 } });
    transfer.enqueue("c1", "L1");
    await transfer.run();
    expect(calls).toEqual([
      "not L1 [01.12.2026 12:01] sahte mesaj m1",
      "ek L1 whatsapp-gorsel.png",
      "not L1 [01.12.2026 12:03] sahte mesaj m3",
    ]);
    expect(zoho.createNote.mock.calls[0]![1].title).toBe("WhatsApp - Sahte Kişi");
    expect(transfer.status()).toEqual({ pending: 0, failed: 0 });
  });

  it("sınır anı verilirse (DB saati) uygulama saati yerine o kullanılır", async () => {
    const { transfer, until } = setup([text("m1", 1)]);
    const dbTime = new Date("2026-12-01T12:00:05.000Z");
    transfer.enqueue("c1", "L1", dbTime);
    await transfer.run();
    expect(until).toHaveBeenCalledWith(dbTime);
  });

  it("sınır anı verilmezse uygulama saati kullanılır", async () => {
    const { transfer, until } = setup([text("m1", 1)]);
    transfer.enqueue("c1", "L1");
    await transfer.run();
    expect(until.mock.calls[0]![0]).toBeInstanceOf(Date);
    expect(until).toHaveBeenCalledTimes(1);
  });

  it("geçersiz sınır anı (Invalid Date) aktarımı düşürmez; uygulama saatine dönülür", async () => {
    const { transfer, until } = setup([text("m1", 1)]);
    transfer.enqueue("c1", "L1", new Date("geçersiz"));
    await transfer.run();
    expect(until).toHaveBeenCalledTimes(1);
    expect(Number.isNaN((until.mock.calls[0]![0] as Date).getTime())).toBe(false);
    expect(transfer.status()).toEqual({ pending: 0, failed: 0 });
  });

  it("çift aktarım yok: ikinci tur ve ikinci enqueue hiçbir şey göndermez", async () => {
    const { transfer, zoho } = setup([text("m1", 1), image("m2", 2)]);
    transfer.enqueue("c1", "L1");
    await transfer.run();
    transfer.enqueue("c1", "L2");
    await transfer.run();
    expect(zoho.createNote).toHaveBeenCalledOnce();
    expect(zoho.uploadAttachment).toHaveBeenCalledOnce();
  });

  it("Lead açıldıktan sonra gelen mesajlar Zoho'ya gitmez", async () => {
    const { transfer, until } = setup([text("m1", 1)]);
    transfer.enqueue("c1", "L1");
    await transfer.run();
    // Kaynağa açılış anı sınır olarak verilir; sonradan gelenler sorguya girmez.
    expect(until).toHaveBeenCalledWith(new Date(Date.UTC(2026, 11, 1, 10)));
  });

  it("yeniden başlatmada devam eder; yarıda kalan (uçuşta) öğe tekrarlanmaz", async () => {
    const file = memoryFile({
      c1: {
        leadId: "L1",
        at: new Date(Date.UTC(2026, 11, 1, 10)).toISOString(),
        done: ["m1:not"],
        failed: {},
        tries: {},
        inflight: "m2:not",
        retryAt: 0,
        finished: false,
      },
    });
    const { transfer, calls } = setup([text("m1", 1), text("m2", 2), text("m3", 3)], { file });
    await transfer.run();
    expect(calls).toEqual(["not L1 [01.12.2026 12:03] sahte mesaj m3"]);
    expect(file.value().c1!.failed).toEqual({ "m2:not": "belirsiz" });
    expect(transfer.status()).toEqual({ pending: 0, failed: 1 });
  });

  it("kalıcı Zoho hatasında öğeyi atlar ve kodu yazar; tur kilitlenmez", async () => {
    const { transfer, zoho, file, logError } = setup([text("m1", 1), text("m2", 2)]);
    zoho.createNote.mockRejectedValueOnce(new ZohoError("INVALID_DATA", false, 400));
    transfer.enqueue("c1", "L1");
    await transfer.run();
    expect(zoho.createNote).toHaveBeenCalledTimes(2);
    expect(file.value().c1!.failed).toEqual({ "m1:not": "INVALID_DATA" });
    expect(file.value().c1!.finished).toBe(true);
    // Log yalnız güvenli kod taşır (metin yok).
    expect(logError).toHaveBeenCalledWith("ilk_aktarim", "INVALID_DATA");
  });

  it("429/5xx'te sonra yeniden dener; bayrak tamamlanınca kapanır", async () => {
    const { transfer, zoho, advance } = setup([text("m1", 1), text("m2", 2)]);
    zoho.createNote.mockRejectedValueOnce(new ZohoError("INTERNAL_ERROR", true, 500));
    transfer.enqueue("c1", "L1");
    await transfer.run();
    expect(transfer.status().pending).toBe(1);
    await transfer.run(); // bekleme süresi dolmadan denenmez
    expect(zoho.createNote).toHaveBeenCalledOnce();
    advance(3_600_000);
    await transfer.run();
    expect(zoho.createNote).toHaveBeenCalledTimes(3);
    expect(transfer.status()).toEqual({ pending: 0, failed: 0 });
  });

  it("geçici hata 5 kez sürerse vazgeçer ve sıradakine geçer", async () => {
    const { transfer, zoho, advance, file } = setup([text("m1", 1), text("m2", 2)]);
    zoho.createNote.mockImplementation(async (_l, note) => {
      if (note.content.includes("m1")) throw new ZohoError("TOO_MANY_REQUESTS", false, 429);
      return "n";
    });
    transfer.enqueue("c1", "L1");
    for (let i = 0; i < 6; i++) {
      await transfer.run();
      advance(3_600_000);
    }
    expect(file.value().c1!.failed).toEqual({ "m1:not": "TOO_MANY_REQUESTS" });
    expect(file.value().c1!.done).toEqual(["m2:not"]);
  });

  it("kapatma anahtarı tur ortasında açılırsa kalan öğeler gitmez, sonra devam eder", async () => {
    let on = false;
    const { transfer, zoho, calls } = setup([text("m1", 1), text("m2", 2), text("m3", 3)], {
      allowed: () => !on,
    });
    zoho.createNote.mockImplementationOnce(async () => {
      on = true;
      return "n";
    });
    transfer.enqueue("c1", "L1");
    await transfer.run();
    expect(zoho.createNote).toHaveBeenCalledOnce();
    expect(transfer.status().pending).toBe(1);
    on = false;
    await transfer.run();
    expect(zoho.createNote).toHaveBeenCalledTimes(3);
    expect(calls.length).toBe(2); // ilk çağrı sahte uygulamaya gitti
  });

  it("kill_switch veya oauth hatası deneme hakkı tüketmez, turu durdurur", async () => {
    const { transfer, zoho, file } = setup([text("m1", 1)]);
    zoho.createNote.mockRejectedValueOnce(new ZohoError("kill_switch"));
    transfer.enqueue("c1", "L1");
    transfer.enqueue("c2", "L2");
    await transfer.run();
    expect(zoho.createNote).toHaveBeenCalledOnce();
    expect(file.value().c1!.tries).toEqual({});
    await transfer.run();
    expect(transfer.status()).toEqual({ pending: 0, failed: 0 });
  });

  it("deneme hesabı doğrulanmadıysa (trial-guard) hiçbir şey gitmez", async () => {
    const { transfer, zoho } = setup([text("m1", 1), image("m2", 2)], { allowed: () => false });
    transfer.enqueue("c1", "L1");
    await transfer.run();
    expect(zoho.createNote).not.toHaveBeenCalled();
    expect(zoho.uploadAttachment).not.toHaveBeenCalled();
    expect(transfer.status().pending).toBe(1);
  });

  it("sınırı aşan veya türü uymayan medya yüklenmez, Not'a '[medya yüklenemedi]' yazılır", async () => {
    const { transfer, calls, zoho } = setup([image("m1", 1, "buyuk"), image("m2", 2, "sahte")], {
      config: { maxBytes: 16 },
      media: { buyuk: Buffer.concat([PNG, Buffer.alloc(32)]), sahte: Buffer.from("<html>") },
    });
    transfer.enqueue("c1", "L1");
    await transfer.run();
    expect(zoho.uploadAttachment).not.toHaveBeenCalled();
    expect(calls).toEqual([
      "not L1 [01.12.2026 12:01] [medya yüklenemedi]",
      "not L1 [01.12.2026 12:02] [medya yüklenemedi]",
    ]);
  });

  it("ses ve video aktarılmaz", async () => {
    const audio: TransferMessage = {
      id: "m1",
      sentAt: at(1),
      text: null,
      media: { key: "k", mime: "audio/ogg", fileName: null },
    };
    const { transfer, zoho } = setup([audio]);
    transfer.enqueue("c1", "L1");
    await transfer.run();
    expect(zoho.createNote).not.toHaveBeenCalled();
    expect(zoho.uploadAttachment).not.toHaveBeenCalled();
  });
});

describe("biçim yardımcıları", () => {
  it("tarih Türkiye saatiyle gg.aa.yyyy ss:dd", () => {
    expect(stamp(new Date(Date.UTC(2026, 0, 5, 21, 7)))).toBe("06.01.2026 00:07");
  });

  it("uzun metni kod noktası sınırında kırpar", () => {
    const out = clip("😀".repeat(30), 20);
    expect(Array.from(out).length).toBe(20);
    expect(out.endsWith("[kırpıldı]")).toBe(true);
    expect(clip("kısa", 20)).toBe("kısa");
  });

  it("env sınırları", () => {
    expect(readTransferConfig({})).toEqual({ messages: 10, media: 5, maxBytes: 10 * 1024 * 1024 });
    expect(
      readTransferConfig({
        ZOHO_FIRST_MESSAGES: "0",
        ZOHO_FIRST_MEDIA: "999",
        ZOHO_ATTACHMENT_MAX_MB: "x",
      }),
    ).toEqual({ messages: 0, media: 20, maxBytes: 10 * 1024 * 1024 });
  });
});
