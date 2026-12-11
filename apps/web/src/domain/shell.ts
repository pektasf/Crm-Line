import type { ChatView, LineView } from "../services/api";

export type LineHealth = {
  online: number;
  total: number;
  /** ok: hepsi çevrimiçi · partial: bir kısmı · down: hiçbiri · none: hat yok. */
  level: "ok" | "partial" | "down" | "none";
};

/** Üst çubuktaki "x/y hat çevrimiçi" rozeti: yalnız WORKING çevrimiçi sayılır. */
export function lineHealth(lines: readonly LineView[]): LineHealth {
  const total = lines.length;
  const online = lines.filter((l) => l.status === "WORKING").length;
  const level = total === 0 ? "none" : online === total ? "ok" : online === 0 ? "down" : "partial";
  return { online, total, level };
}

/** Yan menü genişlik tercihi (localStorage). Bilinmeyen değer daralmış sayılır. */
export const RAIL_PREF_KEY = "izgi.rail.open";
export const readRailOpen = (stored: string | null) => stored === "1";

/**
 * Sağ çekmece açık/kapalı tercihi (localStorage, ADR-022 dilim 5). Yalnız "1"/"0" yazılır; hasta
 * adı veya metni yazılmaz. Bilinmeyen ya da boş değerde genişliğe göre varsayılan: geniş ekranda
 * (≥ `DETAILS_WIDE_MIN`, çekmece yan sütun) açık, dar ekranda (örtü) kapalı.
 */
export const DETAILS_PREF_KEY = "izgi.details.open";
export const DETAILS_WIDE_MIN = 1200;
export const readDetailsOpen = (stored: string | null, wide: boolean): boolean =>
  stored === "1" ? true : stored === "0" ? false : wide;

/** Yan menü rozetleri: okunmamış sohbet, yanıt bekleyen sohbet, bağlı olmayan hat sayısı. */
export function railBadges(
  chats: readonly Pick<ChatView, "unread" | "waitingSince">[],
  lines: readonly LineView[],
) {
  return {
    unread: chats.filter((c) => c.unread > 0).length,
    waiting: chats.filter((c) => c.waitingSince !== null).length,
    lineAlerts: lines.filter((l) => l.status !== "WORKING").length,
  };
}

export type StatusTone = "ok" | "caution" | "info" | "neutral" | "warn";

/**
 * Hat durumu → rozet tonu ve ikon (tasarım aşama 1 §3.7). Etiket metni `statusLabel`'dan gelir;
 * renk tek başına anlam taşımaz. Bilinmeyen/hata durumları uyarı sayılır.
 */
export function lineStatusTone(status: string): {
  tone: StatusTone;
  icon: "check" | "qr" | "refresh" | "pause" | "alert";
} {
  if (status === "WORKING") return { tone: "ok", icon: "check" };
  if (status === "SCAN_QR_CODE") return { tone: "caution", icon: "qr" };
  if (status === "STARTING") return { tone: "info", icon: "refresh" };
  if (status === "STOPPED" || status === "NONE") return { tone: "neutral", icon: "pause" };
  return { tone: "warn", icon: "alert" };
}

/** Sohbet listesi satır yoğunluğu (localStorage). Varsayılan sıkı; yalnız "comfy" rahat sayılır. */
export const DENSITY_PREF_KEY = "izgi.list.density";
export type Density = "compact" | "comfy";
export const readDensity = (stored: string | null): Density =>
  stored === "comfy" ? "comfy" : "compact";

/** Hatlar görünüm tercihi (localStorage). Varsayılan tablo. */
export const LINES_VIEW_PREF_KEY = "izgi.lines.view";
export type LinesView = "table" | "cards";
export const readLinesView = (stored: string | null): LinesView =>
  stored === "cards" ? "cards" : "table";

export type LineStatusFilter = "all" | "ok" | "attention";

/** Hatlar süzgeci: durum (bağlı / dikkat) ve hat ya da kullanıcı adında arama (Türkçe küçük harf). */
export function filterLines<T extends LineView>(
  lines: readonly T[],
  status: LineStatusFilter,
  query: string,
  userName: (userId: string | null) => string,
): T[] {
  const q = query.trim().toLocaleLowerCase("tr");
  return lines.filter((l) => {
    if (status === "ok" && l.status !== "WORKING") return false;
    if (status === "attention" && l.status === "WORKING") return false;
    if (!q) return true;
    return (
      l.name.toLocaleLowerCase("tr").includes(q) ||
      userName(l.userId).toLocaleLowerCase("tr").includes(q)
    );
  });
}

/**
 * Üst bant yüksekliği `delta` kadar değişince içerik kaydırıcısının yeni konumu: kullanıcı
 * kaydırmışsa (konum > 0) görünen içerik ekranda yerinde kalsın diye aynı miktar kaydırılır;
 * en üstteyken dokunulmaz (bant içeriği doğal olarak aşağı iter, kaybolan satır olmaz).
 */
export function anchoredScrollTop(scrollTop: number, delta: number): number {
  if (scrollTop <= 0 || delta === 0) return scrollTop;
  return Math.max(0, scrollTop + delta);
}

/** Kaydırma konumu okunup yazılabilen öğe (HTMLElement ya da testte sahte kaydırıcı). */
export interface ScrollTarget {
  scrollTop: number;
}

/**
 * Bant alanı çapası (BannerArea'nın mantığı, DOM'suz). Bant yüksekliği her değiştiğinde
 * çağrılır; farkı hesaplar ve kaydırıcıları `anchoredScrollTop` ile aynı miktar kaydırır.
 *
 * `lastTop`: kaydırıcının bant değişiminden önceki son konumu. Tarayıcı, alan büyüyünce konumu
 * yerleşim sırasında en çoğa kırpar (ör. en alttayken bant kalkınca); kırpılmış değerden yeniden
 * çıkarmak içeriği iki kez kaydırırdı. Bilinmiyorsa güncel konum kullanılır.
 */
export function createBannerAnchor(
  initialHeight: number,
  lastTop: (target: ScrollTarget) => number | undefined = () => undefined,
) {
  let prev = initialHeight;
  return (height: number, targets: Iterable<ScrollTarget>): number => {
    const delta = height - prev;
    prev = height;
    if (delta === 0) return 0;
    for (const target of targets) {
      const next = anchoredScrollTop(lastTop(target) ?? target.scrollTop, delta);
      if (next !== target.scrollTop) target.scrollTop = next;
    }
    return delta;
  };
}
