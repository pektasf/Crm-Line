import { describe, expect, it } from "vitest";

import { CRITICAL_MINUTES, minutesSince, waitLevel, WARN_MINUTES } from "./wait-levels.js";

describe("bekleme eşikleri (K38)", () => {
  it("15 dk uyarı, 60 dk kritik", () => {
    expect([WARN_MINUTES, CRITICAL_MINUTES]).toEqual([15, 60]);
    expect([0, 14, 15, 59, 60, 600].map(waitLevel)).toEqual([
      "fresh",
      "fresh",
      "late",
      "late",
      "overdue",
      "overdue",
    ]);
  });

  it("eksi süre üretmez", () => {
    const now = Date.parse("2026-01-01T12:00:00Z");
    expect(minutesSince("2026-01-01T11:45:30Z", now)).toBe(14);
    expect(minutesSince("2026-01-01T12:05:00Z", now)).toBe(0);
  });
});
