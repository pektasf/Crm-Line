import { describe, expect, it } from "vitest";

import { lineHealth, readRailOpen } from "./shell";

const line = (status: string) => ({ id: status, name: "Deneme hattı", userId: null, status });

describe("lineHealth", () => {
  it("yalnız WORKING durumunu çevrimiçi sayar", () => {
    expect(lineHealth([line("WORKING"), line("SCAN_QR_CODE"), line("WORKING")])).toEqual({
      online: 2,
      total: 3,
      level: "partial",
    });
  });

  it("hepsi çevrimiçiyse ok, hiçbiri değilse down, hat yoksa none", () => {
    expect(lineHealth([line("WORKING")]).level).toBe("ok");
    expect(lineHealth([line("STOPPED"), line("FAILED")]).level).toBe("down");
    expect(lineHealth([])).toEqual({ online: 0, total: 0, level: "none" });
  });
});

describe("readRailOpen", () => {
  it("yalnız açıkça kaydedilmiş '1' değerini genişlemiş sayar", () => {
    expect(readRailOpen("1")).toBe(true);
    expect(readRailOpen("0")).toBe(false);
    expect(readRailOpen(null)).toBe(false);
    expect(readRailOpen("evet")).toBe(false);
  });
});
