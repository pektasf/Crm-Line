/** Gelen kutusu süzgeçleri ve görünüm hesapları. */
import type { ChatView, LineView } from "../../../sandbox/src/api-types.js";

export const TABS = [
  ["all", "Tümü"],
  ["waiting", "Yanıt bekliyor"],
  ["unread", "Okunmamış"],
  ["unlinked", "Zoho'suz"],
] as const;
export type Tab = (typeof TABS)[number][0];

const inTab: Record<Tab, (chat: ChatView) => boolean> = {
  all: () => true,
  waiting: (c) => c.waitingSince !== null,
  unread: (c) => c.unread > 0,
  unlinked: (c) => c.lead === null,
};

/** Sahip süzgecinde "sahibi olmayan" seçeneği. */
export const NO_OWNER = "-";

/** Sohbetlerdeki farklı sahipler, ada göre. */
export const ownersOf = (chats: ChatView[]): string[] =>
  [...new Set(chats.flatMap((c) => (c.owner ? [c.owner] : [])))].sort((a, b) =>
    a.localeCompare(b, "tr"),
  );

export const chatTitle = (chat: ChatView) => chat.name ?? chat.ref.split("@")[0]!;

export function filterChats(
  chats: ChatView[],
  {
    query,
    lineId,
    tab,
    owner = "",
    tagId = "",
  }: {
    query: string;
    lineId: string;
    tab: Tab;
    owner?: string;
    tagId?: string;
  },
): ChatView[] {
  const needle = query.trim().toLocaleLowerCase("tr");
  return chats.filter(
    (c) =>
      (!lineId || c.lineId === lineId) &&
      // Zoho sahibi (sohbet sahibi) süzgeci; "-" sahibi olmayanlar.
      (!owner || (owner === NO_OWNER ? c.owner === null : c.owner === owner)) &&
      inTab[tab](c) &&
      (!tagId || c.tagIds.includes(tagId)) &&
      (!needle ||
        [c.name, c.ref, c.lead, c.preview].some((v) =>
          v?.toLocaleLowerCase("tr").includes(needle),
        )),
  );
}

export function tabCounts(chats: ChatView[], lineId: string): Record<Tab, number> {
  const own = chats.filter((c) => !lineId || c.lineId === lineId);
  const count = (tab: Tab) => own.filter(inTab[tab]).length;
  return {
    all: own.length,
    waiting: count("waiting"),
    unread: count("unread"),
    unlinked: count("unlinked"),
  };
}

export const LINE_COLORS = 8;

/** Hattın renk sırası: listedeki yerine göre (sunucu hatları açılış sırasıyla verir). */
export function lineTone(lines: LineView[], lineId: string): number {
  return (
    Math.max(
      0,
      lines.findIndex((l) => l.id === lineId),
    ) % LINE_COLORS
  );
}

export const LINE_STATUS: Record<string, string> = {
  WORKING: "Bağlı",
  SCAN_QR_CODE: "QR bekleniyor",
  STARTING: "Başlıyor",
  STOPPED: "Kapalı",
  NONE: "Bağlanmadı",
  FAILED: "Başarısız",
  UNREACHABLE: "WAHA'ya ulaşılamıyor",
};
export const statusLabel = (status: string) => LINE_STATUS[status] ?? status;
