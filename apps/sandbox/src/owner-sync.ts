/*
 * K13/K20: Zoho'da Lead sahibi kimse sohbet sahibi odur; değişince geçmiş tutulur (chat_owners).
 * Yalnızca gösterim: erişim yetkisi Zoho'dan türetilmez (AGENTS kural 4).
 */
import type { SandboxStore } from "./store.js";
import { ZohoError, type ZohoLeads } from "./zoho.js";

export async function runOwnerSync(deps: {
  store: Pick<SandboxStore, "linkedChats" | "setOwner">;
  zoho: Pick<ZohoLeads, "leadOwner">;
  logError: (context: string, code: string) => void;
}): Promise<void> {
  for (const { chatId, leadId } of await deps.store.linkedChats()) {
    try {
      const owner = await deps.zoho.leadOwner(leadId);
      // Kayıt okunamıyorsa (silinmiş/dönüştürülmüş olabilir) son bilinen sahip kalır.
      if (owner) await deps.store.setOwner(chatId, owner);
    } catch (error) {
      const code = error instanceof ZohoError ? error.code : (error as Error).name;
      deps.logError("zoho_sahip", code);
      // Kimlik veya kota hatasında kalan kayıtlar için istek yinelenmez.
      if (code.startsWith("oauth_") || code === "TOO_MANY_REQUESTS") return;
    }
  }
}
