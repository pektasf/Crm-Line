import { describe, expect, it } from "vitest";

import { noteSlots } from "./thread";

const note = (id: string, createdAt: string) => ({ id, createdAt });

describe("noteSlots", () => {
  const times = ["2026-01-01T10:00:00Z", "2026-01-01T10:05:00Z"];

  it("notu zamanına göre mesajların arasına yerleştirir", () => {
    const slots = noteSlots(times, [
      note("a", "2026-01-01T09:00:00Z"),
      note("b", "2026-01-01T10:02:00Z"),
      note("c", "2026-01-01T11:00:00Z"),
    ]);
    expect(slots.map((s) => s.map((n) => n.id))).toEqual([["a"], ["b"], ["c"]]);
  });

  it("eşit zamanlı not mesajdan sonra gelir; mesaj yoksa hepsi tek yuvadadır", () => {
    expect(noteSlots(times, [note("x", "2026-01-01T10:00:00Z")])[1]!.map((n) => n.id)).toEqual([
      "x",
    ]);
    expect(noteSlots([], [note("y", "2026-01-01T10:00:00Z")])).toEqual([
      [note("y", "2026-01-01T10:00:00Z")],
    ]);
  });
});
