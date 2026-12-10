import { describe, expect, it } from "vitest";

import type { ChatView, LineView } from "../../../sandbox/src/api-types.js";
import { lineSummaries, waited, waitedShort, waitingChats } from "./follow.js";

const NOW = Date.parse("2026-01-01T12:00:00Z");
const chat = (id: string, lineId: string, waitingSince: string | null) =>
  ({ id, lineId, waitingSince }) as ChatView;
const line = (id: string) => ({ id, name: id, userId: null, status: "WORKING" }) as LineView;

const chats = [
  chat("yeni", "a", "2026-01-01T11:50:00.000Z"),
  chat("yanitli", "a", null),
  chat("eski", "b", "2026-01-01T09:00:00.000Z"),
  chat("orta", "a", "2026-01-01T11:00:00.000Z"),
];

describe("takip", () => {
  it("yalnız bekleyenleri en uzun bekleyen önde sıralar", () => {
    expect(waitingChats(chats).map((c) => c.id)).toEqual(["eski", "orta", "yeni"]);
  });

  it("hatları en uzun beklemeye göre sıralar; bekleyeni olmayan sonda kalır", () => {
    expect(lineSummaries([line("bos"), line("a"), line("b")], chats)).toMatchObject([
      { id: "b", waiting: 1, since: "2026-01-01T09:00:00.000Z" },
      { id: "a", waiting: 2, since: "2026-01-01T11:00:00.000Z" },
      { id: "bos", waiting: 0, since: null },
    ]);
  });

  it("süreyi okunur yazar ve 15 dk / 1 saat eşiklerinde düzeyi yükseltir", () => {
    const after = (minutes: number) => waited(new Date(NOW - minutes * 60_000).toISOString(), NOW);
    expect(after(0)).toEqual({ text: "<1 dk", level: "fresh" });
    expect(after(14)).toEqual({ text: "14 dk", level: "fresh" });
    expect(after(15)).toEqual({ text: "15 dk", level: "late" });
    expect(after(60)).toEqual({ text: "1 sa", level: "overdue" });
    expect(after(185)).toEqual({ text: "3 sa 5 dk", level: "overdue" });
    expect(after(60 * 50)).toEqual({ text: "2 gün", level: "overdue" });
    // Telefon saati ileriyse eksi süre gösterilmez.
    expect(after(-5)).toEqual({ text: "<1 dk", level: "fresh" });
  });
});

describe("waitedShort", () => {
  const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
  it("eşikleri wait-levels.ts ile aynı uygular ve kritikte saati yuvarlar", () => {
    expect(waitedShort(ago(14), NOW)).toEqual({ short: "14 dk", text: "14 dk", level: "fresh" });
    expect(waitedShort(ago(15), NOW)).toEqual({ short: "15 dk", text: "15 dk", level: "late" });
    expect(waitedShort(ago(59), NOW).level).toBe("late");
    expect(waitedShort(ago(60), NOW)).toEqual({ short: "1 sa+", text: "1 sa", level: "overdue" });
    expect(waitedShort(ago(125), NOW)).toEqual({
      short: "2 sa+",
      text: "2 sa 5 dk",
      level: "overdue",
    });
    expect(waitedShort(ago(50 * 60), NOW).short).toBe("2 gün");
    expect(waitedShort(ago(0), NOW).short).toBe("<1 dk");
  });
});
