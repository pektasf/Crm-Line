import { LIMITS } from "../../../sandbox/src/sender.js";
import type { ArchiveLineView, GapView, LineView, SendingLimitsView, User } from "../services/api";
import { LINE_STATUS } from "./inbox";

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

// ---- Hatlar sayfası açıklamaları (K45: berraklık) -------------------------------------------

/**
 * Hat durumlarının anlamı (Hatlar yardım kartı ve kullanım kılavuzu). Etiketler LINE_STATUS ile
 * aynı kaynaktan okunur; her durumun açıklaması vardır (test).
 */
export const LINE_STATUS_HELP: readonly { status: string; label: string; text: string }[] = (
  [
    ["WORKING", "Telefon panele bağlı. Mesajlar gelir, panelden yanıt verilebilir."],
    [
      "SCAN_QR_CODE",
      "Bağlantı başladı; telefonla QR okutulmasını bekliyor. Kod birkaç saniyede bir yenilenir.",
    ],
    ["STARTING", "Oturum açılıyor. Birkaç saniye içinde QR bekleniyor ya da Bağlı olur."],
    ["STOPPED", "Oturum durduruldu (ör. Kes ile). Yeniden bağlamak için Bağla deyip QR okutun."],
    ["NONE", "Hat açıldı ama hiç bağlanmadı. Bağla deyip QR okutun."],
    [
      "FAILED",
      "Bağlantı kurulamadı ya da QR'ın süresi doldu. Bağla'ya yeniden basıp yeni QR okutun.",
    ],
    [
      "UNREACHABLE",
      "Panel WhatsApp sunucusuna (WAHA) ulaşamıyor. Sorun hatta değil sunucudadır; sunucu açılınca düzelir.",
    ],
  ] as const
).map(([status, text]) => ({ status, label: LINE_STATUS[status] ?? status, text }));

/** Panelden gönderim kuralları; sayılar gönderim kapısının kendi sabitinden (sender.ts LIMITS). */
export const SENDING_RULES = {
  perHour: LIMITS.perHour,
  perDay: LIMITS.perDay,
  minGapSec: Math.round(LIMITS.minGapMs / 1000),
  maxLength: LIMITS.maxLength,
} as const;

export const sendingRulesText = () =>
  `Hat başına saatte en çok ${SENDING_RULES.perHour}, son 24 saatte en çok ${SENDING_RULES.perDay} mesaj; ` +
  `iki mesaj arasında en az ${SENDING_RULES.minGapSec} saniye; mesaj en çok ${SENDING_RULES.maxLength} karakter.`;

export type NewLineBlock = "loading" | "users_failed" | "no_free_user" | "offline";

/** Yeni hat açılamıyorsa nedeni; açılabiliyorsa null. Düğme gizlenmez, bu nedenle kapanır. */
export function newLineBlock(i: {
  users: readonly User[] | null;
  usersFailed: boolean;
  lines: readonly Pick<LineView, "userId">[];
  offline: boolean;
}): { free: User[]; block: NewLineBlock | null } {
  const free = (i.users ?? []).filter((u) => !i.lines.some((l) => l.userId === u.id));
  if (i.offline) return { free, block: "offline" };
  if (i.usersFailed) return { free, block: "users_failed" };
  if (!i.users) return { free, block: "loading" };
  return { free, block: free.length === 0 ? "no_free_user" : null };
}

export const NEW_LINE_BLOCK_TEXT: Record<NewLineBlock, string> = {
  loading: "Kullanıcı listesi yükleniyor…",
  users_failed: "Kullanıcı listesi alınamadı.",
  no_free_user:
    "Her kullanıcıya en çok bir hat açılır ve tüm etkin kullanıcıların hattı var. Yeni hat için önce kullanıcı ekleyin ya da kullanılmayan bir hattı kaldırın.",
  offline: "Bağlantı yok; hat açılamaz.",
};

/**
 * Kaldırılabilir mi: kullanıcısız "Ortak hat" kurulumun ana hattıdır (sunucu 409 main_line);
 * yalnız bağlantısı kesilir. Etkin listede kullanıcısız başka hat olmaz (kaldırılan hat listeden
 * çıkar).
 */
export const lineRemovable = (line: Pick<LineView, "userId">) => line.userId !== null;

export const MAIN_LINE_REASON =
  "Ortak hat (kurulum hattı) kaldırılamaz; yalnız bağlantısı kesilir.";

/** Kaldırma sonucu: ne oldu, kullanıcıdan ne bekleniyor. */
export function archiveOutcome(
  name: string,
  res: ArchiveLineView,
): { text: string; needsAction: boolean } {
  const base =
    res.chats > 0
      ? `${name} hattı kaldırıldı. ${res.chats} sohbet silinmedi; "Kaldırılan hatlar" listesinde duruyor.`
      : `${name} hattı kaldırıldı. Hatta sohbet yoktu; listeden tamamen çıktı.`;
  if (res.sessionClosed) return { text: base, needsAction: false };
  return {
    text: `${base} WhatsApp oturumu kapatılamadı: telefonda WhatsApp > Bağlı cihazlar'dan bu cihazı kaldırın.`,
    needsAction: true,
  };
}

/** Sunucunun kaldırma ret kodu → metin. */
export function archiveFailure(code: unknown): string {
  if (code === "main_line") return MAIN_LINE_REASON;
  if (code === "not_found") return "Hat bulunamadı; zaten kaldırılmış olabilir. Liste yenilendi.";
  return "Hat kaldırılamadı. Bağlantınızı denetleyip yeniden deneyin.";
}

/** "11 Ara 2026" (kaldırılma tarihi). */
export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
  })
    .format(new Date(iso))
    .replace(".", "");
}
