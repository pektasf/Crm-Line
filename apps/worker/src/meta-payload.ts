/**
 * Meta WhatsApp Cloud API "messages" webhook yükünden gelen mesajların
 * kayıt için gereken alanlarını çıkarır (docs/dogrulama/faz0-teknik-dogrulamalar.md §6).
 *
 * Mesaj gövdesi (text.body vb.) bilerek alınmaz: messages.content alan düzeyinde
 * şifreli olmalıdır (rapor 13.2) ve şifreleme kararı henüz yoktur. Kaynak ham
 * yük webhook_events'te kalır.
 */

export interface InboundMessage {
  /** value.metadata.phone_number_id → channels.meta_phone_number_id */
  phoneNumberId: string;
  waMessageId: string;
  /** messages[].from; kullanıcı adı benimseyen kişide gelmeyebilir (BSUID). */
  fromWaId: string | null;
  profileName: string | null;
  messageType: string;
  sentAt: Date;
  /**
   * Medya mesajında messages[][type].id (Meta media_id; 7 gün geçerli).
   * İndirme URL'si saklanmaz, işlenirken taze çekilir (docs/dogrulama §1).
   */
  mediaId: string | null;
}

/**
 * media_id taşıyan mesaj türleri. [DOĞRULANACAK] Tür listesi ve
 * `messages[][type].id` yolu docs/dogrulama'da henüz resmî kaynakla
 * işaretlenmedi (ADR-005).
 */
export const MEDIA_MESSAGE_TYPES: ReadonlySet<string> = new Set([
  "image",
  "audio",
  "video",
  "document",
  "sticker",
]);

/** Yük beklenen yapıda değil; yeniden denemek sonucu değiştirmez. */
export class InvalidPayloadError extends Error {
  override name = "InvalidPayloadError";
}

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

// Hata mesajları yalnızca yol/alan adı taşır, yükten değer taşımaz.
function fail(path: string): never {
  throw new InvalidPayloadError(`Geçersiz Meta yükü: ${path}`);
}

function profileNameFor(contacts: unknown, waId: string | null): string | null {
  if (waId === null || !Array.isArray(contacts)) return null;
  for (const contact of contacts) {
    if (isObj(contact) && contact.wa_id === waId && isObj(contact.profile)) {
      const name = contact.profile.name;
      return nonEmptyString(name) ? name : null;
    }
  }
  return null;
}

function parseMessage(raw: unknown, path: string, phoneNumberId: string, contacts: unknown) {
  if (!isObj(raw)) fail(path);
  if (!nonEmptyString(raw.id)) fail(`${path}.id`);
  if (typeof raw.timestamp !== "string" || !/^\d{1,12}$/.test(raw.timestamp)) {
    fail(`${path}.timestamp`);
  }
  if (!nonEmptyString(raw.type)) fail(`${path}.type`);
  if (raw.from !== undefined && !nonEmptyString(raw.from)) fail(`${path}.from`);

  let mediaId: string | null = null;
  if (MEDIA_MESSAGE_TYPES.has(raw.type)) {
    const media = raw[raw.type];
    if (isObj(media) && media.id !== undefined) {
      if (!nonEmptyString(media.id)) fail(`${path}.${raw.type}.id`);
      mediaId = media.id;
    }
  }

  const fromWaId = raw.from ?? null;
  return {
    phoneNumberId,
    waMessageId: raw.id,
    fromWaId,
    profileName: profileNameFor(contacts, fromWaId),
    messageType: raw.type,
    sentAt: new Date(Number(raw.timestamp) * 1000),
    mediaId,
  } satisfies InboundMessage;
}

export function parseInboundMessages(payload: unknown): InboundMessage[] {
  if (!isObj(payload) || payload.object !== "whatsapp_business_account") fail("object");
  if (!Array.isArray(payload.entry)) fail("entry");

  const result: InboundMessage[] = [];
  payload.entry.forEach((entry: unknown, i) => {
    if (!isObj(entry) || !Array.isArray(entry.changes)) fail(`entry[${i}].changes`);

    entry.changes.forEach((change: unknown, j) => {
      const path = `entry[${i}].changes[${j}]`;
      if (!isObj(change)) fail(path);
      // Durum, şablon ve hesap olayları bu işleyicinin kapsamı dışında.
      if (change.field !== "messages") return;
      const value = change.value;
      if (!isObj(value)) fail(`${path}.value`);
      if (value.messages === undefined) return;
      if (!Array.isArray(value.messages)) fail(`${path}.value.messages`);
      if (value.messages.length === 0) return;

      const phoneNumberId = isObj(value.metadata) ? value.metadata.phone_number_id : undefined;
      if (!nonEmptyString(phoneNumberId)) fail(`${path}.value.metadata.phone_number_id`);

      value.messages.forEach((message: unknown, k) => {
        result.push(
          parseMessage(message, `${path}.value.messages[${k}]`, phoneNumberId, value.contacts),
        );
      });
    });
  });
  return result;
}
