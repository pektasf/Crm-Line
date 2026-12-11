import { describe, expect, it } from "vitest";

import { POLL_HIDDEN_MS, POLL_VISIBLE_MS, pollDelay, reloadOnVisibility, shouldTick } from "./live";

describe("yoklama aralığı", () => {
  it("görünür sekmede eski aralık (15 sn) korunur, gizli sekmede seyrekleşir", () => {
    expect(pollDelay(false)).toBe(15_000);
    expect(pollDelay(true)).toBe(POLL_HIDDEN_MS);
    expect(POLL_HIDDEN_MS).toBeGreaterThan(POLL_VISIBLE_MS);
  });

  it("yalnız gizliden görünüre geçişte hemen tazeler", () => {
    expect(reloadOnVisibility(true, false)).toBe(true);
    expect(reloadOnVisibility(false, true)).toBe(false);
    expect(reloadOnVisibility(false, false)).toBe(false);
    expect(reloadOnVisibility(true, true)).toBe(false);
  });
});

describe("ikincil yoklamalar (dilim 8)", () => {
  it("gizli sekmede sayaç ve ikincil yoklamalar çalışmaz", () => {
    expect(shouldTick(false)).toBe(true);
    expect(shouldTick(true)).toBe(false);
  });
});
