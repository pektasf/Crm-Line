import type { PreparedMedia, StoredMedia } from "./media.js";
import { InvalidPayloadError, parseInboundMessages } from "./meta-payload.js";

/**
 * Yeni bir medya mesajının medyası transaction'dan önce hazırlanmamış
 * (yarış: hazırlık sırasında mesaj vardı, şimdi yok). Geçicidir; yeniden
 * denemede hazırlık adımı medyayı aktarır.
 */
export class MediaNotPreparedError extends Error {
  override name = "MediaNotPreparedError";
}

export type WebhookEventStatus = "received" | "processed" | "failed" | "orphan";
export type FinalStatus = Exclude<WebhookEventStatus, "received">;

export interface LockedEvent {
  id: string;
  status: WebhookEventStatus;
  payload: unknown;
}

export interface ChannelRef {
  id: string;
  organizationId: string;
}

export interface InboundMessageRow {
  organizationId: string;
  chatId: string;
  waMessageId: string;
  messageType: string;
  sentAt: Date;
  webhookEventId: string;
  /** Meta media_id (source_ref'e yazılır; kişisel veri değildir). */
  mediaId: string | null;
  mediaObjectId: string | null;
  /** Medya kalıcı olarak alınamadı; mesaj medyasız kaydedildi. */
  mediaUnavailable: boolean;
}

export type MediaObjectRow = Omit<StoredMedia, "kind"> & { organizationId: string };

/** Tek transaction içindeki işlemler (gerçeği: store.ts). */
export interface ProcessingTx {
  /** Satırı FOR UPDATE kilitler; eşzamanlı iki işleyici aynı olayı işleyemez. */
  lockEvent(id: string): Promise<LockedEvent | null>;
  /** Tek eşleşme yoksa (yok veya belirsiz) null. */
  findCloudChannel(phoneNumberId: string): Promise<ChannelRef | null>;
  upsertContact(input: {
    organizationId: string;
    waId: string;
    waName: string | null;
  }): Promise<string>;
  upsertChat(input: {
    organizationId: string;
    channelId: string;
    contactId: string;
  }): Promise<string>;
  /** wa_message_id zaten varsa eklemez ve false döner. */
  insertInboundMessage(input: InboundMessageRow): Promise<boolean>;
  messageExists(waMessageId: string): Promise<boolean>;
  /** (organization_id, storage_key) ile bulur, yoksa ekler; kimliği döner. */
  findOrInsertMediaObject(input: MediaObjectRow): Promise<string>;
  /**
   * Sohbette bekleyen write_fields işi yoksa açar (K5 revizyonu). Yeni iş
   * açıldıysa true.
   */
  ensureFieldSyncJob(input: { organizationId: string; chatId: string }): Promise<boolean>;
  touchChatInbound(chatId: string, sentAt: Date): Promise<void>;
  finishEvent(input: {
    id: string;
    status: FinalStatus;
    organizationId: string | null;
    channelId: string | null;
  }): Promise<void>;
}

export interface ProcessingStore {
  transaction<T>(fn: (tx: ProcessingTx) => Promise<T>): Promise<T>;
  /** Son deneme de başarısız olduğunda (transaction dışında) çağrılır. */
  markFailed(id: string): Promise<void>;
}

export type ProcessOutcome =
  | { kind: "missing" }
  | { kind: "skipped"; status: FinalStatus }
  | {
      kind: "done";
      status: FinalStatus;
      inserted: number;
      duplicates: number;
      /** Kanalı veya göndericisi (wa_id) çözülemeyen mesaj sayısı. */
      unresolved: number;
    };

/**
 * Bir webhook_events satırını işler (rapor 8.2). Tümü tek transaction'dır:
 * hata olursa hiçbir kayıt kalmaz, olay 'received' kalır ve yeniden denenir.
 *
 * - Kanal yalnızca çözülür, oluşturulmaz (organizasyon webhook'tan bilinemez).
 * - contact (organization_id, wa_id), chat (channel_id, contact_id) ve
 *   message (wa_message_id) tekillikleriyle idempotenttir.
 * - Çözülemeyen mesaj varsa olay 'orphan' olur; kanal tanımlanınca yeniden
 *   işlenebilir (zaten kaydedilenler çoğalmaz).
 * - Biçimsiz yük 'failed' olur ve hata atılmaz (yeniden deneme anlamsız).
 * - Medya `media` ile önceden S3'e aktarılmış gelir; media_objects satırı
 *   açılır ve mesaja INSERT anında bağlanır (append-only, ADR-005).
 * - Yeni mesaj alan her sohbet için 30 dk özet not işi istenir (K5).
 */
export async function processWebhookEvent(
  store: ProcessingStore,
  eventId: string,
  media: PreparedMedia = new Map(),
): Promise<ProcessOutcome> {
  return store.transaction(async (tx) => {
    const event = await tx.lockEvent(eventId);
    if (!event) return { kind: "missing" } as const;
    if (event.status !== "received") return { kind: "skipped", status: event.status } as const;

    let messages;
    try {
      messages = parseInboundMessages(event.payload);
    } catch (error) {
      if (!(error instanceof InvalidPayloadError)) throw error;
      await tx.finishEvent({
        id: eventId,
        status: "failed",
        organizationId: null,
        channelId: null,
      });
      return { kind: "done", status: "failed", inserted: 0, duplicates: 0, unresolved: 0 } as const;
    }

    const channelCache = new Map<string, ChannelRef | null>();
    const usedChannels = new Map<string, ChannelRef>();
    const chatsWithNew = new Map<string, string>();
    let inserted = 0;
    let duplicates = 0;
    let unresolved = 0;

    for (const message of messages) {
      let channel = channelCache.get(message.phoneNumberId);
      if (channel === undefined) {
        channel = await tx.findCloudChannel(message.phoneNumberId);
        channelCache.set(message.phoneNumberId, channel);
      }
      if (!channel) {
        unresolved++;
        continue;
      }
      usedChannels.set(channel.id, channel);

      // [AÇIK] Telefonsuz (yalnızca BSUID) kişi için şemada kimlik kolonu yok.
      if (message.fromWaId === null) {
        unresolved++;
        continue;
      }

      const contactId = await tx.upsertContact({
        organizationId: channel.organizationId,
        waId: message.fromWaId,
        waName: message.profileName,
      });
      const chatId = await tx.upsertChat({
        organizationId: channel.organizationId,
        channelId: channel.id,
        contactId,
      });

      // messages append-only: medya ilişkisi yalnızca INSERT anında kurulabilir.
      let mediaObjectId: string | null = null;
      let mediaUnavailable = false;
      if (message.mediaId !== null) {
        const prepared = media.get(message.waMessageId);
        if (prepared === undefined) {
          if (!(await tx.messageExists(message.waMessageId))) {
            throw new MediaNotPreparedError("Medya hazırlanmadan mesaj kaydedilemez.");
          }
        } else if (prepared.kind === "stored") {
          mediaObjectId = await tx.findOrInsertMediaObject({
            organizationId: channel.organizationId,
            storageKey: prepared.storageKey,
            mimeType: prepared.mimeType,
            sizeBytes: prepared.sizeBytes,
            sha256: prepared.sha256,
            encrypted: prepared.encrypted,
          });
        } else {
          mediaUnavailable = true;
        }
      }

      const isNew = await tx.insertInboundMessage({
        organizationId: channel.organizationId,
        chatId,
        waMessageId: message.waMessageId,
        messageType: message.messageType,
        sentAt: message.sentAt,
        webhookEventId: eventId,
        mediaId: message.mediaId,
        mediaObjectId,
        mediaUnavailable,
      });
      if (isNew) {
        inserted++;
        await tx.touchChatInbound(chatId, message.sentAt);
        chatsWithNew.set(chatId, channel.organizationId);
      } else {
        duplicates++;
      }
    }

    for (const [chatId, organizationId] of chatsWithNew) {
      await tx.ensureFieldSyncJob({ organizationId, chatId });
    }

    // webhook_events tek kanal taşır; olay birden çok kanala dokunduysa boş kalır.
    const only = usedChannels.size === 1 ? [...usedChannels.values()][0]! : null;
    const status: FinalStatus = unresolved > 0 ? "orphan" : "processed";
    await tx.finishEvent({
      id: eventId,
      status,
      organizationId: only?.organizationId ?? null,
      channelId: only?.id ?? null,
    });
    return { kind: "done", status, inserted, duplicates, unresolved } as const;
  });
}
