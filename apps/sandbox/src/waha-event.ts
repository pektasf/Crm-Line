import type { MediaSource } from "./media.js";

export const SESSION_NAME = "default";

export type Delivery = "failed" | "sent" | "delivered" | "read" | "played";
const ACKS: Record<number, Delivery> = {
  [-1]: "failed",
  1: "sent",
  2: "delivered",
  3: "read",
  4: "played",
};

export interface ChatMessage {
  /** Idempotency anahtarı (messages.wa_message_id). */
  messageId: string;
  chatRef: string;
  /** Aynı kişinin diğer kimlik biçimi (@lid ↔ @c.us), olayda geldiyse. */
  altRef: string | null;
  name: string | null;
  direction: "in" | "out";
  type: "text" | "media";
  text: string | null;
  sentAt: Date;
  media: MediaSource | null;
}

export type ParsedEvent =
  | { kind: "message"; message: ChatMessage }
  | { kind: "ack"; messageId: string; status: Delivery }
  | { kind: "ignored"; reason: "event" | "session" | "chat_kind" | "empty" };

export class InvalidEventError extends Error {
  override name = "InvalidEventError";
}

type Obj = Record<string, unknown>;
const asObj = (v: unknown): Obj => (typeof v === "object" && v !== null ? (v as Obj) : {});
const asText = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/** WAHA `message.any` olayı. Yalnızca birebir sohbet; grup, Status, kanal alınmaz. */
export function parseWahaEvent(body: unknown, session = SESSION_NAME): ParsedEvent {
  const envelope = asObj(body);
  const isAck = envelope.event === "message.ack";
  if (!isAck && envelope.event !== "message.any") return { kind: "ignored", reason: "event" };
  if (envelope.session !== session) return { kind: "ignored", reason: "session" };

  const payload = asObj(envelope.payload);
  if (isAck) {
    const ackId = asText(payload.id);
    const status = typeof payload.ack === "number" ? ACKS[payload.ack] : undefined;
    // Yalnızca bizim gönderdiklerimizin durumu izlenir.
    return ackId && status && payload.fromMe === true
      ? { kind: "ack", messageId: `waha:${ackId}`, status }
      : { kind: "ignored", reason: "event" };
  }
  const id = asText(payload.id);
  const { fromMe, timestamp } = payload;
  if (!id || typeof fromMe !== "boolean") throw new InvalidEventError("id/fromMe");
  if (typeof timestamp !== "number" || !(timestamp > 0 && timestamp < 1e11)) {
    throw new InvalidEventError("timestamp");
  }

  // Kimlik biçimi "<fromMe>_<sohbet>_<mesaj>": sohbet iki yönde de buradan okunur.
  const rawChat =
    /^(?:true|false)_([^_]+@[^_]+)_/.exec(id)?.[1] ?? asText(fromMe ? payload.to : payload.from);
  if (!rawChat) throw new InvalidEventError("chat");
  const normalize = (jid: string) => jid.replace(/@s\.whatsapp\.net$/, "@c.us");
  const chatRef = normalize(rawChat);
  // [DOĞRULANACAK] _data.key.remoteJidAlt WAHA belgesinde yok; canlıda bazı olaylarda geliyor.
  const alt = asText(asObj(asObj(payload._data).key).remoteJidAlt);
  const altRef = alt && /^[0-9]+@(c\.us|s\.whatsapp\.net|lid)$/.test(alt) ? normalize(alt) : null;
  if (!/^[0-9]+@(c\.us|lid)$/.test(chatRef)) return { kind: "ignored", reason: "chat_kind" };

  const text = asText(payload.body);
  const hasMedia = payload.hasMedia === true;
  if (!text && !hasMedia) return { kind: "ignored", reason: "empty" };

  return {
    kind: "message",
    message: {
      messageId: `waha:${id}`,
      chatRef,
      altRef,
      // Giden mesajda pushName bizim adımızdır; karşı tarafın adı olarak yazılmaz.
      name: fromMe ? null : asText(asObj(payload._data).pushName),
      direction: fromMe ? "out" : "in",
      type: hasMedia ? "media" : "text",
      text,
      sentAt: new Date(timestamp * 1000),
      media: hasMedia
        ? {
            url: asText(asObj(payload.media).url),
            mimetype: asText(asObj(payload.media).mimetype),
            filename: asText(asObj(payload.media).filename),
          }
        : null,
    },
  };
}
