/*
 * Tek erişim kuralı (ADR-021, K43). Sohbete bağlı her uç aynı işlevi çağırır; yetki Zoho'dan
 * değil platformdan gelir (AGENTS kural 4). Hesap her istekte yapılır, saklanan izin yoktur.
 *
 * - Yönetici: her sohbet send.
 * - Danışman: hattı olmayan sohbet none. Sohbetin mevcut sahibi (chat_owners, valid_to IS NULL)
 *   varsa yalnız o; sahip yoksa hattın danışmanı. Eski sahip/hat sahibi devirde anında none.
 * - read ve send ürün kararıyla (2026-12-11) eşittir: sahibi olan yazabilir, mesaj sohbetin
 *   hattının numarasından gider. Üç değerli tür, ileride ayrılırsa çağıranlar değişmesin diye durur.
 */
import type { User } from "./auth-store.js";
import type { ChatTarget } from "./store.js";

export type Access = "none" | "read" | "send";

export function accessOf(
  user: Pick<User, "id" | "role">,
  target: Pick<ChatTarget, "userId"> | null,
  ownerId: string | null,
): Access {
  if (!target) return "none";
  if (user.role === "admin") return "send";
  if (!target.userId) return "none";
  return (ownerId ?? target.userId) === user.id ? "send" : "none";
}

export interface ChatAccess {
  /** target: sohbet varsa (erişim olmasa da) hattı; yalnız sunucu içi kullanım içindir. */
  resolve(
    user: Pick<User, "id" | "role">,
    chatId: string,
  ): Promise<{ access: Access; target: ChatTarget | null }>;
}

export function createChatAccess(deps: {
  chatLine: (chatId: string) => Promise<ChatTarget | null>;
  currentOwnerId: (chatId: string) => Promise<string | null>;
}): ChatAccess {
  return {
    async resolve(user, chatId) {
      const target = await deps.chatLine(chatId);
      if (!target) return { access: "none", target: null };
      const owner = user.role === "admin" ? null : await deps.currentOwnerId(chatId);
      return { access: accessOf(user, target, owner), target };
    },
  };
}
