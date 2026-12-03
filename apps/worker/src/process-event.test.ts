import { beforeEach, describe, expect, it } from "vitest";

import {
  FAKE_MEDIA_ID,
  FAKE_PHONE_NUMBER_ID,
  FAKE_TEXT,
  FAKE_UNKNOWN_PHONE_NUMBER_ID,
  FAKE_WA_ID,
  FAKE_WA_ID_2,
  fakeInboundPayload,
  fakeMessage,
} from "./fixtures.js";
import type { MediaResult, StoredMedia } from "./media.js";
import {
  MediaNotPreparedError,
  processWebhookEvent,
  type ChannelRef,
  type ProcessingStore,
  type ProcessingTx,
  type WebhookEventStatus,
} from "./process-event.js";

const ORG_ID = "00000000-0000-4000-8000-000000000001";
const CHANNEL_ID = "00000000-0000-4000-8000-0000000000c1";
const EVENT_1 = "00000000-0000-4000-8000-0000000000e1";
const EVENT_2 = "00000000-0000-4000-8000-0000000000e2";

interface EventRow {
  status: WebhookEventStatus;
  payload: unknown;
  organizationId: string | null;
  channelId: string | null;
  processed: boolean;
}

/**
 * Şemadaki tekillik kısıtlarını taklit eden bellek içi depo:
 * contacts (organization_id, wa_id), chats (channel_id, contact_id),
 * messages (wa_message_id). Transaction hata verirse değişiklikler atılır.
 */
class FakeDb implements ProcessingStore {
  events = new Map<string, EventRow>();
  channels: (ChannelRef & { phoneNumberId: string })[] = [
    { id: CHANNEL_ID, organizationId: ORG_ID, phoneNumberId: FAKE_PHONE_NUMBER_ID },
  ];
  contacts = new Map<string, { id: string; waName: string | null }>();
  chats = new Map<string, { id: string; unread: number; lastInboundAt: Date | null }>();
  messages = new Map<string, Record<string, unknown>>();
  mediaObjects = new Map<string, Record<string, unknown> & { id: string }>();
  /** chat_id → oluşturulan write_fields iş sayısı (chat başına bir bekleyen iş taklidi). */
  fieldSyncJobs = new Map<string, number>();
  calls: unknown[][] = [];
  failOn: string | null = null;
  markedFailed: string[] = [];
  private seq = 0;

  addEvent(id: string, payload: unknown, status: WebhookEventStatus = "received") {
    this.events.set(id, {
      status,
      payload,
      organizationId: null,
      channelId: null,
      processed: false,
    });
  }

  chatList() {
    return [...this.chats.values()];
  }

  async transaction<T>(fn: (tx: ProcessingTx) => Promise<T>): Promise<T> {
    const snapshot = structuredClone({
      events: this.events,
      contacts: this.contacts,
      chats: this.chats,
      messages: this.messages,
      mediaObjects: this.mediaObjects,
      fieldSyncJobs: this.fieldSyncJobs,
    });
    try {
      return await fn(this.tx());
    } catch (error) {
      Object.assign(this, snapshot);
      throw error;
    }
  }

  async markFailed(id: string) {
    this.markedFailed.push(id);
  }

  private guard(name: string, args: unknown[]) {
    this.calls.push([name, ...args]);
    if (this.failOn === name) throw new Error(`fake ${name} failure`);
  }

  private tx(): ProcessingTx {
    return {
      lockEvent: async (id) => {
        this.guard("lockEvent", [id]);
        const row = this.events.get(id);
        return row ? { id, status: row.status, payload: row.payload } : null;
      },
      findCloudChannel: async (phoneNumberId) => {
        this.guard("findCloudChannel", [phoneNumberId]);
        const found = this.channels.filter((c) => c.phoneNumberId === phoneNumberId);
        return found.length === 1
          ? { id: found[0]!.id, organizationId: found[0]!.organizationId }
          : null;
      },
      upsertContact: async (input) => {
        this.guard("upsertContact", [input]);
        const key = `${input.organizationId}|${input.waId}`;
        const existing = this.contacts.get(key);
        if (existing) {
          existing.waName = input.waName ?? existing.waName;
          return existing.id;
        }
        const id = `contact-${++this.seq}`;
        this.contacts.set(key, { id, waName: input.waName });
        return id;
      },
      upsertChat: async (input) => {
        this.guard("upsertChat", [input]);
        const key = `${input.channelId}|${input.contactId}`;
        const existing = this.chats.get(key);
        if (existing) return existing.id;
        const id = `chat-${++this.seq}`;
        this.chats.set(key, { id, unread: 0, lastInboundAt: null });
        return id;
      },
      insertInboundMessage: async (input) => {
        this.guard("insertInboundMessage", [input]);
        if (this.messages.has(input.waMessageId)) return false;
        this.messages.set(input.waMessageId, { ...input });
        return true;
      },
      messageExists: async (waMessageId) => {
        this.guard("messageExists", [waMessageId]);
        return this.messages.has(waMessageId);
      },
      findOrInsertMediaObject: async (input) => {
        this.guard("findOrInsertMediaObject", [input]);
        const key = `${input.organizationId}|${input.storageKey}`;
        const existing = this.mediaObjects.get(key);
        if (existing) return existing.id;
        const id = `media-${++this.seq}`;
        this.mediaObjects.set(key, { id, ...input });
        return id;
      },
      ensureFieldSyncJob: async (input) => {
        this.guard("ensureFieldSyncJob", [input]);
        if (this.fieldSyncJobs.has(input.chatId)) return false;
        this.fieldSyncJobs.set(input.chatId, 1);
        return true;
      },
      touchChatInbound: async (chatId, sentAt) => {
        this.guard("touchChatInbound", [chatId, sentAt]);
        const chat = this.chatList().find((c) => c.id === chatId);
        if (!chat) throw new Error("chat yok");
        chat.unread += 1;
        if (!chat.lastInboundAt || sentAt > chat.lastInboundAt) chat.lastInboundAt = sentAt;
      },
      finishEvent: async (input) => {
        this.guard("finishEvent", [input]);
        const row = this.events.get(input.id)!;
        row.status = input.status;
        row.organizationId = input.organizationId ?? row.organizationId;
        row.channelId = input.channelId ?? row.channelId;
        row.processed = true;
      },
    };
  }
}

let db: FakeDb;

beforeEach(() => {
  db = new FakeDb();
});

describe("processWebhookEvent", () => {
  it("gelen mesaj için contact, chat ve message oluşturur; olayı processed yapar", async () => {
    db.addEvent(EVENT_1, fakeInboundPayload([fakeMessage({ id: "wamid.1" })]));

    const outcome = await processWebhookEvent(db, EVENT_1);

    expect(outcome).toEqual({
      kind: "done",
      status: "processed",
      inserted: 1,
      duplicates: 0,
      unresolved: 0,
    });
    expect(db.contacts.get(`${ORG_ID}|${FAKE_WA_ID}`)).toMatchObject({
      waName: `Sahte Kisi ${FAKE_WA_ID}`,
    });
    expect(db.chatList()).toEqual([
      { id: expect.any(String), unread: 1, lastInboundAt: new Date(1700000000 * 1000) },
    ]);
    expect(db.messages.get("wamid.1")).toEqual({
      organizationId: ORG_ID,
      chatId: db.chatList()[0]!.id,
      waMessageId: "wamid.1",
      messageType: "text",
      sentAt: new Date(1700000000 * 1000),
      webhookEventId: EVENT_1,
      mediaId: null,
      mediaObjectId: null,
      mediaUnavailable: false,
    });
    expect(db.events.get(EVENT_1)).toMatchObject({
      status: "processed",
      organizationId: ORG_ID,
      channelId: CHANNEL_ID,
      processed: true,
    });
  });

  it("mesaj içeriğini (gövde) hiçbir depo çağrısına geçirmez", async () => {
    db.addEvent(EVENT_1, fakeInboundPayload([fakeMessage({ id: "wamid.1" })]));
    await processWebhookEvent(db, EVENT_1);
    expect(JSON.stringify(db.calls)).not.toContain(FAKE_TEXT);
  });

  it("aynı olay ikinci kez işlenirse atlanır, kayıt çoğalmaz", async () => {
    db.addEvent(EVENT_1, fakeInboundPayload([fakeMessage({ id: "wamid.1" })]));
    await processWebhookEvent(db, EVENT_1);

    const second = await processWebhookEvent(db, EVENT_1);

    expect(second).toEqual({ kind: "skipped", status: "processed" });
    expect(db.messages.size).toBe(1);
    expect(db.chatList()[0]!.unread).toBe(1);
  });

  it("aynı wa_message_id farklı olayla tekrar gelirse mesaj ve okunmamış sayısı çoğalmaz", async () => {
    const payload = fakeInboundPayload([fakeMessage({ id: "wamid.1" })]);
    db.addEvent(EVENT_1, payload);
    db.addEvent(EVENT_2, payload);
    await processWebhookEvent(db, EVENT_1);

    const second = await processWebhookEvent(db, EVENT_2);

    expect(second).toEqual({
      kind: "done",
      status: "processed",
      inserted: 0,
      duplicates: 1,
      unresolved: 0,
    });
    expect(db.messages.size).toBe(1);
    expect(db.contacts.size).toBe(1);
    expect(db.chats.size).toBe(1);
    expect(db.chatList()[0]!.unread).toBe(1);
    expect(db.events.get(EVENT_2)?.status).toBe("processed");
  });

  it("aynı göndericiden gelen mesajlar tek contact/chat altında toplanır", async () => {
    db.addEvent(
      EVENT_1,
      fakeInboundPayload([
        fakeMessage({ id: "wamid.1", timestamp: "1700000100" }),
        fakeMessage({ id: "wamid.2", timestamp: "1700000050" }),
        fakeMessage({ id: "wamid.3", from: FAKE_WA_ID_2 }),
      ]),
    );

    const outcome = await processWebhookEvent(db, EVENT_1);

    expect(outcome).toMatchObject({ status: "processed", inserted: 3 });
    expect(db.contacts.size).toBe(2);
    expect(db.chats.size).toBe(2);
    const first = db.chats.get(`${CHANNEL_ID}|${db.contacts.get(`${ORG_ID}|${FAKE_WA_ID}`)!.id}`)!;
    expect(first.unread).toBe(2);
    // Sıra dışı gelen eski mesaj last_inbound_at'i geri almaz.
    expect(first.lastInboundAt).toEqual(new Date(1700000100 * 1000));
  });

  it("kanal çözülemezse olayı orphan yapar ve kayıt oluşturmaz", async () => {
    db.addEvent(
      EVENT_1,
      fakeInboundPayload([fakeMessage({ id: "wamid.1" })], {
        phoneNumberId: FAKE_UNKNOWN_PHONE_NUMBER_ID,
      }),
    );

    const outcome = await processWebhookEvent(db, EVENT_1);

    expect(outcome).toEqual({
      kind: "done",
      status: "orphan",
      inserted: 0,
      duplicates: 0,
      unresolved: 1,
    });
    expect(db.contacts.size + db.chats.size + db.messages.size).toBe(0);
    expect(db.events.get(EVENT_1)).toMatchObject({
      status: "orphan",
      organizationId: null,
      channelId: null,
    });
  });

  it("aynı phone_number_id iki kanalda varsa (belirsiz) orphan yapar", async () => {
    db.channels.push({
      id: "00000000-0000-4000-8000-0000000000c2",
      organizationId: ORG_ID,
      phoneNumberId: FAKE_PHONE_NUMBER_ID,
    });
    db.addEvent(EVENT_1, fakeInboundPayload([fakeMessage({ id: "wamid.1" })]));

    expect(await processWebhookEvent(db, EVENT_1)).toMatchObject({ status: "orphan" });
    expect(db.messages.size).toBe(0);
  });

  it("from (wa_id) yoksa mesajı kaydetmez ve olayı orphan yapar", async () => {
    db.addEvent(
      EVENT_1,
      fakeInboundPayload([{ id: "wamid.nofrom", timestamp: "1700000000", type: "text" }]),
    );

    const outcome = await processWebhookEvent(db, EVENT_1);

    expect(outcome).toMatchObject({ status: "orphan", unresolved: 1, inserted: 0 });
    expect(db.contacts.size).toBe(0);
    // Kanal çözüldüğü için olay kanala bağlanır.
    expect(db.events.get(EVENT_1)).toMatchObject({ channelId: CHANNEL_ID, organizationId: ORG_ID });
  });

  it("çözülen mesajları kaydeder, çözülemeyen varsa olayı orphan bırakır", async () => {
    db.addEvent(
      EVENT_1,
      fakeInboundPayload([
        fakeMessage({ id: "wamid.ok" }),
        { id: "wamid.nofrom", timestamp: "1700000000", type: "text" },
      ]),
    );

    const outcome = await processWebhookEvent(db, EVENT_1);

    expect(outcome).toEqual({
      kind: "done",
      status: "orphan",
      inserted: 1,
      duplicates: 0,
      unresolved: 1,
    });
    expect([...db.messages.keys()]).toEqual(["wamid.ok"]);
  });

  it("biçimsiz yükte olayı failed yapar ve hata atmaz (yeniden denenmez)", async () => {
    db.addEvent(EVENT_1, { object: "page", entry: [] });

    const outcome = await processWebhookEvent(db, EVENT_1);

    expect(outcome).toEqual({
      kind: "done",
      status: "failed",
      inserted: 0,
      duplicates: 0,
      unresolved: 0,
    });
    expect(db.events.get(EVENT_1)?.status).toBe("failed");
  });

  it("yalnızca durum içeren yükü processed yapar, mesaj oluşturmaz", async () => {
    db.addEvent(EVENT_1, fakeInboundPayload([], { statuses: [{ id: "wamid.x", status: "read" }] }));

    expect(await processWebhookEvent(db, EVENT_1)).toMatchObject({
      status: "processed",
      inserted: 0,
    });
    expect(db.messages.size).toBe(0);
  });

  it.each(["processed", "orphan", "failed"] as const)(
    "status=%s olan olay atlanır",
    async (status) => {
      db.addEvent(EVENT_1, fakeInboundPayload([fakeMessage({ id: "wamid.1" })]), status);
      expect(await processWebhookEvent(db, EVENT_1)).toEqual({ kind: "skipped", status });
      expect(db.messages.size).toBe(0);
    },
  );

  it("olay satırı yoksa missing döner", async () => {
    expect(await processWebhookEvent(db, EVENT_1)).toEqual({ kind: "missing" });
  });

  it("veritabanı hatasında hatayı yükseltir; transaction geri alınır, olay received kalır", async () => {
    db.addEvent(EVENT_1, fakeInboundPayload([fakeMessage({ id: "wamid.1" })]));
    db.failOn = "touchChatInbound";

    await expect(processWebhookEvent(db, EVENT_1)).rejects.toThrow("fake touchChatInbound failure");

    expect(db.messages.size).toBe(0);
    expect(db.events.get(EVENT_1)?.status).toBe("received");
  });
});

const STORED: StoredMedia = {
  kind: "stored",
  storageKey: "meta-media/sahte",
  mimeType: "image/jpeg",
  sizeBytes: 4,
  sha256: "sahte-sha",
  encrypted: true,
};

function mediaPayload(id = "wamid.m1") {
  return fakeInboundPayload([fakeMessage({ id, type: "image", mediaId: FAKE_MEDIA_ID })]);
}

describe("processWebhookEvent — medya", () => {
  it("hazırlanan medya için media_objects açar ve mesajı INSERT anında ilişkilendirir", async () => {
    db.addEvent(EVENT_1, mediaPayload());
    const prepared = new Map<string, MediaResult>([["wamid.m1", STORED]]);

    const outcome = await processWebhookEvent(db, EVENT_1, prepared);

    expect(outcome).toMatchObject({ status: "processed", inserted: 1 });
    const media = db.mediaObjects.get(`${ORG_ID}|meta-media/sahte`);
    expect(media).toEqual({
      id: expect.any(String),
      organizationId: ORG_ID,
      storageKey: "meta-media/sahte",
      mimeType: "image/jpeg",
      sizeBytes: 4,
      sha256: "sahte-sha",
      encrypted: true,
    });
    expect(db.messages.get("wamid.m1")).toMatchObject({
      messageType: "image",
      mediaId: FAKE_MEDIA_ID,
      mediaObjectId: media!.id,
      mediaUnavailable: false,
    });
    // messages için güncelleme çağrısı yoktur (append-only).
    expect(db.calls.map((c) => c[0])).not.toContain("updateMessage");
  });

  it("aynı medya farklı olayla tekrar gelirse ikinci media_objects satırı açılmaz", async () => {
    db.addEvent(EVENT_1, mediaPayload());
    db.addEvent(EVENT_2, mediaPayload());
    const prepared = new Map<string, MediaResult>([["wamid.m1", STORED]]);
    await processWebhookEvent(db, EVENT_1, prepared);

    await processWebhookEvent(db, EVENT_2, prepared);

    expect(db.mediaObjects.size).toBe(1);
    expect(db.messages.size).toBe(1);
  });

  it("medya kalıcı alınamadıysa mesajı medyasız kaydeder ve işaretler", async () => {
    db.addEvent(EVENT_1, mediaPayload());

    await processWebhookEvent(db, EVENT_1, new Map([["wamid.m1", { kind: "unavailable" }]]));

    expect(db.mediaObjects.size).toBe(0);
    expect(db.messages.get("wamid.m1")).toMatchObject({
      mediaId: FAKE_MEDIA_ID,
      mediaObjectId: null,
      mediaUnavailable: true,
    });
  });

  it("yeni medya mesajı için medya hazırlanmamışsa hata atar ve hiçbir şey yazmaz", async () => {
    db.addEvent(EVENT_1, mediaPayload());

    await expect(processWebhookEvent(db, EVENT_1)).rejects.toBeInstanceOf(MediaNotPreparedError);

    expect(db.messages.size + db.contacts.size + db.fieldSyncJobs.size).toBe(0);
    expect(db.events.get(EVENT_1)?.status).toBe("received");
  });

  it("medyası hazırlanmamış mesaj zaten kayıtlıysa tekrar sayılır, hata atmaz", async () => {
    db.addEvent(EVENT_1, mediaPayload());
    db.addEvent(EVENT_2, mediaPayload());
    await processWebhookEvent(db, EVENT_1, new Map([["wamid.m1", STORED]]));

    expect(await processWebhookEvent(db, EVENT_2)).toMatchObject({
      status: "processed",
      inserted: 0,
      duplicates: 1,
    });
  });
});

describe("processWebhookEvent — Zoho alan eşitleme işi", () => {
  it("yeni mesaj alan sohbet için olay başına bir kez write_fields işi ister", async () => {
    db.addEvent(
      EVENT_1,
      fakeInboundPayload([fakeMessage({ id: "wamid.1" }), fakeMessage({ id: "wamid.2" })]),
    );

    await processWebhookEvent(db, EVENT_1);

    const calls = db.calls.filter((c) => c[0] === "ensureFieldSyncJob");
    expect(calls).toEqual([
      ["ensureFieldSyncJob", { organizationId: ORG_ID, chatId: db.chatList()[0]!.id }],
    ]);
    expect(db.fieldSyncJobs.size).toBe(1);
  });

  it("yalnızca tekrar (duplicate) mesaj içeren olay iş istemez", async () => {
    const payload = fakeInboundPayload([fakeMessage({ id: "wamid.1" })]);
    db.addEvent(EVENT_1, payload);
    db.addEvent(EVENT_2, payload);
    await processWebhookEvent(db, EVENT_1);
    db.calls = [];

    await processWebhookEvent(db, EVENT_2);

    expect(db.calls.map((c) => c[0])).not.toContain("ensureFieldSyncJob");
  });

  it("iş oluşturma hatası transaction'ı geri alır", async () => {
    db.addEvent(EVENT_1, fakeInboundPayload([fakeMessage({ id: "wamid.1" })]));
    db.failOn = "ensureFieldSyncJob";

    await expect(processWebhookEvent(db, EVENT_1)).rejects.toThrow(
      "fake ensureFieldSyncJob failure",
    );
    expect(db.messages.size).toBe(0);
  });
});
