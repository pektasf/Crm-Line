import { createHash } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import {
  FAKE_MEDIA_ID,
  FAKE_PHONE_NUMBER_ID,
  FAKE_UNKNOWN_PHONE_NUMBER_ID,
  fakeInboundPayload,
  fakeMessage,
} from "./fixtures.js";
import {
  mediaStorageKey,
  prepareEventMedia,
  transferMedia,
  type MediaPrepStore,
  type ObjectStorage,
} from "./media.js";
import {
  MediaUnavailableError,
  MediaUrlExpiredError,
  MetaTransientError,
  type MetaMediaClient,
} from "./meta-media-client.js";

const BYTES = new Uint8Array([10, 20, 30, 40]);
const SHA = createHash("sha256").update(BYTES).digest("hex");
const EVENT = "00000000-0000-4000-8000-0000000000e1";

function fakeMeta() {
  let n = 0;
  return {
    getMediaUrl: vi.fn<MetaMediaClient["getMediaUrl"]>(async () => ({
      url: `https://cdn.example.test/url-${++n}`,
      mimeType: "image/jpeg",
    })),
    download: vi.fn<MetaMediaClient["download"]>(async () => BYTES),
  };
}

function fakeStorage(encrypted = true) {
  const objects = new Map<string, { body: Uint8Array; contentType: string }>();
  const storage = {
    encrypted,
    putObject: vi.fn<ObjectStorage["putObject"]>(async ({ key, body, contentType }) => {
      objects.set(key, { body, contentType });
    }),
  };
  return { storage, objects };
}

const INPUT = { phoneNumberId: FAKE_PHONE_NUMBER_ID, mediaId: FAKE_MEDIA_ID };

describe("transferMedia", () => {
  it("taze URL çeker, indirir, S3'e yükler ve meta verisini döner", async () => {
    const meta = fakeMeta();
    const { storage, objects } = fakeStorage();

    const result = await transferMedia({ meta, storage }, INPUT);

    const key = mediaStorageKey(FAKE_PHONE_NUMBER_ID, FAKE_MEDIA_ID);
    expect(result).toEqual({
      kind: "stored",
      storageKey: key,
      mimeType: "image/jpeg",
      sizeBytes: 4,
      sha256: SHA,
      encrypted: true,
    });
    expect(objects.get(key)).toEqual({ body: BYTES, contentType: "image/jpeg" });
    expect(meta.download).toHaveBeenCalledExactlyOnceWith("https://cdn.example.test/url-1");
  });

  it("depolama anahtarı deterministiktir ve media_id'yi açık yazmaz", () => {
    const key = mediaStorageKey(FAKE_PHONE_NUMBER_ID, FAKE_MEDIA_ID);
    expect(key).toBe(mediaStorageKey(FAKE_PHONE_NUMBER_ID, FAKE_MEDIA_ID));
    expect(key).not.toBe(mediaStorageKey(FAKE_PHONE_NUMBER_ID, "000000000000778"));
    expect(key).toMatch(/^meta-media\/[0-9a-f]{64}$/);
    expect(key).not.toContain(FAKE_MEDIA_ID);
  });

  it("URL süresi dolmuşsa (5 dk kuralı) bir kez taze URL çekip yeniden indirir", async () => {
    const meta = fakeMeta();
    meta.download.mockRejectedValueOnce(new MediaUrlExpiredError("süre doldu"));
    const { storage } = fakeStorage();

    await expect(transferMedia({ meta, storage }, INPUT)).resolves.toMatchObject({
      kind: "stored",
    });
    expect(meta.getMediaUrl).toHaveBeenCalledTimes(2);
    expect(meta.download.mock.calls.map((c) => c[0])).toEqual([
      "https://cdn.example.test/url-1",
      "https://cdn.example.test/url-2",
    ]);
  });

  it("taze URL de geçersizse hatayı yükseltir (iş yeniden denenir)", async () => {
    const meta = fakeMeta();
    meta.download.mockRejectedValue(new MediaUrlExpiredError("süre doldu"));
    const { storage } = fakeStorage();

    await expect(transferMedia({ meta, storage }, INPUT)).rejects.toBeInstanceOf(
      MediaUrlExpiredError,
    );
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it("medya kalıcı olarak alınamazsa unavailable döner, yükleme yapmaz", async () => {
    const meta = fakeMeta();
    meta.getMediaUrl.mockRejectedValue(new MediaUnavailableError("yok"));
    const { storage } = fakeStorage();

    await expect(transferMedia({ meta, storage }, INPUT)).resolves.toEqual({
      kind: "unavailable",
    });
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it("geçici Meta hatası yükselir", async () => {
    const meta = fakeMeta();
    meta.getMediaUrl.mockRejectedValue(new MetaTransientError("http_500"));
    const { storage } = fakeStorage();
    await expect(transferMedia({ meta, storage }, INPUT)).rejects.toBeInstanceOf(
      MetaTransientError,
    );
  });

  it("S3 hatası yükselir", async () => {
    const meta = fakeMeta();
    const { storage } = fakeStorage();
    storage.putObject.mockRejectedValue(new Error("s3 down"));
    await expect(transferMedia({ meta, storage }, INPUT)).rejects.toThrow("s3 down");
  });

  it.each([
    "text/html; charset=utf-8",
    "image/jpeg\r\nX-Evil: 1",
    "<script>",
    "image",
    "image/",
    "a".repeat(200) + "/png",
  ])("K3: geçersiz mime (%j) güvenilmez: octet-stream ile yüklenir, mimeType null", async (bad) => {
    const meta = fakeMeta();
    meta.getMediaUrl.mockResolvedValue({ url: "https://cdn.example.test/u", mimeType: bad });
    const { storage, objects } = fakeStorage(false);

    const result = await transferMedia({ meta, storage }, INPUT);

    expect(result).toMatchObject({ kind: "stored", mimeType: null });
    expect([...objects.values()][0]?.contentType).toBe("application/octet-stream");
  });

  it("K3: geçerli mime (image/jpeg) olduğu gibi korunur", async () => {
    const meta = fakeMeta();
    meta.getMediaUrl.mockResolvedValue({
      url: "https://cdn.example.test/u",
      mimeType: "image/jpeg",
    });
    const { storage, objects } = fakeStorage(false);

    const result = await transferMedia({ meta, storage }, INPUT);

    expect(result).toMatchObject({ kind: "stored", mimeType: "image/jpeg" });
    expect([...objects.values()][0]?.contentType).toBe("image/jpeg");
  });

  it("mime türü yoksa application/octet-stream ile yükler, mimeType null döner", async () => {
    const meta = fakeMeta();
    meta.getMediaUrl.mockResolvedValue({ url: "https://cdn.example.test/u", mimeType: null });
    const { storage, objects } = fakeStorage(false);

    const result = await transferMedia({ meta, storage }, INPUT);

    expect(result).toMatchObject({ kind: "stored", mimeType: null, encrypted: false });
    expect([...objects.values()][0]?.contentType).toBe("application/octet-stream");
  });
});

function prepStore(payload: unknown, existing: string[] = [], status = "received") {
  return {
    readEvent: vi.fn<MediaPrepStore["readEvent"]>(async () => ({ status, payload })),
    findCloudChannel: vi.fn<MediaPrepStore["findCloudChannel"]>(async (id) =>
      id === FAKE_PHONE_NUMBER_ID ? { id: "c1", organizationId: "o1" } : null,
    ),
    findExistingWaMessageIds: vi.fn<MediaPrepStore["findExistingWaMessageIds"]>(
      async (ids) => new Set(ids.filter((id) => existing.includes(id))),
    ),
  } satisfies MediaPrepStore;
}

describe("prepareEventMedia", () => {
  it("yalnızca yeni ve kanalı çözülen medya mesajlarını aktarır", async () => {
    const store = prepStore(
      fakeInboundPayload([
        fakeMessage({ id: "wamid.new", type: "image", mediaId: FAKE_MEDIA_ID }),
        fakeMessage({ id: "wamid.old", type: "image", mediaId: "000000000000778" }),
        fakeMessage({ id: "wamid.text" }),
      ]),
      ["wamid.old"],
    );
    const transfer = vi.fn().mockResolvedValue({ kind: "unavailable" });

    const prepared = await prepareEventMedia(store, transfer, EVENT);

    expect([...prepared.keys()]).toEqual(["wamid.new"]);
    expect(transfer).toHaveBeenCalledExactlyOnceWith({
      phoneNumberId: FAKE_PHONE_NUMBER_ID,
      mediaId: FAKE_MEDIA_ID,
    });
    expect(store.findExistingWaMessageIds).toHaveBeenCalledExactlyOnceWith([
      "wamid.new",
      "wamid.old",
    ]);
  });

  it("kanalı çözülemeyen (orphan) mesajın medyasını indirmez", async () => {
    const store = prepStore(
      fakeInboundPayload([fakeMessage({ id: "wamid.1", type: "image", mediaId: FAKE_MEDIA_ID })], {
        phoneNumberId: FAKE_UNKNOWN_PHONE_NUMBER_ID,
      }),
    );
    const transfer = vi.fn();
    expect((await prepareEventMedia(store, transfer, EVENT)).size).toBe(0);
    expect(transfer).not.toHaveBeenCalled();
  });

  it.each(["processed", "failed", "orphan"])(
    "status=%s olan olayda hiçbir şey yapmaz",
    async (s) => {
      const store = prepStore(
        fakeInboundPayload([fakeMessage({ id: "wamid.1", type: "image", mediaId: FAKE_MEDIA_ID })]),
        [],
        s,
      );
      const transfer = vi.fn();
      expect((await prepareEventMedia(store, transfer, EVENT)).size).toBe(0);
      expect(transfer).not.toHaveBeenCalled();
    },
  );

  it("olay yoksa veya yük biçimsizse boş döner (işleyici karar verir)", async () => {
    const missing = prepStore(null);
    missing.readEvent.mockResolvedValue(null);
    expect((await prepareEventMedia(missing, vi.fn(), EVENT)).size).toBe(0);

    const invalid = prepStore({ object: "page" });
    expect((await prepareEventMedia(invalid, vi.fn(), EVENT)).size).toBe(0);
  });

  it("aktarım hatası yükselir", async () => {
    const store = prepStore(
      fakeInboundPayload([fakeMessage({ id: "wamid.1", type: "image", mediaId: FAKE_MEDIA_ID })]),
    );
    const transfer = vi.fn().mockRejectedValue(new MetaTransientError("http_503"));
    await expect(prepareEventMedia(store, transfer, EVENT)).rejects.toBeInstanceOf(
      MetaTransientError,
    );
  });
});
