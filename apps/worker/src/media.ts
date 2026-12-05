import { createHash } from "node:crypto";

import { InvalidPayloadError, parseInboundMessages } from "./meta-payload.js";
import {
  MediaUnavailableError,
  MediaUrlExpiredError,
  type MetaMediaClient,
} from "./meta-media-client.js";
import type { ChannelRef } from "./process-event.js";

/** S3 uyumlu depo (gerçeği: s3-storage.ts; ADR-001 MinIO/S3). */
export interface ObjectStorage {
  /** Kova sunucu tarafı şifreleme istiyorsa true (media_objects.encrypted). */
  readonly encrypted: boolean;
  putObject(input: { key: string; body: Uint8Array; contentType: string }): Promise<void>;
}

export interface StoredMedia {
  kind: "stored";
  storageKey: string;
  mimeType: string | null;
  sizeBytes: number;
  sha256: string;
  encrypted: boolean;
}

/** Meta medyayı kalıcı olarak vermiyor; mesaj medyasız kaydedilir. */
export interface UnavailableMedia {
  kind: "unavailable";
}

export type MediaResult = StoredMedia | UnavailableMedia;

export interface MediaRef {
  phoneNumberId: string;
  mediaId: string;
}

/**
 * Deterministik anahtar: aynı medya yeniden işlenirse aynı nesnenin üzerine
 * yazılır ve media_objects satırı storage_key ile bulunur. media_id anahtara
 * açık yazılmaz.
 */
export function mediaStorageKey(phoneNumberId: string, mediaId: string): string {
  const digest = createHash("sha256").update(`${phoneNumberId}:${mediaId}`).digest("hex");
  return `meta-media/${digest}`;
}

/**
 * Meta'dan taze URL çeker ve hemen indirir (URL 5 dk geçerli, saklanmaz).
 * URL bu arada geçersizleşirse bir kez yeni URL çekilir. Kalıcı hata
 * `unavailable` döner; geçici hatalar yükselir (BullMQ yeniden dener).
 */
/** Meta'dan gelen MIME güvenilmez: yalnızca `tip/alt-tip` (parametresiz, kontrol karakteri yok). */
const MIME_PATTERN = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}$/i;
function safeMimeType(value: string | null): string | null {
  return value !== null && MIME_PATTERN.test(value) ? value : null;
}

export async function transferMedia(
  deps: { meta: MetaMediaClient; storage: ObjectStorage },
  ref: MediaRef,
): Promise<MediaResult> {
  let fetched: { bytes: Uint8Array; mimeType: string | null };
  try {
    fetched = await fetchFresh(deps.meta, ref.mediaId);
  } catch (error) {
    if (error instanceof MediaUnavailableError) return { kind: "unavailable" };
    throw error;
  }

  const mimeType = safeMimeType(fetched.mimeType);
  const storageKey = mediaStorageKey(ref.phoneNumberId, ref.mediaId);
  await deps.storage.putObject({
    key: storageKey,
    body: fetched.bytes,
    contentType: mimeType ?? "application/octet-stream",
  });
  return {
    kind: "stored",
    storageKey,
    mimeType,
    sizeBytes: fetched.bytes.byteLength,
    sha256: createHash("sha256").update(fetched.bytes).digest("hex"),
    encrypted: deps.storage.encrypted,
  };
}

async function fetchFresh(meta: MetaMediaClient, mediaId: string) {
  for (let attempt = 1; ; attempt++) {
    const { url, mimeType } = await meta.getMediaUrl(mediaId);
    try {
      return { bytes: await meta.download(url), mimeType };
    } catch (error) {
      if (!(error instanceof MediaUrlExpiredError) || attempt >= 2) throw error;
    }
  }
}

/** Transaction dışında, kilitsiz okumalar. */
export interface MediaPrepStore {
  readEvent(id: string): Promise<{ status: string; payload: unknown } | null>;
  findCloudChannel(phoneNumberId: string): Promise<ChannelRef | null>;
  findExistingWaMessageIds(waMessageIds: string[]): Promise<Set<string>>;
}

/** waMessageId → aktarım sonucu. */
export type PreparedMedia = ReadonlyMap<string, MediaResult>;

/**
 * Olay transaction'ından ÖNCE medyayı S3'e aktarır: ağ işi kilit altında
 * yapılmaz ve messages append-only olduğundan media_object_id mesaj INSERT
 * anında hazır olmalıdır (ADR-005). Kararı (atla/failed/orphan) işleyici
 * verir; burada yalnızca gereken medya hazırlanır.
 */
export async function prepareEventMedia(
  store: MediaPrepStore,
  transfer: (ref: MediaRef) => Promise<MediaResult>,
  eventId: string,
): Promise<PreparedMedia> {
  const prepared = new Map<string, MediaResult>();
  const event = await store.readEvent(eventId);
  if (!event || event.status !== "received") return prepared;

  let messages;
  try {
    messages = parseInboundMessages(event.payload);
  } catch (error) {
    if (error instanceof InvalidPayloadError) return prepared;
    throw error;
  }

  const candidates = messages.filter((m) => m.mediaId !== null && m.fromWaId !== null);
  if (candidates.length === 0) return prepared;

  const existing = await store.findExistingWaMessageIds(candidates.map((m) => m.waMessageId));
  const channelKnown = new Map<string, boolean>();
  for (const message of candidates) {
    if (existing.has(message.waMessageId) || prepared.has(message.waMessageId)) continue;
    let known = channelKnown.get(message.phoneNumberId);
    if (known === undefined) {
      known = (await store.findCloudChannel(message.phoneNumberId)) !== null;
      channelKnown.set(message.phoneNumberId, known);
    }
    if (!known) continue;
    prepared.set(
      message.waMessageId,
      await transfer({ phoneNumberId: message.phoneNumberId, mediaId: message.mediaId! }),
    );
  }
  return prepared;
}
