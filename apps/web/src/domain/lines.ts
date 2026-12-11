import type { GapView, SendingLimitsView } from "../services/api";

/** Çubuk dolgusu 0-100 arasında tam sayı; sınır geçersizse 0 (çubuk boş çizilir). */
export function barPercent(sent: number, limit: number): number {
  if (!Number.isFinite(sent) || !Number.isFinite(limit) || limit <= 0) return 0;
  return Math.round(Math.min(100, Math.max(0, (sent / limit) * 100)));
}

export type LimitTone = "neutral" | "caution" | "danger";

/** Tasarım sözleşmesi §4-4: %80 altı nötr, %80-99 dikkat, %100 ve üstü kritik. */
export function limitTone(sent: number, limit: number): LimitTone {
  if (limit <= 0 || sent >= limit) return "danger";
  return sent / limit >= 0.8 ? "caution" : "neutral";
}

export const usageText = (sent: number, limit: number) => `${sent} / ${limit}`;

/** Hattın kayan 24 saatlik panel gönderimi ve günlük sınırı (ADR-019); uç yoksa null. */
export function limitFor(
  view: SendingLimitsView | null,
  lineId: string,
): { sent: number; limit: number } | null {
  const row = view?.lines.find((l) => l.lineId === lineId);
  return view && row ? { sent: row.sentLast24h, limit: view.limits.perDay } : null;
}

/** Hat sahibi (ayrım kuralı): kullanıcısız hat "Ortak hat"tır ve bağlantı taşımaz. */
export function ownerLabel(
  userId: string | null,
  nameOf: (id: string) => string,
): { shared: boolean; name: string } {
  if (userId === null) return { shared: true, name: "Ortak hat" };
  return { shared: false, name: nameOf(userId) || "Kullanıcı" };
}

/** Son 3 kopukluk, en yenisi önde. */
export function lastGaps(gaps: readonly GapView[]): GapView[] {
  return [...gaps].sort((a, b) => Date.parse(b.from) - Date.parse(a.from)).slice(0, 3);
}

const ZONE = "Europe/Istanbul";

function parts(iso: string) {
  const f = new Intl.DateTimeFormat("tr-TR", {
    timeZone: ZONE,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const get = Object.fromEntries(f.formatToParts(new Date(iso)).map((p) => [p.type, p.value]));
  const month = String(get.month).replace(".", "");
  return { date: `${get.day} ${month}`, time: `${get.hour}:${get.minute}` };
}

/** "11 Ara 10:20 – 10:45 · hat" parçaları; bitiş yoksa kopukluk sürüyor. */
export function formatGap(gap: GapView): {
  from: string;
  to: string | null;
  kind: string;
  ongoing: boolean;
} {
  const a = parts(gap.from);
  const kind = gap.kind === "line" ? "hat" : "panel";
  const from = `${a.date} ${a.time}`;
  if (gap.to === null) return { from, to: null, kind, ongoing: true };
  const b = parts(gap.to);
  return { from, to: b.date === a.date ? b.time : `${b.date} ${b.time}`, kind, ongoing: false };
}
