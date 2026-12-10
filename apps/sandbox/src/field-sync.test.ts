import { describe, expect, it, vi } from "vitest";

import { readFieldMapping, runFieldSync, type FieldJob } from "./field-sync.js";
import { ZohoError } from "./zoho.js";

const mapping = { at: "Alan_Zaman", direction: "Alan_Yon", inValue: "Gelen", outValue: "Giden" };
const job: FieldJob = {
  id: "j",
  leadId: "7",
  attempts: 0,
  direction: "in",
  sentAt: new Date("2026-01-02T03:04:05.678Z"),
};

function setup(update: () => Promise<void>, jobs = [job]) {
  const store = {
    claimFieldJobs: async () => jobs,
    completeFieldJob: vi.fn(async () => {}),
    failFieldJob: vi.fn(async () => {}),
  };
  const spy = vi.fn(update);
  return {
    store,
    spy,
    run: () => runFieldSync({ store, update: spy, mapping, logError: vi.fn() }),
  };
}

describe("Zoho alan eşitleme", () => {
  it("yalnızca iki alanı yazar ve işi bitirir", async () => {
    const { run, spy, store } = setup(async () => {});
    await run();
    expect(spy).toHaveBeenCalledWith("7", {
      Alan_Zaman: "2026-01-02T03:04:05+00:00",
      Alan_Yon: "Gelen",
    });
    expect(store.completeFieldJob).toHaveBeenCalledWith("j");
  });

  it("hatada yeniden dener, sınırda bırakır, oauth hatasında hak tüketmez", async () => {
    const fail = async (code: string, attempts: number) => {
      const { run, store } = setup(async () => {
        throw new ZohoError(code);
      }, [{ ...job, attempts }]);
      await run();
      return store.failFieldJob.mock.calls[0];
    };
    expect(await fail("INVALID_DATA", 0)).toMatchObject([{ attempts: 1, retryInSeconds: 120 }]);
    expect(await fail("INVALID_DATA", 7)).toMatchObject([{ attempts: 8, retryInSeconds: null }]);
    expect(await fail("oauth_invalid_code", 0)).toMatchObject([{ attempts: 0 }]);
  });

  it("kapatma anahtarı tur ortasında açılırsa kalan işler Zoho'ya gitmez, hak tüketilmez (O2)", async () => {
    let on = false;
    const jobs = [job, { ...job, id: "j2", attempts: 2 }, { ...job, id: "j3" }];
    const store = {
      claimFieldJobs: async () => jobs,
      completeFieldJob: vi.fn(async () => {}),
      failFieldJob: vi.fn(async () => {}),
    };
    const update = vi.fn(async () => {
      on = true;
    });
    await runFieldSync({ store, update, mapping, logError: vi.fn(), allowed: () => !on });
    expect(update).toHaveBeenCalledOnce();
    expect(store.completeFieldJob).toHaveBeenCalledWith("j");
    expect(store.failFieldJob.mock.calls).toMatchObject([
      [{ id: "j2", attempts: 2, retryInSeconds: 0 }],
      [{ id: "j3", attempts: 0, retryInSeconds: 0 }],
    ]);
  });

  it("eşleme eksikse kapalıdır", () => {
    expect(readFieldMapping({})).toBeNull();
  });
});
