/** Raporlar ekranının saf hesapları (tasarım sözleşmesi §7). Girdi: canlı durum + takip satırları. */
import { CRITICAL_MINUTES, WARN_MINUTES } from "../../../sandbox/src/wait-levels.js";
import type {
  ChatView,
  FirstResponseReportView,
  LineView,
  UserActivityView,
  VolumeReportView,
} from "../services/api";
import { waited, waitingChats } from "./follow.js";

/** İlk yanıt örneği bundan azsa dağılım yanıltıcı olur (ADR-020 riskler). */
export const LOW_SAMPLE = 5;

export interface WaitBuckets {
  fresh: number;
  late: number;
  overdue: number;
}

/** Bekleyen sohbetleri sunucuyla ortak 15/60 dk eşiklerine göre kovalar. */
export function waitBuckets(chats: readonly ChatView[], now = Date.now()): WaitBuckets {
  const out: WaitBuckets = { fresh: 0, late: 0, overdue: 0 };
  for (const c of waitingChats([...chats])) out[waited(c.waitingSince, now).level] += 1;
  return out;
}

/** Etkin kullanıcıların 7 günlük ortalama ilk yanıtı (sn); veri yoksa null. */
export function averageFirstResponse(rows: readonly UserActivityView[] | null): number | null {
  const values = (rows ?? [])
    .filter((r) => !r.suspended && r.avgFirstResponseSec !== null)
    .map((r) => r.avgFirstResponseSec as number);
  return values.length === 0 ? null : Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

export function reportKpis(
  chats: readonly ChatView[],
  people: readonly UserActivityView[] | null,
  now = Date.now(),
) {
  const b = waitBuckets(chats, now);
  return {
    waiting: b.fresh + b.late + b.overdue,
    overdue: b.overdue,
    unread: chats.filter((c) => c.unread > 0).length,
    avgFirstResponseSec: averageFirstResponse(people),
  };
}

/** Çubuk genişliği 0–100 tam sayı; payda 0 ise 0. */
export const barPct = (value: number, total: number): number =>
  total <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((value / total) * 100)));

/** Hat başına bekleyen ve okunmamış sohbet; çubuk payı en büyük hatta göre (= 100). */
export function lineReport(lines: readonly LineView[], chats: readonly ChatView[]) {
  const rows = lines.map((l) => {
    const own = chats.filter((c) => c.lineId === l.id);
    return {
      id: l.id,
      name: l.name,
      status: l.status,
      waiting: own.filter((c) => c.waitingSince !== null).length,
      unread: own.filter((c) => c.unread > 0).length,
    };
  });
  const max = Math.max(0, ...rows.map((r) => r.waiting));
  return rows.map((r) => ({ ...r, pct: barPct(r.waiting, max) }));
}

/** Hattı olan etkin kullanıcılar, ada göre. */
export const staffRows = (rows: readonly UserActivityView[]): UserActivityView[] =>
  rows.filter((u) => !u.suspended && u.lineId).sort((a, b) => a.name.localeCompare(b.name, "tr"));

const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

/** "2026-12-09" → "9 Ara" (saat dilimi hesabı yok; sunucu günü olduğu gibi). */
export function dayLabel(date: string): string {
  const [, m, d] = date.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1] ?? ""}`;
}

/**
 * Günlük hacim satırları. `since` öncesi günler "veri yok"tur (0 değildir); çubuk en büyük
 * bilinen güne göre.
 */
export function volumeRows(report: VolumeReportView) {
  const known = (date: string) => report.since !== null && date >= report.since;
  const max = Math.max(
    0,
    ...report.days.filter((d) => known(d.date)).map((d) => d.received + d.sent),
  );
  return report.days.map((d) => {
    const isKnown = known(d.date);
    const total = d.received + d.sent;
    return {
      date: d.date,
      label: dayLabel(d.date),
      received: d.received,
      sent: d.sent,
      total,
      known: isKnown,
      pct: isKnown ? barPct(total, max) : 0,
    };
  });
}

const FIRST_RESPONSE_LABELS = {
  under15m: `<${WARN_MINUTES} dk`,
  from15to60m: `${WARN_MINUTES}–${CRITICAL_MINUTES} dk`,
  over60m: `${CRITICAL_MINUTES} dk+`,
} as const;
export type FirstResponseKey = keyof typeof FIRST_RESPONSE_LABELS;

export function firstResponseRows(report: FirstResponseReportView) {
  const keys = ["under15m", "from15to60m", "over60m"] as const;
  return {
    lowSample: report.total > 0 && report.total < LOW_SAMPLE,
    rows: keys.map((key) => ({
      key,
      label: FIRST_RESPONSE_LABELS[key],
      count: report.buckets[key],
      pct: barPct(report.buckets[key], report.total),
    })),
  };
}

export const WAIT_LABELS = {
  fresh: `<${WARN_MINUTES} dk`,
  late: `${WARN_MINUTES}–${CRITICAL_MINUTES} dk`,
  overdue: `${CRITICAL_MINUTES} dk+`,
} as const;
