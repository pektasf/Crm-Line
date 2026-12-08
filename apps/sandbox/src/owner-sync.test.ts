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
});
