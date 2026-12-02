import { describe, expect, it, vi } from "vitest";

import {
  createMetaMediaClient,
  MediaUnavailableError,
  MediaUrlExpiredError,
  MetaTransientError,
} from "./meta-media-client.js";

// Yalnızca sahte değerler; gerçek Graph API'ye istek atılmaz.
const API_BASE = "https://graph.example.test/vX";
const TOKEN = "sahte-meta-token";
const MEDIA_ID = "000000000000777";
const SIGNED_URL = "https://cdn.example.test/sahte-imzali-url";

function response(status: number, body?: unknown, headers: Record<string, string> = {}) {
  const payload =
    body instanceof Uint8Array ? body : body === undefined ? null : JSON.stringify(body);
  return new Response(payload, { status, headers });
}

function client(fetchImpl: typeof fetch, maxBytes = 1024) {
  return createMetaMediaClient({ apiBase: API_BASE, accessToken: TOKEN, maxBytes, fetchImpl });
}

describe("MetaMediaClient.getMediaUrl", () => {
  it("GET /{media-id} ile taze URL ve mime türünü Bearer token ile çeker", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response(200, { url: SIGNED_URL, mime_type: "image/jpeg", id: MEDIA_ID }));

    await expect(client(fetchImpl).getMediaUrl(MEDIA_ID)).resolves.toEqual({
      url: SIGNED_URL,
      mimeType: "image/jpeg",
    });

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(`${API_BASE}/${MEDIA_ID}`);
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("media_id'yi yola kodlayarak ekler", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(200, { url: SIGNED_URL }));
    await client(fetchImpl).getMediaUrl("a/../b");
    expect(fetchImpl.mock.calls[0]![0]).toBe(`${API_BASE}/a%2F..%2Fb`);
  });

  it.each([400, 404])("HTTP %i kalıcıdır: MediaUnavailableError", async (status) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(status, {}));
    await expect(client(fetchImpl).getMediaUrl(MEDIA_ID)).rejects.toBeInstanceOf(
      MediaUnavailableError,
    );
  });

  it.each([429, 500, 503])("HTTP %i geçicidir: MetaTransientError", async (status) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(status, {}));
    await expect(client(fetchImpl).getMediaUrl(MEDIA_ID)).rejects.toBeInstanceOf(
      MetaTransientError,
    );
  });

  it("https olmayan URL'ye token gönderilmez: yanıt geçersiz sayılır", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response(200, { url: "http://cdn.example.test/x" }));
    await expect(client(fetchImpl).getMediaUrl(MEDIA_ID)).rejects.toBeInstanceOf(
      MetaTransientError,
    );
  });

  it("hata mesajına token yazılmaz", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(500, {}));
    await expect(client(fetchImpl).getMediaUrl(MEDIA_ID)).rejects.toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(TOKEN) }),
    );
  });
});

describe("MetaMediaClient.download", () => {
  it("imzalı URL'den baytları Bearer token ile indirir", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(200, bytes));

    await expect(client(fetchImpl).download(SIGNED_URL)).resolves.toEqual(bytes);

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(SIGNED_URL);
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it.each([401, 403, 404, 410])(
    "HTTP %i: URL süresi dolmuş sayılır (MediaUrlExpiredError)",
    async (status) => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(status));
      await expect(client(fetchImpl).download(SIGNED_URL)).rejects.toBeInstanceOf(
        MediaUrlExpiredError,
      );
    },
  );

  it.each([429, 502])("HTTP %i geçicidir", async (status) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(status));
    await expect(client(fetchImpl).download(SIGNED_URL)).rejects.toBeInstanceOf(MetaTransientError);
  });

  it("boyut sınırını aşan dosya kalıcı olarak reddedilir", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response(200, new Uint8Array(2048), { "content-length": "2048" }));
    await expect(client(fetchImpl).download(SIGNED_URL)).rejects.toBeInstanceOf(
      MediaUnavailableError,
    );
  });

  it("content-length yoksa da gövde boyutu denetlenir", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(200, new Uint8Array(2048)));
    await expect(client(fetchImpl, 1024).download(SIGNED_URL)).rejects.toBeInstanceOf(
      MediaUnavailableError,
    );
  });

  it("ağ hatası geçicidir", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed"));
    await expect(client(fetchImpl).download(SIGNED_URL)).rejects.toBeInstanceOf(MetaTransientError);
  });
});
