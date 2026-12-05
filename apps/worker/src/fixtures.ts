/**
 * Test için SAHTE Meta webhook yükleri. Gerçek numara, isim veya mesaj yok
 * (AGENTS.md kural 1). Biçim: docs/dogrulama/faz0-teknik-dogrulamalar.md §6.
 */

export const FAKE_PHONE_NUMBER_ID = "000000000000001";
export const FAKE_UNKNOWN_PHONE_NUMBER_ID = "000000000000999";
export const FAKE_WA_ID = "900000000001";
export const FAKE_WA_ID_2 = "900000000002";
export const FAKE_TEXT = "sahte-mesaj-govdesi";
export const FAKE_MEDIA_ID = "000000000000777";
export const FAKE_MEDIA_CAPTION = "sahte-medya-aciklamasi";

export interface FakeMessage {
  id: string;
  from?: string;
  timestamp?: string;
  type?: string;
  /** Medya türlerinde (image/audio/video/document/sticker) messages[][type].id */
  mediaId?: string;
}

export function fakeMessage(overrides: Partial<FakeMessage> & { id: string }): FakeMessage {
  return { from: FAKE_WA_ID, timestamp: "1700000000", type: "text", ...overrides };
}

export function fakeInboundPayload(
  messages: FakeMessage[],
  options: { phoneNumberId?: string; statuses?: unknown[] } = {},
): unknown {
  const senders = [...new Set(messages.map((m) => m.from).filter(Boolean))];
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "000000000000000",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: {
                display_phone_number: "10000000000",
                phone_number_id: options.phoneNumberId ?? FAKE_PHONE_NUMBER_ID,
              },
              contacts: senders.map((waId) => ({
                profile: { name: `Sahte Kisi ${waId}` },
                wa_id: waId,
                user_id: `XX.${waId}`,
              })),
              messages: messages.map(({ mediaId, ...m }) => ({
                ...m,
                from_user_id: m.from ? `XX.${m.from}` : "XX.0",
                ...(m.type === "text" ? { text: { body: FAKE_TEXT } } : {}),
                ...(mediaId !== undefined && m.type
                  ? {
                      [m.type]: {
                        id: mediaId,
                        mime_type: "image/jpeg",
                        sha256: "sahte-sha256",
                        caption: FAKE_MEDIA_CAPTION,
                      },
                    }
                  : {}),
              })),
              ...(options.statuses ? { statuses: options.statuses } : {}),
            },
          },
        ],
      },
    ],
  };
}
