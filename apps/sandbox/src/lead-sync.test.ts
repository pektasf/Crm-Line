import { describe, expect, it, vi } from "vitest";

import { createLeadSync } from "./lead-sync.js";
import { createZohoLeads, readZohoOptions, type Lead } from "./zoho.js";

function setup(matches: Lead[], phone: string | null = "+10000000001", chats = 1) {
  const zoho = {
    searchByPhone: vi.fn(async () => matches),
    createLead: vi.fn(async () => ({ id: "yeni", name: "Sahte" })),
    updateLead: vi.fn(async () => {}),
    leadOwner: vi.fn(async () => null),
  };
  const linkLead = vi.fn(async () => {});
  const sync = createLeadSync({
    store: {
      unlinkedChats: async () =>
        Array.from({ length: chats }, (_, i) => ({ id: `c${i}`, ref: `${i}`, name: null })),
      linkLead,
    },
    zoho,
    phoneOf: async (ref) => (phone && chats > 2 ? `${phone}${ref}` : phone),
    logError: vi.fn(),
  });
  return { sync, zoho, linkLead };
}

const env = {
  ZOHO_ACCOUNTS_BASE: "https://accounts.zoho.eu",
  ZOHO_API_BASE: "https://www.zohoapis.eu/crm/v8",
  ZOHO_CLIENT_ID: "sahte",
  ZOHO_CLIENT_SECRET: "sahte",
  ZOHO_REFRESH_TOKEN: "sahte",
};

describe("Lead eşleme", () => {
  it("kapatma anahtarı tur ortasında açılırsa sonraki sohbetler Zoho'ya gitmez (O2)", async () => {
    let on = false;
    const zoho = {
      searchByPhone: vi.fn(async () => {
        on = true; // ilk sohbetin aramasından sonra anahtar açılır
        return [];
      }),
      createLead: vi.fn(async () => ({ id: "yeni", name: "Sahte" })),
      updateLead: vi.fn(async () => {}),
      leadOwner: vi.fn(async () => null),
    };
    const linkLead = vi.fn(async () => {});
    const sync = createLeadSync({
      store: {
        unlinkedChats: async () => [0, 1, 2].map((i) => ({ id: `c${i}`, ref: `${i}`, name: null })),
        linkLead,
      },
      zoho,
      phoneOf: async (ref) => `+1000000000${ref}`,
      logError: vi.fn(),
      allowed: () => !on,
    });
    await sync.run();
    // İlk sohbet iki aramadan sonra Lead açmadan durur; diğerlerine hiç dokunulmaz.
    expect(zoho.searchByPhone).toHaveBeenCalledTimes(2);
    expect(zoho.createLead).not.toHaveBeenCalled();
    expect(linkLead).not.toHaveBeenCalled();
  });

  it("var olan Lead'e bağlar, yenisini açmaz", async () => {
    const match = { id: "7", name: "Sahte", phones: ["+1 000 000 0001"] };
    const { sync, zoho, linkLead } = setup([match]);
    await sync.run();
    expect(zoho.createLead).not.toHaveBeenCalled();
    expect(linkLead).toHaveBeenCalledWith("c0", match);
  });

  it("eşleşme yoksa iki biçimde arayıp Lead açar", async () => {
    const { sync, zoho, linkLead } = setup([]);
    await sync.run();
    expect(zoho.searchByPhone.mock.calls).toEqual([["+10000000001"], ["10000000001"]]);
    expect(zoho.createLead).toHaveBeenCalledWith({
      lastName: "WhatsApp 0001",
      phone: "+10000000001",
    });
    expect(linkLead).toHaveBeenCalledOnce();
  });

  it("numarası uyuşmayan sonuca bağlamaz ve yeni Lead açmaz", async () => {
    const { sync, zoho, linkLead } = setup([{ id: "8", name: "Başka", phones: ["+10000009999"] }]);
    await sync.run();
    expect(linkLead).not.toHaveBeenCalled();
    expect(zoho.createLead).not.toHaveBeenCalled();
    expect(sync.note("c0")).toContain("eşleşmiyor");
  });

  it("birden çok eşleşmede veya numara yoksa bağlamaz", async () => {
    for (const s of [
      setup([
        { id: "1", name: "a" },
        { id: "2", name: "b" },
      ]),
      setup([], null),
    ]) {
      await s.sync.run();
      expect(s.zoho.createLead).not.toHaveBeenCalled();
      expect(s.linkLead).not.toHaveBeenCalled();
      expect(s.sync.note("c0")).not.toBeNull();
    }
  });

  it("aynı numaralı iki sohbette tek Lead açar", async () => {
    const { sync, zoho, linkLead } = setup([], "+10000000001", 2);
    await sync.run();
    expect(zoho.createLead).toHaveBeenCalledOnce();
    expect(linkLead).toHaveBeenCalledTimes(2);
  });

  it("sonucu belirsiz Lead açmayı tekrarlamaz", async () => {
    let time = 0;
    const createLead = vi.fn(async (): Promise<Lead> => {
      throw new DOMException("zaman aşımı", "TimeoutError");
    });
    const sync = createLeadSync({
      store: {
        unlinkedChats: async () => [{ id: "c", ref: "1@lid", name: null }],
        linkLead: async () => {},
      },
      zoho: { searchByPhone: async () => [], createLead },
      phoneOf: async () => "+10000000001",
      logError: () => {},
      now: () => time,
    });
    await sync.run();
    time = 3_600_000;
    await sync.run();
    expect(createLead).toHaveBeenCalledOnce();
    expect(sync.note("c")).toContain("belirsiz");
  });

  it("Zoho 5xx sonrasında Lead açmayı tekrarlamaz; açık redde yeniden dener", async () => {
    for (const [status, body, attempts] of [
      [500, { code: "INTERNAL_ERROR" }, 1],
      [502, null, 1],
      [201, null, 1],
      [400, { data: [{ code: "MANDATORY_NOT_FOUND" }] }, 2],
    ] as const) {
      let time = 0;
      let posts = 0;
      const client = createZohoLeads(readZohoOptions(env)!, async (url, init) => {
        if (String(url).includes("/oauth/")) return Response.json({ access_token: "t" });
        if (init?.method !== "POST") return new Response(null, { status: 204 });
        posts++;
        return Response.json(body, { status });
      });
      const sync = createLeadSync({
        store: {
          unlinkedChats: async () => [{ id: "c", ref: "1@lid", name: null }],
          linkLead: async () => {},
        },
        zoho: client,
        phoneOf: async () => "+10000000001",
        logError: () => {},
        now: () => time,
      });
      await sync.run();
      time = 3_600_000;
      await sync.run();
      expect(posts, String(status)).toBe(attempts);
    }
  });

  it("numarayı ülke koduyla birlikte karşılaştırır", async () => {
    const cases: [string, string, boolean][] = [
      ["+905000000001", "+90 500 000 00 01", true],
      ["+905000000001", "905000000001", true],
      ["+905000000001", "00905000000001", true],
      ["+905000000001", "0500 000 00 01", true],
      ["+905000000001", "500 000 00 01", true],
      ["+15000000001", "+90 500 000 00 01", false],
      ["+15000000001", "0500 000 00 01", false],
    ];
    for (const [phone, stored, linked] of cases) {
      const s = setup([{ id: "7", name: "Sahte", phones: [stored] }], phone);
      await s.sync.run();
      expect(s.linkLead.mock.calls.length, `${phone} ~ ${stored}`).toBe(linked ? 1 : 0);
      expect(s.zoho.createLead).not.toHaveBeenCalled();
    }
  });

  it("saatlik sınırı aşmaz ve eşzamanlı çalışmaz", async () => {
    const { sync, zoho } = setup([], "+10000000001", 12);
    await Promise.all([sync.run(), sync.run()]);
    expect(zoho.createLead).toHaveBeenCalledTimes(8);
  });
});

describe("Zoho istemcisi", () => {
  it("yabancı hosta sır göndermez", () => {
    expect(() => readZohoOptions({ ...env, ZOHO_API_BASE: "https://kotu.example" })).toThrow();
    expect(readZohoOptions({})).toBeNull();
  });

  it("boş aramayı ve kapsam hatasını ayırır", async () => {
    let status = 204;
    const zoho = createZohoLeads(readZohoOptions(env)!, async (url) => {
      if (String(url).includes("/oauth/")) return Response.json({ access_token: "t" });
      return status === 204
        ? new Response(null, { status })
        : Response.json({ code: "OAUTH_SCOPE_MISMATCH" }, { status });
    });
    expect(await zoho.searchByPhone("+10000000001")).toEqual([]);
    status = 401;
    await expect(zoho.searchByPhone("+10000000001")).rejects.toThrow("OAUTH_SCOPE_MISMATCH");
  });
});
