/** Kullanıcı takibi görünümü: süre metinleri, hat durumu ve sıralama. */
import type { UserActivityView } from "../../../sandbox/src/activity-types.js";
import { minutesSince } from "../../../sandbox/src/wait-levels.js";

/** "az önce", "5 dk önce", "3 sa önce", "2 gün önce"; bilinmiyorsa "—". */
export function ago(iso: string | null, now = Date.now()): string {
  if (!iso) return "—";
  const minutes = minutesSince(iso, now);
  if (minutes < 1) return "az önce";
  if (minutes < 60) return `${minutes} dk önce`;
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? `${hours} sa önce` : `${Math.floor(hours / 24)} gün önce`;
}

/** Saniyeyi "45 sn", "5 dk", "1 sa 5 dk" yazar; yoksa "—". */
export function shortDuration(seconds: number | null): string {
  if (seconds === null) return "—";
  if (seconds < 60) return `${seconds} sn`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} dk`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} sa${rest ? ` ${rest} dk` : ""}`;
}

/** En uzun bekleyen önde; bekleyeni olmayanlar adla sonda. Askıdakiler en sonda. */
export function sortActivity(rows: UserActivityView[]): UserActivityView[] {
  const key = (r: UserActivityView) =>
    r.longestWaitingSince ? Date.parse(r.longestWaitingSince) : Infinity;
  return [...rows].sort(
    (a, b) =>
      Number(a.suspended) - Number(b.suspended) ||
      key(a) - key(b) ||
      a.name.localeCompare(b.name, "tr"),
  );
}

/** Hat bağlı değilse veya hiç yoksa dikkat ister. */
export const lineOk = (r: UserActivityView) => r.lineStatus === "WORKING";
