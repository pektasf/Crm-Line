/*
 * K13/K20: Zoho'da Lead sahibi kimse sohbet sahibi odur; değişince geçmiş tutulur (chat_owners).
 * Yalnızca gösterim: erişim yetkisi Zoho'dan türetilmez (AGENTS kural 4).
 */
import type { SandboxStore } from "./store.js";
import { ZohoError, type ZohoLeads } from "./zoho.js";

export const OWNER_PAGE = 50;

/** Tur başına bir sayfa işler; sonraki turun başlangıcını döndürür (undefined: baştan). */
export async function runOwnerSync(
  deps: {
    store: Pick<SandboxStore, "linkedChats" | "setOwner">;
    zoho: Pick<ZohoLeads, "leadOwner">;
    logError: (context: string, code: string) => void;
  },
  after?: string,
): Promise<string | undefined> {
  let done = after;
  const page = await deps.store.linkedChats(after);
  for (const { chatId, leadId } of page) {
    try {
      const owner = await deps.zoho.leadOwner(leadId);
      // Kayıt okunamıyorsa (silinmiş/dönüştürülmüş olabilir) son bilinen sahip kalır.
      if (owner) await deps.store.setOwner(chatId, owner);
    } catch (error) {
      const code = error instanceof ZohoError ? error.code : (error as Error).name;
      deps.logError("zoho_sahip", code);
      // Kimlik veya kota hatasında kalan kayıtlar için istek yinelenmez.
      if (code.startsWith("oauth_") || code === "TOO_MANY_REQUESTS") return done;
    }
    done = chatId;
  }
  return page.length === OWNER_PAGE ? done : undefined;
}
