import { describe, expect, it } from "vitest";

import { initials, listTime } from "./format";

describe("initials", () => {
  it("iki kelimeden baş harf üretir, unvanı atlar", () => {
    expect(initials("Ayşe Yıldız")).toBe("AY");
    expect(initials("Prof. Dr. Selim Karaaslan")).toBe("SK");
    expect(initials("  ")).toBe("");
  });
});

describe("listTime", () => {
  it("bugünü saatle, eski günü tarihle gösterir (İstanbul)", () => {
    const now = new Date("2026-06-10T12:00:00Z");
    expect(listTime("2026-06-10T07:05:00Z", now)).toBe("10:05");
    expect(listTime("2026-06-08T07:05:00Z", now)).toBe("8 Haziran");
  });
});
