/**
 * Ekip ve hat radarı (ADR-022 dilim 6): Takip sayfasının hat tablosu. Saf hesap; yalnız mevcut
 * veri (`state.lines`, `state.chats[].waitingSince`, `/api/users/activity`). Yeni uç yok.
 */
import type { UserActivityView } from "../../../sandbox/src/activity-types.js";
import type { ChatView, LineView } from "../../../sandbox/src/api-types.js";
import { minutesSince, waitLevel } from "../../../sandbox/src/wait-levels.js";
import { filterLines, lineStatusTone, type StatusTone } from "./shell.js";

/** Kullanıcısız hattın görünen sahibi. */
export const SHARED_LINE = "Ortak hat";

/**
 * Hat sahibi: etkinlik satırı `lineId` ile eşleşen kullanıcı; hat kullanıcısızsa ortak hat;
 * hat bir kullanıcıya bağlı ama etkinlik alınamadıysa bilinmiyor.
 */
export type RadarOwner =
  { kind: "user"; name: string; suspended: boolean } | { kind: "shared" } | { kind: "unknown" };

export interface RadarRow extends LineView {
  owner: RadarOwner;
  /** Aramada ve ekranda kullanılan sahip adı; bilinmiyorsa "". */
  ownerName: string;
  /** Bağlı (WORKING) değil: radarda önde. */
  down: boolean;
  tone: StatusTone;
  /** Yanıt bekleyen sohbet sayısı. */
  waiting: number;
  /** ≥15 dk bekleyen (≥60 dk dahil). */
  late: number;
  /** ≥60 dk bekleyen. */
  overdue: number;
  /** En uzun bekleyenin bekleme başlangıcı. */
  since: string | null;
  /**
   * Hat sahibinin son 7 gündeki ilk yanıt ortalaması (sn). Kullanıcı bazlıdır, hat bazlı
   * değildir; ortak hatta, etkinlik alınamadığında veya yanıtlanan yoksa null ("—").
   */
  avgFirstResponseSec: number | null;
}

type Tally = { waiting: number; late: number; overdue: number; since: string | null };

/** Hat başına bekleme sayıları, sohbetler üzerinde tek geçişte (50+ hatta doğrusal). */
function tallyByLine(
  chats: readonly Pick<ChatView, "lineId" | "waitingSince">[],
  now: number,
): Map<string, Tally> {
  const out = new Map<string, Tally>();
  for (const c of chats) {
    if (c.waitingSince === null) continue;
    const t = out.get(c.lineId) ?? { waiting: 0, late: 0, overdue: 0, since: null };
    const level = waitLevel(minutesSince(c.waitingSince, now));
    t.waiting += 1;
    if (level !== "fresh") t.late += 1;
    if (level === "overdue") t.overdue += 1;
    if (t.since === null || Date.parse(c.waitingSince) < Date.parse(t.since)) {
      t.since = c.waitingSince;
    }
    out.set(c.lineId, t);
  }
  return out;
}

function ownerOf(line: LineView, user: UserActivityView | undefined): RadarOwner {
  if (user) return { kind: "user", name: user.name, suspended: user.suspended };
  return line.userId === null ? { kind: "shared" } : { kind: "unknown" };
}

/**
 * Radar satırları. Sıra: bağlı olmayan hat önde, sonra ≥60 dk bekleyen sayısı, sonra ≥15 dk
 * bekleyen sayısı (çoktan aza), sonra hat adı. `activity` null ise (alınamadı/yükleniyor) tablo
 * yine çizilir; sahip ve ilk yanıt bilinmez.
 */
export function radarRows(
  lines: readonly LineView[],
  chats: readonly Pick<ChatView, "lineId" | "waitingSince">[],
  activity: readonly UserActivityView[] | null,
  now = Date.now(),
): RadarRow[] {
  const tally = tallyByLine(chats, now);
  const byLine = new Map<string, UserActivityView>();
  for (const u of activity ?? []) if (u.lineId) byLine.set(u.lineId, u);
  return lines
    .map((line): RadarRow => {
      const user = byLine.get(line.id);
      const owner = ownerOf(line, user);
      const t = tally.get(line.id);
      return {
        ...line,
        owner,
        ownerName: owner.kind === "user" ? owner.name : owner.kind === "shared" ? SHARED_LINE : "",
        down: line.status !== "WORKING",
        tone: lineStatusTone(line.status).tone,
        waiting: t?.waiting ?? 0,
        late: t?.late ?? 0,
        overdue: t?.overdue ?? 0,
        since: t?.since ?? null,
        avgFirstResponseSec: user ? user.avgFirstResponseSec : null,
      };
    })
    .sort(
      (a, b) =>
        Number(b.down) - Number(a.down) ||
        b.overdue - a.overdue ||
        b.late - a.late ||
        a.name.localeCompare(b.name, "tr"),
    );
}

/** Radar araması: hat adı veya sahip adı ("Ortak hat" dahil), Türkçe küçük harf (filterLines). */
export function filterRadar(rows: readonly RadarRow[], query: string): RadarRow[] {
  const owners = new Map(rows.map((r) => [r.id, r.ownerName]));
  // filterLines sahibi userId ile sorar; radarda sahip hat kimliğine bağlıdır.
  const keyed = rows.map((r) => ({ ...r, userId: r.id }));
  const hits = new Set(
    filterLines(keyed, "all", query, (id) => owners.get(id ?? "") ?? "").map((r) => r.id),
  );
  return rows.filter((r) => hits.has(r.id));
}

/** Özet şeridi: bağlı hat x/y ve bekleme uyarısı (≥15 dk, ≥60 dk dahil) sayıları. */
export function radarSummary(rows: readonly RadarRow[]) {
  let online = 0;
  let waiting = 0;
  let late = 0;
  let overdue = 0;
  for (const r of rows) {
    if (!r.down) online += 1;
    waiting += r.waiting;
    late += r.late;
    overdue += r.overdue;
  }
  return { online, total: rows.length, waiting, late, overdue };
}
