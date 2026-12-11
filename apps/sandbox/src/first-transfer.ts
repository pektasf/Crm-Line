/*
 * K40 ilk aktarım (ADR-018): yalnız sandbox'ın YENİ açtığı Lead için, Lead açıldığı anda kayıtlı
 * olan sohbetin ilk GELEN mesajları Not, ilk görsel/belgeleri ek dosya olarak BİR KEZ yazılır.
 * Var olan Lead'e ve sonradan gelen mesajlara hiçbir şey yazılmaz (K5/K13 genel kural sürer).
 *
 * İdempotans: durum json dosyasında (sohbet kimliği, Lead kimliği, mesaj kimlikleri; numara ve
 * metin YOK). İstekten önce "uçuşta" işareti yazılır; yarıda kapanırsa o öğe tekrar gönderilmez
 * (belirsiz sayılır). Loglarda yalnız güvenli kod.
 */
import type { JsonFile } from "./json-file.js";
import { downloadName, matchesContent, mediaKind } from "./media.js";
import { transient, ZohoError, type ZohoLeads } from "./zoho.js";

export interface TransferMessage {
  id: string;
  sentAt: Date;
  text: string | null;
  media: { key: string; mime: string; fileName: string | null } | null;
}

export interface TransferSource {
  /** Sohbetin ilk gelen mesajları (eski → yeni), yalnız until anına kadar kaydedilmiş olanlar. */
  firstInbound(
    chatId: string,
    until: Date,
    limit: number,
  ): Promise<{ name: string | null; messages: TransferMessage[] }>;
}

export interface TransferEntry {
  leadId: string;
  /** Lead açılış anı: sonrasında kaydedilen mesajlar aktarılmaz. */
  at: string;
  done: string[];
  /** Vazgeçilen öğe → hata kodu. */
  failed: Record<string, string>;
  tries: Record<string, number>;
  /** İsteği gönderilmiş, sonucu yazılmamış öğe. */
  inflight: string | null;
  retryAt: number;
  finished: boolean;
}

export type TransferState = Record<string, TransferEntry>;

export interface TransferConfig {
  /** İlk en çok kaç gelen mesaj Not olur (ZOHO_FIRST_MESSAGES). */
  messages: number;
  /** İlk en çok kaç görsel/belge ek olur (ZOHO_FIRST_MEDIA). */
  media: number;
  /** Bu boyutu aşan medya yüklenmez, Not'a "[medya yüklenemedi]" yazılır. */
  maxBytes: number;
}

/** [DOĞRULANACAK] Zoho Note_Content üst sınırı belgede yok; güvenli küçük sınır (ADR-018). */
export const NOTE_MAX_CHARS = 2000;
const TITLE_MAX_CHARS = 120;
const MAX_TRIES = 5;
const MEDIA_FAILED = "[medya yüklenemedi]";

const clamp = (value: string | undefined, fallback: number, max: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? Math.min(n, max) : fallback;
};

export function readTransferConfig(env: NodeJS.ProcessEnv): TransferConfig {
  return {
    messages: clamp(env.ZOHO_FIRST_MESSAGES, 10, 50),
    media: clamp(env.ZOHO_FIRST_MEDIA, 5, 20),
    // [DOĞRULANACAK] Zoho ek dosya sınırı belgede bulunamadı; 10 MB varsayılan.
    maxBytes: clamp(env.ZOHO_ATTACHMENT_MAX_MB, 10, 20) * 1024 * 1024,
  };
}

/** "gg.aa.yyyy ss:dd", Türkiye saatiyle (K9). */
export function stamp(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("tr-TR", {
      timeZone: "Europe/Istanbul",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.day}.${parts.month}.${parts.year} ${parts.hour}:${parts.minute}`;
}

/** Kod noktası sınırında kırpar (vekil çift bölünmez). */
export function clip(text: string, max: number): string {
  const chars = Array.from(text);
  return chars.length <= max ? text : `${chars.slice(0, max - 12).join("")}… [kırpıldı]`;
}

const IMAGE_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/** Aktarılacak medya: yalnız görsel ve belge (ses/video aktarılmaz). */
const transferable = (mime: string) => ["image", "file"].includes(mediaKind(mime) ?? "");

type Item = { key: string; kind: "note" | "file"; message: TransferMessage };

function plan(messages: TransferMessage[], config: TransferConfig): Item[] {
  const notes = new Set(
    messages
      .filter((m) => m.text?.trim())
      .slice(0, config.messages)
      .map((m) => m.id),
  );
  const files = new Set(
    messages
      .filter((m) => m.media && transferable(m.media.mime))
      .slice(0, config.media)
      .map((m) => m.id),
  );
  return messages.flatMap((message) => [
    ...(notes.has(message.id)
      ? [{ key: `${message.id}:not`, kind: "note" as const, message }]
      : []),
    ...(files.has(message.id) ? [{ key: `${message.id}:ek`, kind: "file" as const, message }] : []),
  ]);
}

/** Bu kodlarda tur durur, deneme hakkı tüketilmez: suç öğenin değil. */
const halting = (code: string) =>
  code === "kill_switch" || code === "not_connected" || code.startsWith("oauth_");

export interface FirstTransfer {
  /**
   * Yeni açılan Lead için aktarımı kaydeder; varsa dokunmaz (idempotent). `at` sınır anıdır:
   * mesaj kayıt zamanı (`created_at`) DB saatinden geldiği için üretimde DB saati verilmelidir
   * (uygulama saati kayarsa ilk mesajlar aktarımdan düşebilir). Verilmezse uygulama saati.
   */
  enqueue(chatId: string, leadId: string, at?: Date): void;
  run(): Promise<void>;
  /** Panel için: tamamlanmamış sohbet ve vazgeçilen öğe sayısı. */
  status(): { pending: number; failed: number };
}

export function createFirstTransfer(deps: {
  file: JsonFile<TransferState>;
  source: TransferSource;
  zoho: Pick<ZohoLeads, "createNote" | "uploadAttachment">;
  readMedia: (key: string) => Promise<Buffer>;
  config: TransferConfig;
  logError: (context: string, code: string) => void;
  /** Öğe başına, Zoho'ya gitmeden önce sorulur (kapatma anahtarı + deneme hesabı). */
  allowed?: () => boolean | Promise<boolean>;
  now?: () => number;
}): FirstTransfer {
  const now = deps.now ?? Date.now;
  let state = deps.file.load();
  let running = false;
  const save = () => deps.file.save(state);

  /** Medyayı çözer ve doğrular; yüklenemiyorsa null (Not'a yazılır). */
  async function prepare(media: NonNullable<TransferMessage["media"]>) {
    let data: Buffer;
    try {
      data = await deps.readMedia(media.key);
    } catch {
      return null;
    }
    if (data.length > deps.config.maxBytes || !matchesContent(media.mime, data)) return null;
    const name =
      mediaKind(media.mime) === "image"
        ? `whatsapp-gorsel.${IMAGE_EXT[media.mime] ?? "bin"}`
        : downloadName(media.fileName, media.mime);
    return { name, mime: media.mime, data };
  }

  async function send(entry: TransferEntry, item: Item, title: string): Promise<void> {
    const head = `[${stamp(item.message.sentAt)}]`;
    if (item.kind === "note") {
      const content = clip(`${head} ${item.message.text!.trim()}`, NOTE_MAX_CHARS);
      await deps.zoho.createNote(entry.leadId, { title, content });
      return;
    }
    const file = await prepare(item.message.media!);
    if (file) await deps.zoho.uploadAttachment(entry.leadId, file);
    else await deps.zoho.createNote(entry.leadId, { title, content: `${head} ${MEDIA_FAILED}` });
  }

  /** "stop": tüm tur durur; "later": bu sohbet sonra; "done": öğeler bitti. */
  async function transfer(
    chatId: string,
    entry: TransferEntry,
  ): Promise<"stop" | "later" | "done"> {
    const { name, messages } = await deps.source.firstInbound(chatId, new Date(entry.at), 100);
    const title = clip(name?.trim() ? `WhatsApp - ${name.trim()}` : "WhatsApp", TITLE_MAX_CHARS);
    for (const item of plan(messages, deps.config)) {
      if (entry.done.includes(item.key) || Object.hasOwn(entry.failed, item.key)) continue;
      if (entry.inflight === item.key) {
        // Önceki çalışma istek sırasında kapandı: Zoho'da oluşmuş olabilir, tekrarlanmaz.
        entry.failed[item.key] = "belirsiz";
        entry.inflight = null;
        save();
        continue;
      }
      // Her öğeden önce: anahtar tur ortasında açılırsa kalanlar Zoho'ya gitmez.
      if (deps.allowed && !(await deps.allowed())) return "stop";
      entry.inflight = item.key;
      save();
      try {
        await send(entry, item, title);
        entry.done.push(item.key);
        entry.inflight = null;
        delete entry.tries[item.key];
        save();
      } catch (error) {
        entry.inflight = null;
        const code =
          error instanceof ZohoError ? error.code : ((error as Error).name ?? "hata").slice(0, 60);
        deps.logError("ilk_aktarim", code);
        if (halting(code)) {
          save();
          return "stop";
        }
        if (transient(error)) {
          const tries = (entry.tries[item.key] ?? 0) + 1;
          entry.tries[item.key] = tries;
          if (tries < MAX_TRIES) {
            entry.retryAt = now() + Math.min(3_600_000, 60_000 * 2 ** tries);
            save();
            return "later";
          }
        }
        // Kalıcı hata veya deneme hakkı bitti: öğe atlanır, sıradakine geçilir.
        entry.failed[item.key] = code;
        save();
      }
    }
    return "done";
  }

  return {
    enqueue(chatId, leadId, at) {
      if (state[chatId]) return;
      state = {
        ...state,
        [chatId]: {
          leadId,
          at: (at && !Number.isNaN(at.getTime()) ? at : new Date(now())).toISOString(),
          done: [],
          failed: {},
          tries: {},
          inflight: null,
          retryAt: 0,
          finished: false,
        },
      };
      save();
    },
    status() {
      const entries = Object.values(state);
      return {
        pending: entries.filter((e) => !e.finished).length,
        failed: entries.reduce((sum, e) => sum + Object.keys(e.failed).length, 0),
      };
    },
    async run() {
      if (running) return;
      running = true;
      try {
        for (const [chatId, entry] of Object.entries(state)) {
          if (entry.finished || entry.retryAt > now()) continue;
          const result = await transfer(chatId, entry);
          if (result === "stop") return;
          if (result === "done") {
            entry.finished = true;
            save();
          }
        }
      } finally {
        running = false;
      }
    },
  };
}
