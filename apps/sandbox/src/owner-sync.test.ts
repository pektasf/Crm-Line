import { describe, expect, it, vi } from "vitest";

import { runOwnerSync } from "./owner-sync.js";
import { ZohoError } from "./zoho.js";

const chats = ["1", "2", "3"].map((n) => ({ chatId: `c${n}`, leadId: n }));
const owner = { id: "u", name: "Sahte Sahip", email: "sahte@example.invalid" };

describe("sohbet sahibi eşitleme", () => {
  it("sahibi yazar; okunamayan veya hatalı kayıt diğerlerini durdurmaz", async () => {
    const setOwner = vi.fn(async () => {});
    await runOwnerSync({
      store: { linkedChats: async () => chats, setOwner },
      zoho: {
        leadOwner: async (id) => {
          if (id === "1") throw new ZohoError("INVALID_DATA");
          return id === "2" ? null : owner;
        },
      },
      logError: () => {},
    });
    expect(setOwner.mock.calls).toEqual([["c3", owner]]);
  });

  it("50'den fazla sohbeti turlar halinde tamamen dolaşır", async () => {
    const all = Array.from({ length: 120 }, (_, i) => ({
      chatId: `c${String(i).padStart(3, "0")}`,
      leadId: String(i),
    }));
    const seen = new Set<string>();
    const deps = {
      store: {
        linkedChats: async (after?: string) =>
          all.filter((c) => !after || c.chatId > after).slice(0, 50),
        setOwner: async (chatId: string) => void seen.add(chatId),
      },
      zoho: { leadOwner: async () => owner },
      logError: () => {},
    };
    const first = await runOwnerSync(deps);
    const second = await runOwnerSync(deps, first);
    expect(await runOwnerSync(deps, second)).toBeUndefined();
    expect(seen.size).toBe(120);
  });

  it("kimlik hatasında durur", async () => {
    const leadOwner = vi.fn(async (): Promise<null> => {
      throw new ZohoError("oauth_invalid_code");
    });
    await runOwnerSync({
      store: { linkedChats: async () => chats, setOwner: async () => {} },
      zoho: { leadOwner },
      logError: () => {},
    });
    expect(leadOwner).toHaveBeenCalledOnce();
  });

  it("kapatma anahtarı tur ortasında açılırsa sonraki öğeler Zoho'ya gitmez (O2)", async () => {
    let on = false;
    const leadOwner = vi.fn(async () => {
      on = true; // ilk istekten sonra anahtar açılır
      return owner;
    });
    const result = await runOwnerSync({
      store: { linkedChats: async () => chats, setOwner: async () => {} },
      zoho: { leadOwner },
      logError: () => {},
      allowed: () => !on,
    });
    expect(leadOwner).toHaveBeenCalledOnce();
    expect(result).toBe("c1"); // imleç ilk işlenen sohbette kalır; anahtar kapanınca sürer
  });
});
