import { describe, expect, it, vi } from "vitest";

import { createOwnerSyncControl, MANUAL_COOLDOWN_MS } from "./owner-sync-control.js";

function setup(pages: number, allowed = true) {
  let time = 1_000_000;
  // Sayfa n, son sayfada undefined döndürür.
  const page = vi.fn(async (after?: string) => {
    time += 500;
    const n = after ? Number(after) : 0;
    return n + 1 >= pages ? undefined : String(n + 1);
  });
  const control = createOwnerSyncControl({
    page,
    allowed: () => allowed,
    intervalMs: 120_000,
    now: () => time,
  });
  return { control, page, advance: (ms: number) => (time += ms) };
}

describe("sahip eşitleme denetimi", () => {
  it("zamanlanmış tur aralık dolmadan çalışmaz; tam tur süresini ölçer", async () => {
    const { control, page, advance } = setup(2);
    await control.tick();
    await control.tick();
    expect(page).toHaveBeenCalledTimes(1);
    advance(120_000);
    await control.tick();
    expect(page).toHaveBeenCalledTimes(2);
    expect(control.stats()).toMatchObject({ lastPassPages: 2, worstDelaySec: 240 });
    expect(control.stats().lastPassMs).toBeGreaterThan(120_000);
  });

  it("elle eşitleme tüm sayfaları yürütür, bekleme süresi uygular", async () => {
    const { control, page, advance } = setup(3);
    expect(await control.syncNow()).toBe("done");
    expect(page).toHaveBeenCalledTimes(3);
    expect(await control.syncNow()).toBe("cooldown");
    advance(MANUAL_COOLDOWN_MS);
    expect(await control.syncNow()).toBe("done");
  });

  it("iş sürerken ikinci istek bekletilmez, reddedilir", async () => {
    let release!: () => void;
    const control = createOwnerSyncControl({
      page: () => new Promise((r) => (release = () => r(undefined))),
      allowed: () => true,
      intervalMs: 1000,
    });
    const first = control.syncNow();
    expect(await control.syncNow()).toBe("busy");
    release();
    expect(await first).toBe("done");
  });

  it("kapatma anahtarı veya koruma engelliyorsa Zoho'ya istek gitmez", async () => {
    const { control, page } = setup(2, false);
    await control.tick();
    expect(await control.syncNow()).toBe("blocked");
    expect(page).not.toHaveBeenCalled();
  });
});
