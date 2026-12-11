import { describe, expect, it } from "vitest";

import { createFailureLimiter } from "./rate-limit.js";

function setup(maxEntries = 1000) {
  let time = 0;
  const limiter = createFailureLimiter({
    maxFailures: 3,
    lockMs: 1000,
    maxEntries,
    now: () => time,
  });
  return { limiter, advance: (ms: number) => (time += ms) };
}

describe("hatalı deneme sınırı", () => {
  it("eşikte kilitler, süre dolunca açar, clear sıfırlar", () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < 3; i++) limiter.fail("a");
    expect(limiter.blocked("a")).toBe(true);
    advance(1001);
    expect(limiter.blocked("a")).toBe(false);
    for (let i = 0; i < 3; i++) limiter.fail("b");
    limiter.clear("b");
    expect(limiter.blocked("b")).toBe(false);
  });

  it("tablo dolunca tüm kilitleri silmez (D1): kilitli kayıt korunur", () => {
    const { limiter } = setup(5);
    for (let i = 0; i < 3; i++) limiter.fail("kilitli");
    for (let i = 0; i < 50; i++) limiter.fail(`k${i}`); // tek hatalı, kilitsiz kayıtlar
    expect(limiter.blocked("kilitli")).toBe(true);
  });

  it("süresi dolanlar önce ayıklanır", () => {
    const { limiter, advance } = setup(3);
    for (let i = 0; i < 3; i++) limiter.fail("eski");
    advance(2000);
    limiter.fail("x");
    limiter.fail("y");
    limiter.fail("z");
    expect(limiter.blocked("eski")).toBe(false);
  });

  it("clearWhere yalnız koşula uyan anahtarları siler (B9: hesap kilidi tüm IP'lerde açılır)", () => {
    const { limiter } = setup();
    for (const key of ["ip1|a", "ip2|a", "ip1|b"]) for (let i = 0; i < 3; i++) limiter.fail(key);
    limiter.clearWhere((key) => key.endsWith("|a"));
    expect(limiter.blocked("ip1|a")).toBe(false);
    expect(limiter.blocked("ip2|a")).toBe(false);
    expect(limiter.blocked("ip1|b")).toBe(true);
  });
});
