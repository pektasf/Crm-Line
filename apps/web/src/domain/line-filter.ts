/**
 * Hat süzgeci (ADR-022 karar 4, plan §D): tek kaynak Panel'dir; ray seçicisi, liste seçicisi,
 * üst çubuk çipi, Takip "Hattı izle" ve komut paleti aynı değeri okur. Saf fonksiyonlar.
 */
import type { ChatView, LineView } from "../../../sandbox/src/api-types.js";

/**
 * Geçerli hat süzgeci: danışmanda her zaman "" (ADR-021: danışmanda hat süzgeci yok); kimlik
 * güncel hat listesinde yoksa (arşivlenmiş ya da silinmiş hat dahil, K45) "" yani tüm hatlar.
 */
export function effectiveLine(
  id: string,
  lines: readonly Pick<LineView, "id">[],
  isAdmin: boolean,
): string {
  if (!isAdmin || !id) return "";
  return lines.some((l) => l.id === id) ? id : "";
}

/**
 * Hat başına yanıt bekleyen sohbet sayısı, sohbetler üzerinde tek geçişte (hat sayısıyla
 * çarpılan döngü yok; 50+ hatta da doğrusal).
 */
export function waitingByLine(
  chats: readonly Pick<ChatView, "lineId" | "waitingSince">[],
): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of chats) {
    if (c.waitingSince === null) continue;
    out.set(c.lineId, (out.get(c.lineId) ?? 0) + 1);
  }
  return out;
}
