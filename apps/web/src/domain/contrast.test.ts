import { describe, expect, it } from "vitest";

import { contrast, luminance, over, parseColor } from "./contrast";

describe("kontrast hesabı", () => {
  it("siyah/beyaz 21:1, aynı renk 1:1", () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrast([10, 20, 30], [10, 20, 30])).toBeCloseTo(1, 5);
  });
  it("renkleri okur: hex ve saydam rgb", () => {
    expect(parseColor("#1b4332")).toEqual({ rgb: [27, 67, 50], alpha: 1 });
    expect(parseColor("rgb(255 255 255 / 80%)")).toEqual({ rgb: [255, 255, 255], alpha: 0.8 });
    expect(parseColor("var(--x)")).toBeNull();
  });
  it("saydam rengi zeminle karıştırır", () => {
    expect(over([255, 255, 255], 0.8, [27, 67, 50])).toEqual([209, 217, 214]);
  });
  it("parlaklık tek yönlü artar", () => {
    expect(luminance([0, 0, 0])).toBe(0);
    expect(luminance([255, 255, 255])).toBeCloseTo(1, 5);
  });
});
