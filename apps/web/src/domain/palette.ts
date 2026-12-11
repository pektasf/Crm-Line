/**
 * ⌘K komut paleti (tasarım dilimi 3): istemci tarafı arama. Yeni uç yok; kaynak elde olan
 * durum (sohbetler, hatlar), mevcut kullanıcı listesi ve sabit sayfa/eylem listesi.
 * Saf fonksiyonlar; DOM'a dokunmaz.
 */
import type { ChatView, LineView, User } from "../../../sandbox/src/api-types.js";
import { inboxHash, viewHash, type View } from "../lib/route";
import { chatTitle } from "./inbox";

export type PaletteKind = "page" | "action" | "chat" | "line" | "user";

/**
 * `line`: gelen kutusunu o hatta süzer ("" = tüm hatlar); Takip "Hattı izle" ile aynı davranış
 * (süzgeç + diğer süzgeçler temizlenir + #/inbox; sohbet otomatik açılmaz, K44).
 */
export type PaletteTarget =
  { type: "hash"; hash: string } | { type: "action"; id: string } | { type: "line"; id: string };

export interface PaletteItem {
  /** Liste içinde benzersiz (DOM kimliğinde de kullanılır). */
  id: string;
  kind: PaletteKind;
  label: string;
  /** İkinci satır: hat adı, e-posta, kısayol … Aramaya katılır. */
  hint?: string;
  target: PaletteTarget;
}

/** Grup sırası ve başlıkları. */
export const KIND_ORDER: readonly PaletteKind[] = ["page", "action", "chat", "line", "user"];
export const KIND_LABEL: Record<PaletteKind, string> = {
  page: "Sayfalar",
  action: "Eylemler",
  chat: "Sohbetler",
  line: "Hatlar",
  user: "Kullanıcılar",
};

/**
 * Türkçe duyarlı katlama: "İ"→"i", "I"→"ı" (tr-TR küçük harf), sonra "ı"→"i" ve aksan atılır
 * (ş→s, ğ→g, ü→u, ö→o, ç→c). Böylece "kullanici" "Kullanıcı"yı, "istanbul" "İstanbul"u bulur.
 */
export function foldTr(text: string): string {
  return text
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface PaletteSource {
  chats: readonly ChatView[];
  lines: readonly LineView[];
  /** null: henüz yüklenmedi ya da alınamadı. */
  users: readonly User[] | null;
  pages: readonly { view: View; label: string }[];
  actions: readonly { id: string; label: string; hint?: string }[];
  /**
   * Hat süzgeci var mı (yalnız yönetici, ADR-021). true ise hat öğesi gelen kutusunu süzer ve
   * "Tüm hatlar" eylemi eklenir; değilse hat öğesi bugünkü gibi hat sayfasına gider.
   */
  lineFilter?: boolean;
}

/** "Tüm hatlar" eylemi: hat süzgecini kaldırır ve gelen kutusuna gider. */
export const ALL_LINES_ACTION: PaletteItem = {
  id: "action-all-lines",
  kind: "action",
  label: "Tüm hatlar",
  hint: "Hat süzgecini kaldır",
  target: { type: "line", id: "" },
};

export function paletteItems(src: PaletteSource): PaletteItem[] {
  const lineName = new Map(src.lines.map((l) => [l.id, l.name]));
  const chats = [...src.chats].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  return [
    ...src.pages.map((p): PaletteItem => ({
      id: `page-${p.view}`,
      kind: "page",
      label: p.label,
      target: { type: "hash", hash: viewHash(p.view) },
    })),
    ...src.actions.map((a): PaletteItem => ({
      id: `action-${a.id}`,
      kind: "action",
      label: a.label,
      ...(a.hint && { hint: a.hint }),
      target: { type: "action", id: a.id },
    })),
    ...(src.lineFilter && src.lines.length > 0 ? [ALL_LINES_ACTION] : []),
    ...chats.map((c): PaletteItem => ({
      id: `chat-${c.id}`,
      kind: "chat",
      label: chatTitle(c),
      hint: [lineName.get(c.lineId), c.owner && `Sahip: ${c.owner}`].filter(Boolean).join(" · "),
      target: { type: "hash", hash: inboxHash(c.id) },
    })),
    ...src.lines.map((l): PaletteItem => ({
      id: `line-${l.id}`,
      kind: "line",
      label: l.name,
      hint: l.status === "WORKING" ? "Çevrimiçi" : "Çevrimdışı",
      target: src.lineFilter
        ? { type: "line", id: l.id }
        : { type: "hash", hash: viewHash("lines") },
    })),
    ...(src.users ?? []).map((u): PaletteItem => ({
      id: `user-${u.id}`,
      kind: "user",
      label: u.name,
      hint: u.role === "admin" ? "Yönetici" : "Danışman",
      target: { type: "hash", hash: viewHash("users") },
    })),
  ];
}

/** Eşleşme puanı; eşleşmezse 0. Ad başı > sözcük başı > ad içinde > ipucunda. */
function score(item: PaletteItem, needle: string): number {
  const label = foldTr(item.label);
  if (label.startsWith(needle)) return 4;
  if (label.split(" ").some((w) => w.startsWith(needle))) return 3;
  if (label.includes(needle)) return 2;
  if (item.hint && foldTr(item.hint).includes(needle)) return 1;
  return 0;
}

/** Boş aramada gösterilecek en son sohbet sayısı. */
export const RECENT_CHATS = 5;

/**
 * Arama: boşken sayfalar, eylemler ve en son sohbetler; doluyken puana göre (eşitlikte grup
 * sırası, sonra özgün sıra). Sonuç grup sırasına göre dizilir (listbox grupları).
 */
export function searchPalette(items: readonly PaletteItem[], query: string, limit = 40) {
  const needle = foldTr(query);
  let hits: PaletteItem[];
  if (!needle) {
    let chats = 0;
    hits = items.filter(
      (i) =>
        i.kind === "page" || i.kind === "action" || (i.kind === "chat" && chats++ < RECENT_CHATS),
    );
  } else {
    hits = items
      .map((item, index) => ({ item, index, s: score(item, needle) }))
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s || a.index - b.index)
      .slice(0, limit)
      .map((r) => r.item);
  }
  return KIND_ORDER.flatMap((kind) => hits.filter((h) => h.kind === kind));
}

/** Sonuçları grup başlıklarıyla böler (boş grup yok). */
export function groupPalette(results: readonly PaletteItem[]) {
  return KIND_ORDER.map((kind) => ({
    kind,
    title: KIND_LABEL[kind],
    items: results.filter((r) => r.kind === kind),
  })).filter((g) => g.items.length > 0);
}

/** Etkin seçenekte ok tuşu; dolanma vardır (palet kısa ve kapalı bir listedir). */
export function paletteStep(current: number, length: number, key: string): number {
  if (length <= 0) return -1;
  if (key === "ArrowDown") return current < 0 ? 0 : (current + 1) % length;
  if (key === "ArrowUp") return current <= 0 ? length - 1 : current - 1;
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  return current;
}
