/*
 * Gönderim kapısı (K16, ADR-011): kapalı başlar; yalnızca size yazmış sohbete, insan
 * tıklamasıyla, tek tek. Toplu/otomatik gönderim ve insan taklidi yoktur. Belirsiz veya
 * başarısız sonuçta tekrar denenmez ve gönderim kendiliğinden kapanır.
 */
import type { OutgoingFile } from "./outgoing.js";

export const LIMITS = { minGapMs: 3_000, perHour: 30, perDay: 100, maxLength: 2_000 };

export const SEND_RESULTS = {
  bad_file: "Bu dosya gönderilemez (izinli tür, en çok 16 MB).",
  sent: "Gönderildi.",
  off: "Gönderim kapalı.",
  empty: "Boş veya çok uzun mesaj gönderilmedi (en çok 2000 karakter).",
  no_target: "Bu sohbet size yazmadığı için yanıt verilemez.",
  busy: "Bir önceki gönderim bitmedi veya çok hızlı; birkaç saniye bekleyin.",
  limit: "Gönderim sınırı doldu (saatte 30, günde 100).",
  failed: "Gönderilemedi veya sonucu belirsiz. Gönderim kapatıldı; telefondan kontrol edin.",
} as const;

export type SendResult = keyof typeof SEND_RESULTS;

/** Bir hattın kapı sayaçlarından türetilen salt okunur özet (ADR-019). */
export interface LineUsage {
  sentLastHour: number;
  sentLast24h: number;
  remainingHour: number;
  remainingDay: number;
  /** Sınır doluysa en eski kaydın düşeceği an (ISO); aksi halde null. */
  nextSlotAt: string | null;
}

export interface Sender {
  enabled(): boolean;
  /**
   * Salt okunur: sayaçları budamaz, kaydetmez, kapıyı etkilemez. Anahtar, sayaç anahtarıdır
   * (`lineOf` çıktısı = WAHA oturum adı), hat kimliği değil. Sayacı olmayan anahtar sıfır döner.
   */
  usage(line: string): LineUsage;
  setEnabled(value: boolean): void;
  send(chatId: string, text: string): Promise<SendResult>;
  /** Dosya ve ses; metinle aynı kapı ve aynı sayaçlar. */
  sendFile(chatId: string, file: OutgoingFile): Promise<SendResult>;
}

export function createSender<T = string>(deps: {
  target: (chatId: string) => Promise<T | null>;
  sendText: (target: T, text: string) => Promise<void>;
  sendMedia: (target: T, file: OutgoingFile) => Promise<void>;
  /** Sınırların ayrı sayıldığı hat. */
  lineOf?: (target: T) => string;
  logError: (context: string, code: string) => void;
  now?: () => number;
  /** Hat başına gönderim zamanları; verilmezse bellekte tutulur. */
  counts?: { load(): Record<string, number[]>; save(value: Record<string, number[]>): void };
}): Sender {
  const now = deps.now ?? Date.now;
  let enabled = false;
  let busy = false;
  // Sayaçlar yeniden başlatmada korunur; gönderim yine kapalı başlar.
  const counters = new Map<string, number[]>(Object.entries(deps.counts?.load() ?? {}));

  async function attempt(
    chatId: string,
    deliver: (target: T) => Promise<void>,
  ): Promise<SendResult> {
    const chatRef = await deps.target(chatId);
    if (!chatRef) return "no_target";
    const line = deps.lineOf?.(chatRef) ?? "";
    const sent = (counters.get(line) ?? []).filter((t) => now() - t < 86_400_000);
    counters.set(line, sent);
    const lastHour = sent.filter((t) => now() - t < 3_600_000).length;
    if (sent.length >= LIMITS.perDay || lastHour >= LIMITS.perHour) return "limit";
    if (sent.length > 0 && now() - sent[sent.length - 1]! < LIMITS.minGapMs) return "busy";
    if (!enabled) return "off";
    sent.push(now());
    try {
      // Gönderimden önce yazılır: yarıda kapanırsa sınır aşılmaz.
      deps.counts?.save(Object.fromEntries(counters));
      await deliver(chatRef);
      return "sent";
    } catch (error) {
      enabled = false;
      const message = (error as Error).message;
      deps.logError("gonderim", /^waha_http_\d+$/.test(message) ? message : (error as Error).name);
      return "failed";
    }
  }

  async function exclusive(
    chatId: string,
    deliver: (target: T) => Promise<void>,
  ): Promise<SendResult> {
    if (busy) return "busy";
    busy = true;
    try {
      return await attempt(chatId, deliver);
    } finally {
      busy = false;
    }
  }

  return {
    enabled: () => enabled,
    usage(line) {
      const t = now();
      const day = (counters.get(line) ?? [])
        .filter((x) => t - x < 86_400_000)
        .sort((a, b) => a - b);
      const hour = day.filter((x) => t - x < 3_600_000);
      // Pencerede (count - limit)'inci en eski kayıt düşünce bir yer açılır.
      const opensAt = (list: number[], limit: number, windowMs: number) =>
        list.length >= limit ? list[list.length - limit]! + windowMs : null;
      const slots = [
        opensAt(hour, LIMITS.perHour, 3_600_000),
        opensAt(day, LIMITS.perDay, 86_400_000),
      ].filter((x): x is number => x !== null);
      return {
        sentLastHour: hour.length,
        sentLast24h: day.length,
        remainingHour: Math.max(0, LIMITS.perHour - hour.length),
        remainingDay: Math.max(0, LIMITS.perDay - day.length),
        nextSlotAt: slots.length ? new Date(Math.max(...slots)).toISOString() : null,
      };
    },
    setEnabled: (value) => {
      enabled = value;
    },
    async send(chatId, text) {
      if (!enabled) return "off";
      const body = text.trim();
      if (!body || body.length > LIMITS.maxLength) return "empty";
      return exclusive(chatId, (ref) => deps.sendText(ref, body));
    },
    async sendFile(chatId, file) {
      if (!enabled) return "off";
      return exclusive(chatId, (ref) => deps.sendMedia(ref, file));
    },
  };
}
