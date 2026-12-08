import { describe, expect, it, vi } from "vitest";

import { createBackfill } from "./backfill.js";
import type { ChatMessage } from "./waha-event.js";

const NOW = new Date("2026-06-10T12:00:00Z");
const seconds = (d: Date) => Math.floor(d.getTime() / 1000);
const payload = (id: string, minutesAgo: number, extra: Record<string, unknown> = {}) => ({
  id: `false_111@lid_${id}`,
  from: "111@lid",
  fromMe: false,
  timestamp: seconds(NOW) - minutesAgo * 60,
  body: `sahte ${id}`,
  hasMedia: false,
  ...extra,
});

function setup(
  pages: unknown[][],
  first: Date | null = new Date("2026-06-01T00:00:00Z"),
  connectedSince?: () => Date,
) {
  const saved: ChatMessage[] = [];
  const acks: [string, string][] = [];
  const history = vi.fn(async (_since: number, offset: number) => pages[offset / 100] ?? []);
  const withMedia = vi.fn(async () => payload("M", 1, { hasMedia: true, media: { url: "u" } }));
  const backfill = createBackfill({
    store: {
      firstMessageAt: async () => first,
      storedId: async (id) => (id.endsWith("_OLD") ? "waha:false_9@c.us_OLD" : null),
      saveDelivery: async (id, status) => void acks.push([id, status]),
    },
    waha: { status: async () => "WORKING", history, messageWithMedia: withMedia },
    ingest: async (m) => (saved.push(m), true),
    logError: vi.fn(),
    now: () => NOW,
    ...(connectedSince ? { connectedSince } : {}),
  });
  return { backfill, saved, acks, history, withMedia };
}

describe("açılışta eksik mesajları tamamlama", () => {
  it("sayfaları okur, eksikleri eskiden yeniye kaydeder, kayıtlıyı atlar", async () => {
    const t = setup([[payload("B", 1), payload("OLD", 2)], [payload("A", 5)]]);
    await t.backfill.run();
    expect(t.saved.map((m) => m.text)).toEqual(["sahte A", "sahte B"]);
    expect(t.backfill.note()).toBeNull();
  });

  it("ilk kayıtlı mesajdan ve 7 günden eskiye gitmez; boş panelde hiç sormaz", async () => {
    const recent = setup([], new Date("2026-06-09T00:00:00Z"));
    await recent.backfill.run();
    expect(recent.history).toHaveBeenCalledWith(seconds(new Date("2026-06-09T00:00:00Z")), 0);

    const old = setup([], new Date("2026-01-01T00:00:00Z"));
    await old.backfill.run();
    expect(old.history).toHaveBeenCalledWith(seconds(new Date("2026-06-03T12:00:00Z")), 0);

    const empty = setup([], null);
    await empty.backfill.run();
    expect(empty.history).not.toHaveBeenCalled();
  });

  it("hatta hiç mesaj yoksa bağlanma zamanından sonrasını tamamlar", async () => {
    const t = setup(
      [[payload("YENI", 1), payload("ONCE", 120)]],
      null,
      () => new Date(NOW.getTime() - 3_600_000),
    );
    await t.backfill.run();
    expect(t.saved.map((m) => m.text)).toEqual(["sahte YENI"]);
  });

  it("mesajı olan hatta bağlanma zamanı dosyasına bakmaz", async () => {
    const t = setup([[payload("A", 1)]], new Date("2026-06-09T00:00:00Z"), () => {
      throw new SyntaxError("bozuk dosya");
    });
    await t.backfill.run();
    expect(t.saved).toHaveLength(1);
    expect(t.backfill.note()).toBeNull();
  });

  it("sınırdan eski veya grup mesajını kaydetmez", async () => {
    const t = setup([
      [payload("X", 60 * 24 * 30), payload("G", 1, { id: "false_1-2@g.us_G", from: "1-2@g.us" })],
    ]);
    await t.backfill.run();
    expect(t.saved).toEqual([]);
  });

  it("medyayı yalnızca eksik mesaj için ister; giden mesajın teslim durumunu alır", async () => {
    const t = setup([
      [
        payload("M", 1, { hasMedia: true }),
        payload("OLD", 2, { hasMedia: true }),
        payload("S", 3, { id: "true_111@lid_S", fromMe: true, ack: 3 }),
      ],
    ]);
    await t.backfill.run();
    expect(t.withMedia).toHaveBeenCalledTimes(1);
    expect(t.saved.at(-1)!.media?.url).toBe("u");
    expect(t.acks).toEqual([["waha:true_111@lid_S", "read"]]);
  });

  it("hata ve sayfa sınırı açıkça görünür", async () => {
    const t = setup([]);
    t.history.mockRejectedValueOnce(new Error("waha_http_500"));
    await t.backfill.run();
    expect(t.backfill.note()).toContain("tamamlanamadı");
    await t.backfill.run();
    expect(t.backfill.note()).toBeNull();

    const full = setup(Array.from({ length: 60 }, (_, i) => [payload(`P${i}`, 1)]));
    await full.backfill.run();
    expect(full.backfill.note()).toContain("kısmi");
  });
});
