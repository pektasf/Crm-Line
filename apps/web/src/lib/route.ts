export type View =
  "inbox" | "follow" | "lines" | "users" | "reports" | "settings" | "guide" | "myline";
export type AppRoute = { view: View; chatId: string | null };

export const DEFAULT_HASH = "#/inbox";

/**
 * Kullanım kılavuzu Ayarlar'ın altındadır (`#/settings/kilavuz`) ama ayrı görünümdür: Ayarlar
 * yalnız yöneticinindir, kılavuzu danışman da açar (domain/access.ts).
 */
export const GUIDE_SECTION = "kilavuz";
export const GUIDE_HASH = `#/settings/${GUIDE_SECTION}`;

/** Hash tabanlı, bağımlılıksız yönlendirme. */
export function parseHash(hash: string): AppRoute {
  const [view = "", id = ""] = hash.replace(/^#\/?/, "").replace(/\/+$/, "").split("/");
  if (view === "settings" && id === GUIDE_SECTION) return { view: "guide", chatId: null };
  if (
    view === "follow" ||
    view === "lines" ||
    view === "users" ||
    view === "reports" ||
    view === "settings" ||
    view === "myline"
  )
    return { view, chatId: null };
  return { view: "inbox", chatId: view === "inbox" && id ? decodeURIComponent(id) : null };
}

export const inboxHash = (chatId?: string | null) =>
  chatId ? `#/inbox/${encodeURIComponent(chatId)}` : DEFAULT_HASH;

export const viewHash = (view: View) => (view === "guide" ? GUIDE_HASH : `#/${view}`);

/** `#/settings/<bölüm>`: Ayarlar'da kaydırılacak bölüm kimliği (tanıma çağıran yapar). */
export function settingsSection(hash: string): string | null {
  const [view = "", section = ""] = hash.replace(/^#\/?/, "").replace(/\/+$/, "").split("/");
  return view === "settings" && section ? decodeURIComponent(section) : null;
}

export const settingsHash = (section?: string) =>
  section ? `#/settings/${encodeURIComponent(section)}` : viewHash("settings");
