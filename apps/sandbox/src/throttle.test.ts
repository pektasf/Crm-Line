import { describe, expect, it } from "vitest";

import { createThrottle } from "./throttle.js";

describe("createThrottle", () => {
  it("pencere içinde ikinci çağrıyı geri çevirir, sonra yeniden geçirir", () => {
    let t = 1_000;
    const th = createThrottle(600_000, () => t);
    expect(th.allow("u:c")).toBe(true);
    t += 599_999;
    expect(th.allow("u:c")).toBe(false);
    expect(th.allow("u:baska")).toBe(true);
    t += 1;
    expect(th.allow("u:c")).toBe(true);
  });
});
