import { describe, expect, it } from "vitest";

import { ago, initials, listTime } from "./format";

describe("ago", () => {
  it("saniye, dakika ve saat olarak yazar; gelecek tarih 'az önce' sayılır", () => {
    const now = 1_000_000_000;
    expect(ago(now - 2_000, now)).toBe("az önce");
    expect(ago(now + 9_000, now)).toBe("az önce");
    expect(ago(now - 42_000, now)).toBe("42 sn önce");
    expect(ago(now - 3 * 60_000, now)).toBe("3 dk önce");
    expect(ago(now - 125 * 60_000, now)).toBe("2 sa önce");
  });
});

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
