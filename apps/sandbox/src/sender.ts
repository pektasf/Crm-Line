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

export interface Sender {
  enabled(): boolean;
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
