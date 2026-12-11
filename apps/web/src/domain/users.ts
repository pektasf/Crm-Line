/** Kullanıcılar sayfası görünüm hesapları: süzgeç, sayılar, özet (yalnız görünüm, iş kuralı değil). */
import type { UserActivityView } from "../../../sandbox/src/activity-types.js";
import type { User } from "../../../sandbox/src/api-types.js";

export type UserFilter = "all" | "admin" | "agent" | "suspended";

/** Takip > Kullanıcılar kartında en çok bu kadar satır görünür (sözleşme §5.1). */
export const FOLLOW_USERS_LIMIT = 8;

const matches = (u: UserActivityView, filter: UserFilter) =>
  filter === "all" || (filter === "suspended" ? u.suspended : filter === u.role);

/** Sekme + ad ya da e-posta araması (Türkçe küçük harf). */
export function filterUsers(
  rows: readonly UserActivityView[],
  filter: UserFilter,
  query: string,
): UserActivityView[] {
  const q = query.trim().toLocaleLowerCase("tr");
  return rows.filter(
    (u) =>
      matches(u, filter) &&
      (!q ||
        u.name.toLocaleLowerCase("tr").includes(q) ||
        u.email.toLocaleLowerCase("tr").includes(q)),
  );
}

/** Sekme sayıları; süzgeçten (arama dahil) önceki kümeden hesaplanır. */
export function userCounts(rows: readonly UserActivityView[]): Record<UserFilter, number> {
  const count = (filter: UserFilter) => rows.filter((u) => matches(u, filter)).length;
  return {
    all: rows.length,
    admin: count("admin"),
    agent: count("agent"),
    suspended: count("suspended"),
  };
}

/** KPI değerleri: etkin, askıda, tüm kullanıcıların toplam yanıt bekleyeni (sözleşme §5.2). */
export function userSummary(rows: readonly UserActivityView[]) {
  const active = rows.filter((u) => !u.suspended);
  return {
    active: active.length,
    suspended: rows.length - active.length,
    waiting: rows.reduce((sum, u) => sum + u.waitingChats, 0),
  };
}

/** Sıralı listeden ilk FOLLOW_USERS_LIMIT satır; gizlenen sayısı "Tümü" bağlantısı içindir. */
export function limitStaff<T>(rows: readonly T[]): { shown: T[]; hidden: number } {
  return {
    shown: rows.slice(0, FOLLOW_USERS_LIMIT),
    hidden: Math.max(0, rows.length - FOLLOW_USERS_LIMIT),
  };
}

/**
 * Etkinlik alınamadığında kullanıcı listesinden (yalnız etkin kullanıcılar döner) satır kurar.
 * Etkinlik alanları boştur; arayüz bu durumda etkinlik sütunlarına "—" yazar, sayı çizmez.
 */
export function stubActivity(user: User): UserActivityView {
  return {
    ...user,
    suspended: false,
    lineId: null,
    lineStatus: null,
    lastLoginAt: null,
    lastSeenAt: null,
    openChats: 0,
    waitingChats: 0,
    longestWaitingSince: null,
    sentToday: 0,
    receivedToday: 0,
    avgFirstResponseSec: null,
  };
}
