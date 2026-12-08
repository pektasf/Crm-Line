export type AppRoute =
  | { view: "inbox"; chatId: string | null }
  | { view: "lines" }
  | { view: "connect" }
  | { view: "design" };

export const DEFAULT_HASH = "#/inbox";

/** Hash tabanlı, bağımlılıksız yönlendirme. */
export function parseHash(hash: string): AppRoute {
  const clean = hash.replace(/^#\/?/, "").replace(/\/+$/, "");
  if (clean === "" || clean === "inbox") return { view: "inbox", chatId: null };
  if (clean.startsWith("inbox/")) {
    const chatId = decodeURIComponent(clean.slice("inbox/".length));
    return { view: "inbox", chatId: chatId.length > 0 ? chatId : null };
  }
  if (clean === "lines") return { view: "lines" };
  if (clean === "connect") return { view: "connect" };
  if (clean === "design") return { view: "design" };
  return { view: "inbox", chatId: null };
}

export function inboxHash(chatId?: string | null): string {
  return chatId ? `#/inbox/${encodeURIComponent(chatId)}` : DEFAULT_HASH;
}

export function viewHash(view: "inbox" | "lines" | "connect" | "design"): string {
  return `#/${view}`;
}
