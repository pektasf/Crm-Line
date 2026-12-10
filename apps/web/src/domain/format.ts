const zone = { timeZone: "Europe/Istanbul" } as const;
// Intl.DateTimeFormat kurmak pahalıdır; liste her çizimde yüzlerce satır biçimler (dilim 2).
const formatters = new Map<string, Intl.DateTimeFormat>();
const format = (iso: string, options: Intl.DateTimeFormatOptions) => {
  const key = JSON.stringify(options);
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("tr-TR", { ...options, ...zone });
    formatters.set(key, formatter);
  }
  return formatter.format(new Date(iso));
};

export const clock = (iso: string) => format(iso, { hour: "2-digit", minute: "2-digit" });
export const day = (iso: string) => format(iso, { day: "numeric", month: "long" });
export const dayAndClock = (iso: string) => `${day(iso)} ${clock(iso)}`;
/** Bugünse saat, değilse gün. */
export const listTime = (iso: string, now = new Date()) =>
  day(iso) === day(now.toISOString()) ? clock(iso) : day(iso);

/** Son güncellemeden bu yana: "az önce", "12 sn önce", "3 dk önce", "2 sa önce". */
export function ago(since: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.floor((now - since) / 1000));
  if (seconds < 5) return "az önce";
  if (seconds < 60) return `${seconds} sn önce`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} dk önce`;
  return `${Math.floor(minutes / 60)} sa önce`;
}

/** "Prof. Dr. Selim Karaaslan" -> "SK" */
export function initials(name: string): string {
  const words = name.split(/\s+/).filter((word) => word.length > 0);
  const meaningful = words.filter((word) => !/^(dr|prof|op|uz|doç)\.?$/i.test(word));
  const source = meaningful.length > 0 ? meaningful : words;
  return source
    .slice(0, 2)
    .map((word) => word[0] ?? "")
    .join("")
    .toLocaleUpperCase("tr-TR");
}
