/** Takip ekranının hesapları. */
import type { ChatView, LineView } from "../../../sandbox/src/api-types.js";
import { minutesSince, waitLevel } from "../../../sandbox/src/wait-levels.js";

type Waiting = ChatView & { waitingSince: string };

/** Yanıt bekleyen sohbetler, en uzun bekleyen önde. */
export const waitingChats = (chats: ChatView[]): Waiting[] =>
  chats
    .filter((c): c is Waiting => c.waitingSince !== null)
    .sort((a, b) => a.waitingSince.localeCompare(b.waitingSince));

/** Hat başına bekleyen sayısı ve en eski bekleme; en geciken hat önde. */
export function lineSummaries(lines: LineView[], chats: ChatView[]) {
  const waiting = waitingChats(chats);
  return lines
    .map((line) => {
      const own = waiting.filter((c) => c.lineId === line.id);
      return { ...line, waiting: own.length, since: own[0]?.waitingSince ?? null };
    })
    .sort(
      (a, b) =>
        (a.since ? Date.parse(a.since) : Infinity) - (b.since ? Date.parse(b.since) : Infinity) ||
        0,
    );
}

export function waited(since: string, now = Date.now()) {
  const minutes = minutesSince(since, now);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const text =
    minutes < 1
      ? "<1 dk"
      : hours < 1
        ? `${minutes} dk`
        : hours < 48
          ? `${hours} sa${rest ? ` ${rest} dk` : ""}`
          : `${Math.floor(hours / 24)} gün`;
  // Eşikler sunucuyla ortaktır (K38: 15 dk uyarı, 60 dk kritik).
  return { text, level: waitLevel(minutes) } as const;
}

/**
 * Liste satırı için kısa bekleme metni: kritikte saat yuvarlanır ("1 sa+", "3 sa+"), 48 saatten
 * sonra gün. Tam metin (waited().text) ipucu ve ekran okuyucu içindir.
 */
export function waitedShort(since: string, now = Date.now()) {
  const minutes = minutesSince(since, now);
  const level = waitLevel(minutes);
  const hours = Math.floor(minutes / 60);
  const short =
    minutes < 1
      ? "<1 dk"
      : level !== "overdue"
        ? `${minutes} dk`
        : hours < 48
          ? `${hours} sa+`
          : `${Math.floor(hours / 24)} gün`;
  return { short, text: waited(since, now).text, level } as const;
}
