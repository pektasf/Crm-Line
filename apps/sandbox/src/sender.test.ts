import { describe, expect, it, vi } from "vitest";

import { createSender, LIMITS } from "./sender.js";

function setup(target: string | null = "1@lid", lineOf?: (target: string) => string) {
  let time = 1_000_000;
  const sendText = vi.fn(async () => {});
  const sendMedia = vi.fn(async () => {});
  const sender = createSender({
    target: async () => target,
    sendText,
    sendMedia,
    logError: vi.fn(),
    now: () => time,
    ...(lineOf && { lineOf }),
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

describe("usage (salt okunur sayaç özeti)", () => {
  const HOUR = 3_600_000;
  const DAY = 86_400_000;
  const NOW = 1_000_000_000;

  function seeded(times: number[], line = "hat-a") {
    const stored: Record<string, number[]> = { [line]: times };
    const save = vi.fn();
    const sender = createSender({
      target: async () => "1@lid",
      sendText: async () => {},
      sendMedia: async () => {},
      lineOf: () => line,
      logError: () => {},
      now: () => NOW,
      counts: { load: () => stored, save },
    });
    return { sender, stored, save };
  }

  it("sayacı olmayan hat için sıfır ve tam hak döner", () => {
    const { sender } = seeded([]);
    expect(sender.usage("hic-yok")).toEqual({
      sentLastHour: 0,
      sentLast24h: 0,
      remainingHour: LIMITS.perHour,
      remainingDay: LIMITS.perDay,
      nextSlotAt: null,
    });
  });

  it("24 saat sınırında tam 24 saat önceki kayıt düşer, bir ms yenisi kalır", () => {
    const { sender } = seeded([NOW - DAY, NOW - DAY + 1]);
    expect(sender.usage("hat-a").sentLast24h).toBe(1);
  });

  it("saat penceresini ayrı sayar", () => {
    const { sender } = seeded([NOW - HOUR, NOW - HOUR + 1, NOW - 5 * HOUR]);
    const usage = sender.usage("hat-a");
    expect(usage.sentLastHour).toBe(1);
    expect(usage.sentLast24h).toBe(3);
    expect(usage.remainingHour).toBe(LIMITS.perHour - 1);
    expect(usage.remainingDay).toBe(LIMITS.perDay - 3);
    expect(usage.nextSlotAt).toBeNull();
  });

  it("saatlik sınır dolunca nextSlotAt en eski saatlik kaydın düşeceği andır", () => {
    const times = Array.from({ length: LIMITS.perHour }, (_, i) => NOW - 600_000 + i * 1_000);
    const { sender } = seeded(times);
    const usage = sender.usage("hat-a");
    expect(usage.remainingHour).toBe(0);
    expect(usage.nextSlotAt).toBe(new Date(times[0]! + HOUR).toISOString());
  });

  it("günlük sınır dolunca nextSlotAt en eski 24 saatlik kaydın düşeceği andır", () => {
    const times = Array.from({ length: LIMITS.perDay }, (_, i) => NOW - 20 * HOUR + i * 1_000);
    const { sender } = seeded(times);
    const usage = sender.usage("hat-a");
    expect(usage.remainingDay).toBe(0);
    expect(usage.remainingHour).toBe(LIMITS.perHour);
    expect(usage.nextSlotAt).toBe(new Date(times[0]! + DAY).toISOString());
  });

  it("sınır aşılmış sayaçta remaining negatif olmaz", () => {
    const times = Array.from({ length: LIMITS.perDay + 10 }, (_, i) => NOW - 100 + i);
    const usage = seeded(times).sender.usage("hat-a");
    expect(usage.remainingHour).toBe(0);
    expect(usage.remainingDay).toBe(0);
  });

  it("sayaçları değiştirmez ve kaydetmez; sonraki gönderimi etkilemez", async () => {
    const old = NOW - 2 * DAY;
    const { sender, stored, save } = seeded([old, NOW - 10_000]);
    const before = structuredClone(stored);
    sender.usage("hat-a");
    sender.usage("hat-a");
    expect(save).not.toHaveBeenCalled();
    expect(stored).toEqual(before);
    sender.setEnabled(true);
    expect(sender.enabled()).toBe(true);
    expect(await sender.send("c", "sahte")).toBe("sent");
    expect(sender.usage("hat-a").sentLast24h).toBe(2);
  });

  it("sayaç anahtarı lineOf ile hat başınadır; başka hat etkilenmez", async () => {
    const { sender } = setup("1@lid", () => "oturum-1");
    sender.setEnabled(true);
    expect(await sender.send("c", "sahte")).toBe("sent");
    expect(sender.usage("oturum-1").sentLast24h).toBe(1);
    expect(sender.usage("oturum-2").sentLast24h).toBe(0);
  });

  it("kapıyla tutarlıdır: saatlik sınır dolunca remainingHour 0 ve kapı limit der", async () => {
    const { sender, advance } = setup("1@lid", () => "oturum-1");
    sender.setEnabled(true);
    for (let i = 0; i < LIMITS.perHour; i++) {
      expect(await sender.send("c", "x")).toBe("sent");
      advance(LIMITS.minGapMs);
    }
    expect(sender.usage("oturum-1").remainingHour).toBe(0);
    expect(await sender.send("c", "x")).toBe("limit");
  });
});
