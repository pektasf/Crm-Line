import { describe, expect, it } from "vitest";

import { effectiveLine, waitingByLine } from "./line-filter";

const lines = [{ id: "l1" }, { id: "l2" }];

describe("effectiveLine", () => {
  it("yöneticide listedeki hat kimliği aynen döner", () => {
    expect(effectiveLine("l2", lines, true)).toBe("l2");
  });

  it("listede olmayan (arşivlenmiş/silinmiş) kimlik tüm hatlar sayılır", () => {
    expect(effectiveLine("arsiv", lines, true)).toBe("");
  });

  it("danışmanda hat süzgeci yoktur (ADR-021)", () => {
    expect(effectiveLine("l1", lines, false)).toBe("");
    expect(effectiveLine("", lines, false)).toBe("");
  });

  it("boş hat listesinde (henüz yüklenmedi ya da hat yok) her kimlik tüm hatlar", () => {
    expect(effectiveLine("l1", [], true)).toBe("");
    expect(effectiveLine("", [], true)).toBe("");
  });

  it("boş kimlik tüm hatlardır", () => {
    expect(effectiveLine("", lines, true)).toBe("");
  });
});

describe("waitingByLine", () => {
  it("yalnız yanıt bekleyenleri hat başına sayar", () => {
    const counts = waitingByLine([
      { lineId: "l1", waitingSince: "2026-12-11T10:00:00Z" },
      { lineId: "l1", waitingSince: "2026-12-11T10:05:00Z" },
      { lineId: "l1", waitingSince: null },
      { lineId: "l2", waitingSince: "2026-12-11T10:10:00Z" },
      { lineId: "l3", waitingSince: null },
    ]);
    expect(counts.get("l1")).toBe(2);
    expect(counts.get("l2")).toBe(1);
    expect(counts.has("l3")).toBe(false);
  });

  it("boş listede boş eşlem", () => {
    expect(waitingByLine([]).size).toBe(0);
  });
});
