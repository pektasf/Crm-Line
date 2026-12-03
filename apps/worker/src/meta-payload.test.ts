import { describe, expect, it } from "vitest";

import {
  FAKE_MEDIA_CAPTION,
  FAKE_MEDIA_ID,
  FAKE_PHONE_NUMBER_ID,
  FAKE_TEXT,
  FAKE_WA_ID,
  FAKE_WA_ID_2,
  fakeInboundPayload,
  fakeMessage,
} from "./fixtures.js";
import { InvalidPayloadError, parseInboundMessages } from "./meta-payload.js";

describe("parseInboundMessages", () => {
  it("gelen metin mesajını ayrıştırır", () => {
    const payload = fakeInboundPayload([fakeMessage({ id: "wamid.fake-1" })]);

    expect(parseInboundMessages(payload)).toEqual([
      {
        phoneNumberId: FAKE_PHONE_NUMBER_ID,
        waMessageId: "wamid.fake-1",
        fromWaId: FAKE_WA_ID,
        profileName: `Sahte Kisi ${FAKE_WA_ID}`,
        messageType: "text",
        sentAt: new Date(1700000000 * 1000),
        mediaId: null,
      },
    ]);
  });

  it.each(["image", "audio", "video", "document", "sticker"])(
    "%s mesajında medya kimliğini (media_id) çıkarır, açıklamayı taşımaz",
    (type) => {
      const payload = fakeInboundPayload([
        fakeMessage({ id: "wamid.m1", type, mediaId: FAKE_MEDIA_ID }),
      ]);

      const [parsed] = parseInboundMessages(payload);

      expect(parsed).toMatchObject({ messageType: type, mediaId: FAKE_MEDIA_ID });
      expect(JSON.stringify(parsed)).not.toContain(FAKE_MEDIA_CAPTION);
    },
  );

  it("medya türünde medya nesnesi yoksa mediaId null döner", () => {
    const payload = fakeInboundPayload([fakeMessage({ id: "wamid.m1", type: "image" })]);
    expect(parseInboundMessages(payload)[0]?.mediaId).toBeNull();
  });

  it("medya kimliği metin değilse InvalidPayloadError atar", () => {
    const payload = fakeInboundPayload([fakeMessage({ id: "wamid.m1", type: "image" })]) as {
      entry: { changes: { value: { messages: Record<string, unknown>[] } }[] }[];
    };
    payload.entry[0]!.changes[0]!.value.messages[0]!.image = { id: 123 };
    expect(() => parseInboundMessages(payload)).toThrow(InvalidPayloadError);
  });

  it("mesaj gövdesini (içerik) sonuca taşımaz", () => {
    const payload = fakeInboundPayload([fakeMessage({ id: "wamid.fake-1" })]);
    expect(JSON.stringify(parseInboundMessages(payload))).not.toContain(FAKE_TEXT);
  });

  it("profil adını göndericinin wa_id'sine göre eşler", () => {
    const payload = fakeInboundPayload([
      fakeMessage({ id: "wamid.a", from: FAKE_WA_ID }),
      fakeMessage({ id: "wamid.b", from: FAKE_WA_ID_2 }),
    ]);
    const parsed = parseInboundMessages(payload);
    expect(parsed.map((m) => [m.fromWaId, m.profileName])).toEqual([
      [FAKE_WA_ID, `Sahte Kisi ${FAKE_WA_ID}`],
      [FAKE_WA_ID_2, `Sahte Kisi ${FAKE_WA_ID_2}`],
    ]);
  });

  it("from yoksa (kullanıcı adı/BSUID) fromWaId null döner", () => {
    const payload = fakeInboundPayload([
      { id: "wamid.nofrom", timestamp: "1700000000", type: "text" },
    ]);
    const [message] = parseInboundMessages(payload);
    expect(message?.fromWaId).toBeNull();
    expect(message?.profileName).toBeNull();
  });

  it("yalnızca durum (statuses) içeren yükte boş liste döner", () => {
    const payload = fakeInboundPayload([], { statuses: [{ id: "wamid.x", status: "delivered" }] });
    expect(parseInboundMessages(payload)).toEqual([]);
  });

  it("messages dışı field'ları yok sayar", () => {
    const payload = {
      object: "whatsapp_business_account",
      entry: [{ id: "0", changes: [{ field: "account_update", value: { anything: true } }] }],
    };
    expect(parseInboundMessages(payload)).toEqual([]);
  });

  it.each([
    ["nesne değil", "x"],
    ["null", null],
    ["yanlış object", { object: "page", entry: [] }],
    ["entry dizi değil", { object: "whatsapp_business_account", entry: {} }],
    [
      "changes dizi değil",
      { object: "whatsapp_business_account", entry: [{ id: "0", changes: null }] },
    ],
  ])("biçimsiz yükte (%s) InvalidPayloadError atar", (_name, payload) => {
    expect(() => parseInboundMessages(payload)).toThrow(InvalidPayloadError);
  });

  it.each([
    ["id yok", { id: "" }],
    ["timestamp sayısal değil", { id: "wamid.t", timestamp: "abc" }],
    ["type yok", { id: "wamid.t", type: "" }],
    ["from boş metin", { id: "wamid.t", from: "" }],
  ])("mesaj alanı geçersizse (%s) InvalidPayloadError atar", (_name, overrides) => {
    const payload = fakeInboundPayload([fakeMessage(overrides)]);
    expect(() => parseInboundMessages(payload)).toThrow(InvalidPayloadError);
  });

  it("mesaj varken phone_number_id yoksa InvalidPayloadError atar", () => {
    const payload = fakeInboundPayload([fakeMessage({ id: "wamid.p" })], { phoneNumberId: "" });
    expect(() => parseInboundMessages(payload)).toThrow(InvalidPayloadError);
  });

  it("hata mesajına yük içeriği yazmaz", () => {
    const payload = fakeInboundPayload([fakeMessage({ id: "wamid.t", timestamp: FAKE_TEXT })]);
    expect(() => parseInboundMessages(payload)).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(FAKE_TEXT) }),
    );
  });
});
