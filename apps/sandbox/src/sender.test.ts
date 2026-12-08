import { describe, expect, it, vi } from "vitest";

import { createSender, LIMITS } from "./sender.js";

function setup(target: string | null = "1@lid") {
  let time = 1_000_000;
  const sendText = vi.fn(async () => {});
  const sendMedia = vi.fn(async () => {});
  const sender = createSender({
    target: async () => target,
    sendText,
    sendMedia,
    logError: vi.fn(),
    now: () => time,
  });
  return { sender, sendText, sendMedia, advance: (ms: number) => (time += ms) };
}

describe("gönderim kapısı", () => {
  it("kapalı başlar ve kapalıyken göndermez", async () => {
    const { sender, sendText } = setup();
    expect(await sender.send("c", "sahte")).toBe("off");
    expect(sendText).not.toHaveBeenCalled();
  });

  it("size yazmamış sohbete, boş ve uzun metne göndermez", async () => {
    const none = setup(null);
    none.sender.setEnabled(true);
    expect(await none.sender.send("c", "sahte")).toBe("no_target");
    const { sender, sendText } = setup();
    sender.setEnabled(true);
    expect(await sender.send("c", "  ")).toBe("empty");
    expect(await sender.send("c", "a".repeat(LIMITS.maxLength + 1))).toBe("empty");
    expect(sendText).not.toHaveBeenCalled();
  });

  it("art arda ve saatlik sınırı uygular", async () => {
    const { sender, sendText, advance } = setup();
    sender.setEnabled(true);
    expect(await sender.send("c", "1")).toBe("sent");
    expect(await sender.send("c", "2")).toBe("busy");
    for (let i = 1; i < LIMITS.perHour; i++) {
      advance(LIMITS.minGapMs);
      expect(await sender.send("c", "x")).toBe("sent");
    }
    advance(LIMITS.minGapMs);
    expect(await sender.send("c", "x")).toBe("limit");
    expect(sendText).toHaveBeenCalledTimes(LIMITS.perHour);
  });

  it("sayaçlar yeniden başlatmada korunur", async () => {
    let stored: Record<string, number[]> = {};
    const counts = { load: () => stored, save: (v: Record<string, number[]>) => void (stored = v) };
    const make = () => {
      const sender = createSender({
        target: async () => "1@lid",
        sendText: async () => {},
        sendMedia: async () => {},
        logError: () => {},
        now: () => 1_000_000,
        counts,
      });
      sender.setEnabled(true);
      return sender;
    };
    expect(await make().send("c", "sahte")).toBe("sent");
    expect(await make().send("c", "sahte")).toBe("busy");
  });

  it("sayaç yazılamazsa göndermez ve kendini kapatır", async () => {
    const sendText = vi.fn(async () => {});
    const sender = createSender({
      target: async () => "1@lid",
      sendText,
      sendMedia: async () => {},
      logError: () => {},
      counts: {
        load: () => ({}),
        save: () => {
          throw new Error("ENOSPC");
        },
      },
    });
    sender.setEnabled(true);
    expect(await sender.send("c", "sahte")).toBe("failed");
    expect(sender.enabled()).toBe(false);
    expect(sendText).not.toHaveBeenCalled();
  });

  it("dosya aynı kapıdan geçer: kapalıyken gitmez, sayaç ortaktır", async () => {
    const { sender, sendMedia } = setup();
    const file = { kind: "file", mimetype: "application/pdf", filename: "a.pdf" } as const;
    const pdf = { ...file, data: Buffer.from("sahte") };
    expect(await sender.sendFile("c", pdf)).toBe("off");
    sender.setEnabled(true);
    expect(await sender.send("c", "sahte")).toBe("sent");
    expect(await sender.sendFile("c", pdf)).toBe("busy");
    expect(sendMedia).not.toHaveBeenCalled();
  });

  it("hata olursa tekrar denemez ve kendini kapatır", async () => {
    const { sender, sendText, advance } = setup();
    sendText.mockRejectedValueOnce(new Error("waha_http_500"));
    sender.setEnabled(true);
    expect(await sender.send("c", "sahte")).toBe("failed");
    expect(sender.enabled()).toBe(false);
    advance(LIMITS.minGapMs);
    expect(await sender.send("c", "sahte")).toBe("off");
    expect(sendText).toHaveBeenCalledOnce();
  });
});
