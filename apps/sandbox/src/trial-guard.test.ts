import { describe, expect, it, vi } from "vitest";

import { createTrialGuard, TRIAL_NOTES, trialReason } from "./trial-guard.js";
import { ZohoError } from "./zoho.js";

type Probe = { found: boolean; ownerComplete: boolean };
const found: Probe = { found: true, ownerComplete: true };
const www = "https://www.zohoapis.eu/crm/v8";

function setup(apiBase: string, leadId: string, leadProbe: () => Promise<Probe>) {
  let time = 0;
  const read = vi.fn(leadProbe);
  const logError = vi.fn();
  const guard = createTrialGuard({
    apiBase,
    leadId,
    zoho: { leadProbe: read },
    now: () => time,
    logError,
  });
  return { guard, read, logError, advance: (ms: number) => (time += ms) };
}

describe("deneme hesabı koruması", () => {
  it("deneme Lead'i okunursa açılır ve bir daha sormaz", async () => {
    const { guard, read } = setup(www, "1001", async () => found);
    expect(guard.note()).toBe(TRIAL_NOTES.untried);
    expect(await guard.allowed()).toBe(true);
    expect(await guard.allowed()).toBe(true);
    expect(read).toHaveBeenCalledExactlyOnceWith("1001");
    expect(guard.note()).toBeNull();
  });

  it("Owner eksik olsa da Lead okunduysa kapı açılır (owner_incomplete yalnız bilgi)", async () => {
    const { guard } = setup(www, "1001", async () => ({ found: true, ownerComplete: false }));
    expect(await guard.allowed()).toBe(true);
    expect(guard.state()).toBe("ok");
    expect(guard.reason()).toBe("owner_incomplete");
    expect(guard.note()).toBeNull();
  });

  it("kimlik yoksa Zoho'ya hiç istek atmadan kapalı kalır; değer nota girmez", async () => {
    const { guard, read } = setup(www, "gizli-deger", async () => found);
    expect(await guard.allowed()).toBe(false);
    expect(read).not.toHaveBeenCalled();
    expect(guard.state()).toBe("missing_id");
    expect(guard.note()).toBe(TRIAL_NOTES.missing_id);
    expect(guard.note()).not.toContain("gizli-deger");
  });

  it.each([
    [
      "kayıt yok (204)",
      async (): Promise<Probe> => ({ found: false, ownerComplete: false }),
      "not_found",
    ],
    [
      "kimlik eşleşmiyor",
      async (): Promise<Probe> => ({ found: false, ownerComplete: true }),
      "not_found",
    ],
    [
      "belirteç yok",
      async (): Promise<Probe> => {
        throw new ZohoError("not_connected");
      },
      "not_connected",
    ],
    [
      "401",
      async (): Promise<Probe> => {
        throw new ZohoError("http_401", false, 401);
      },
      "token",
    ],
    [
      "INVALID_TOKEN",
      async (): Promise<Probe> => {
        throw new ZohoError("INVALID_TOKEN", false, 400);
      },
      "token",
    ],
    [
      "oauth yenileme",
      async (): Promise<Probe> => {
        throw new ZohoError("oauth_invalid_code");
      },
      "token",
    ],
    [
      "kapsam",
      async (): Promise<Probe> => {
        throw new ZohoError("OAUTH_SCOPE_MISMATCH", false, 401);
      },
      "scope",
    ],
    [
      "403",
      async (): Promise<Probe> => {
        throw new ZohoError("http_403", false, 403);
      },
      "scope",
    ],
    [
      "kapsam 403",
      async (): Promise<Probe> => {
        throw new ZohoError("OAUTH_SCOPE_MISMATCH", false, 403);
      },
      "scope",
    ],
    [
      "404",
      async (): Promise<Probe> => {
        throw new ZohoError("http_404", false, 404);
      },
      "not_found",
    ],
    [
      "INVALID_DATA",
      async (): Promise<Probe> => {
        throw new ZohoError("INVALID_DATA", false, 400);
      },
      "not_found",
    ],
    [
      "ağ",
      async (): Promise<Probe> => {
        throw new TypeError("fetch failed");
      },
      "network",
    ],
    [
      "zaman aşımı",
      async (): Promise<Probe> => {
        throw new DOMException("t", "TimeoutError");
      },
      "network",
    ],
    [
      "500",
      async (): Promise<Probe> => {
        throw new ZohoError("http_500", false, 500);
      },
      "network",
    ],
    [
      "diğer",
      async (): Promise<Probe> => {
        throw new ZohoError("WEIRD", false, 400);
      },
      "other",
    ],
  ] as const)("okunamayan Lead nedeni ayrılır: %s", async (_name, probe, reason) => {
    const { guard, logError } = setup(www, "1001", probe);
    expect(await guard.allowed()).toBe(false);
    expect(guard.state()).toBe("unreadable");
    expect(guard.reason()).toBe(reason);
    expect(guard.note()).toBe(TRIAL_NOTES[reason]);
    expect(guard.note()).not.toContain("1001");
    expect(logError).toHaveBeenCalledWith("deneme_hesabi", reason);
  });

  it("kapsam kodu durumdan önce gelir; kapsamsız 401 belirteçtir", () => {
    expect(trialReason(new ZohoError("OAUTH_SCOPE_MISMATCH", false, 0))).toBe("scope");
    expect(trialReason(new ZohoError("NO_PERMISSION", false, 401))).toBe("scope");
    expect(trialReason(new ZohoError("http_401", false, 401))).toBe("token");
  });

  it("okunamazsa 5 dakika sonra yeniden dener", async () => {
    const { guard, read, advance } = setup(www, "1001", async () => ({
      found: false,
      ownerComplete: false,
    }));
    expect(await guard.allowed()).toBe(false);
    expect(await guard.allowed()).toBe(false);
    expect(read).toHaveBeenCalledOnce();
    advance(300_000);
    await guard.allowed();
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("retryNow bekleme süresini atlar ve nedeni yeniden değerlendirir", async () => {
    let probe: Probe = { found: false, ownerComplete: false };
    const { guard, read } = setup(www, "1001", async () => probe);
    expect(await guard.allowed()).toBe(false);
    expect(guard.reason()).toBe("not_found");
    probe = { found: true, ownerComplete: false };
    expect(await guard.retryNow()).toEqual({ state: "ok", reason: "owner_incomplete" });
    expect(read).toHaveBeenCalledTimes(2);
    expect(await guard.allowed()).toBe(true);
  });

  it("bağlantı değişince (reset) doğrulama yeni hesapla yeniden yapılır", async () => {
    let probe: Probe = found;
    const { guard, read } = setup(www, "1001", async () => probe);
    expect(await guard.allowed()).toBe(true);
    probe = { found: false, ownerComplete: false };
    guard.reset();
    expect(guard.note()).toBe(TRIAL_NOTES.untried);
    expect(await guard.allowed()).toBe(false);
    expect(read).toHaveBeenCalledTimes(2);
    probe = found;
    guard.reset();
    expect(await guard.allowed()).toBe(true);
  });

  it("sandbox ve developer adresinde kontrol istemez", async () => {
    for (const host of ["sandbox", "developer"]) {
      const { guard, read } = setup(`https://${host}.zohoapis.eu/crm/v8`, "", async () => found);
      expect(await guard.allowed()).toBe(true);
      expect(await guard.retryNow()).toEqual({ state: "ok", reason: null });
      expect(read).not.toHaveBeenCalled();
    }
  });

  it("doğrulama sürerken reset olursa eski hesabın sonucu yeni duruma yazılmaz (D3)", async () => {
    let release: (value: Probe) => void = () => {};
    const pending = new Promise<Probe>((resolve) => (release = resolve));
    const { guard, read } = setup(www, "1001", () => pending);
    const first = guard.allowed();
    guard.reset();
    release(found);
    expect(await first).toBe(false);
    expect(guard.note()).toBe(TRIAL_NOTES.untried);
    read.mockImplementation(async () => found);
    expect(await guard.allowed()).toBe(true);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("notlar benzersiz ve deneme kapısı olarak tanınır", () => {
    const notes = Object.values(TRIAL_NOTES);
    expect(new Set(notes).size).toBe(notes.length);
    for (const n of notes) expect(n).toMatch(/deneme/i);
  });
});
