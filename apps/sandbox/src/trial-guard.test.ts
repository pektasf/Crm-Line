import { describe, expect, it, vi } from "vitest";

import { createTrialGuard } from "./trial-guard.js";
import { ZohoError } from "./zoho.js";

const owner = { id: "u", name: "Sahte", email: "sahte@example.invalid" };
const www = "https://www.zohoapis.eu/crm/v8";

function setup(apiBase: string, leadId: string, leadOwner: () => Promise<typeof owner | null>) {
  let time = 0;
  const read = vi.fn(leadOwner);
  const guard = createTrialGuard({
    apiBase,
    leadId,
    zoho: { leadOwner: read },
    now: () => time,
  });
  return { guard, read, advance: (ms: number) => (time += ms) };
}

describe("deneme hesabı koruması", () => {
  it("deneme Lead'i okunursa açılır ve bir daha sormaz", async () => {
    const { guard, read } = setup(www, "1001", async () => owner);
    expect(guard.note()).not.toBeNull();
    expect(await guard.allowed()).toBe(true);
    expect(await guard.allowed()).toBe(true);
    expect(read).toHaveBeenCalledExactlyOnceWith("1001");
    expect(guard.note()).toBeNull();
  });

  it("kimlik yoksa Zoho'ya hiç istek atmadan kapalı kalır", async () => {
    const { guard, read } = setup(www, "", async () => owner);
    expect(await guard.allowed()).toBe(false);
    expect(read).not.toHaveBeenCalled();
    expect(guard.note()).toContain("ZOHO_TRIAL_LEAD_ID");
  });

  it("Lead okunamazsa kapalı kalır; 5 dakika sonra yeniden dener", async () => {
    for (const result of [
      async () => null,
      async () => {
        throw new ZohoError("INVALID_DATA");
      },
    ]) {
      const { guard, read, advance } = setup(www, "1001", result);
      expect(await guard.allowed()).toBe(false);
      expect(await guard.allowed()).toBe(false);
      expect(read).toHaveBeenCalledOnce();
      expect(guard.note()).toContain("doğrulanamadı");
      advance(300_000);
      await guard.allowed();
      expect(read).toHaveBeenCalledTimes(2);
    }
  });

  it("bağlantı değişince (reset) doğrulama yeni hesapla yeniden yapılır", async () => {
    let lead: typeof owner | null = owner;
    const { guard, read } = setup(www, "1001", async () => lead);
    expect(await guard.allowed()).toBe(true);
    // Başka hesaba bağlanıldı: deneme Lead'i orada yok.
    lead = null;
    guard.reset();
    expect(guard.note()).not.toBeNull();
    expect(await guard.allowed()).toBe(false);
    expect(read).toHaveBeenCalledTimes(2);
    // Sıfırlama bekleme süresini de kaldırır: deneme hesabına dönülünce hemen açılır.
    lead = owner;
    guard.reset();
    expect(await guard.allowed()).toBe(true);
  });

  it("sandbox ve developer adresinde kontrol istemez", async () => {
    for (const host of ["sandbox", "developer"]) {
      const { guard, read } = setup(`https://${host}.zohoapis.eu/crm/v8`, "", async () => null);
      expect(await guard.allowed()).toBe(true);
      expect(read).not.toHaveBeenCalled();
    }
  });

  it("doğrulama sürerken reset olursa eski hesabın sonucu yeni duruma yazılmaz (D3)", async () => {
    let release: (value: typeof owner) => void = () => {};
    const pending = new Promise<typeof owner>((resolve) => (release = resolve));
    const { guard, read } = setup(www, "1001", () => pending);
    const first = guard.allowed();
    guard.reset(); // bağlantı değişti
    release(owner);
    expect(await first).toBe(false);
    expect(guard.note()).toContain("henüz doğrulanmadı");
    // Yeni hesap için doğrulama baştan yapılır.
    read.mockImplementation(async () => owner);
    expect(await guard.allowed()).toBe(true);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
