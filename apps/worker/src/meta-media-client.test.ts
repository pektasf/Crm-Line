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
const DOWNLOAD_HOSTS = ["cdn.example.test", "*.media.example.test"];

function response(status: number, body?: unknown, headers: Record<string, string> = {}) {
  const payload =
    body instanceof Uint8Array ? body : body === undefined ? null : JSON.stringify(body);
  return new Response(payload, { status, headers });
}

function client(fetchImpl: typeof fetch, maxBytes = 1024) {
  return createMetaMediaClient({
    apiBase: API_BASE,
    accessToken: TOKEN,
    maxBytes,
    downloadHosts: DOWNLOAD_HOSTS,
    fetchImpl,
  });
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

  it.each([401, 429, 500, 503])("HTTP %i geçicidir: MetaTransientError", async (status) => {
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

  it.each([403, 404, 410])(
    "HTTP %i: URL süresi dolmuş sayılır (MediaUrlExpiredError)",
    async (status) => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(status));
      await expect(client(fetchImpl).download(SIGNED_URL)).rejects.toBeInstanceOf(
        MediaUrlExpiredError,
      );
    },
  );

  it.each([401, 429, 502])(
    "HTTP %i geçicidir (401 = token sorunu, URL süresi değil)",
    async (status) => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(status));
      await expect(client(fetchImpl).download(SIGNED_URL)).rejects.toBeInstanceOf(
        MetaTransientError,
      );
    },
  );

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

  it("chunked (content-length'siz) büyük yanıtta sınır aşılınca stream iptal edilir", async () => {
    let pulled = 0;
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new Uint8Array(400));
      },
      cancel() {
        cancelled = true;
      },
    });
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(body, { status: 200 }));

    await expect(client(fetchImpl, 1024).download(SIGNED_URL)).rejects.toBeInstanceOf(
      MediaUnavailableError,
    );
    expect(cancelled).toBe(true);
    // Sonsuz akış tüketilmedi: sınırı aşan ilk parçada durdu.
    expect(pulled).toBeLessThan(10);
  });

  describe("T-08: bellek (content-length biliniyorsa tek ayırma)", () => {
    function chunked(parts: number[][], headers: Record<string, string>) {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          for (const part of parts) controller.enqueue(new Uint8Array(part));
          controller.close();
        },
      });
      return new Response(body, { status: 200, headers });
    }

    it("content-length'li çok parçalı yanıt, tam boyutlu tek tampona doldurulur", async () => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(chunked([[1, 2], [3], [4, 5]], { "content-length": "5" }));
      const bytes = await client(fetchImpl, 1024).download(SIGNED_URL);
      expect(bytes).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
      // Parça listesi + birleştirme kopyası yok: tampon tam bildirilen boyutta.
      expect(bytes.buffer.byteLength).toBe(5);
    });

    it("gövde bildirilenden kısaysa gerçek uzunlukta döner", async () => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(chunked([[1, 2], [3]], { "content-length": "10" }));
      await expect(client(fetchImpl, 1024).download(SIGNED_URL)).resolves.toEqual(
        new Uint8Array([1, 2, 3]),
      );
    });

    it("gövde bildirilenden uzunsa reddedilir ve akış iptal edilir (yalan content-length)", async () => {
      let cancelled = false;
      let pulled = 0;
      const body = new ReadableStream<Uint8Array>({
        pull(controller) {
          pulled += 1;
          controller.enqueue(new Uint8Array(4));
        },
        cancel() {
          cancelled = true;
        },
      });
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(body, { status: 200, headers: { "content-length": "6" } }));
      await expect(client(fetchImpl, 1024).download(SIGNED_URL)).rejects.toBeInstanceOf(
        MediaUnavailableError,
      );
      expect(cancelled).toBe(true);
      // Sınır maxBytes'a değil bildirilen boyuta göre uygulanır: birkaç parçada durur.
      expect(pulled).toBeLessThan(5);
    });

    it("content-length geçersizse (negatif/sayı değil) akış sırasında sınır uygulanır", async () => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(chunked([[1, 2], [3]], { "content-length": "abc" }));
      await expect(client(fetchImpl, 1024).download(SIGNED_URL)).resolves.toEqual(
        new Uint8Array([1, 2, 3]),
      );
    });
  });

  it("chunked yanıt sınır içindeyse parçalar birleştirilir", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2]));
        controller.enqueue(new Uint8Array([3]));
        controller.close();
      },
    });
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(body, { status: 200 }));
    await expect(client(fetchImpl, 1024).download(SIGNED_URL)).resolves.toEqual(
      new Uint8Array([1, 2, 3]),
    );
  });

  it("akış ortasında kopma geçicidir", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array([1]));
        controller.error(new Error("koptu"));
      },
    });
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(body, { status: 200 }));
    await expect(client(fetchImpl).download(SIGNED_URL)).rejects.toBeInstanceOf(MetaTransientError);
  });

  it("tek büyük chunk kopyalanmadan aynen döner", async () => {
    const chunk = new Uint8Array(512).fill(7);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
        controller.close();
      },
    });
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(new Response(body, { status: 200 }));
    const out = await client(fetchImpl, 1024).download(SIGNED_URL);
    expect(out.byteLength).toBe(512);
    expect(out.every((b) => b === 7)).toBe(true);
  });

  it.each([
    "https://cdn.example.test/x",
    "https://CDN.example.test/x",
    "https://a.media.example.test/x",
    "https://cdn.example.test:443/x", // varsayılan port normalize edilir
  ])("izinli host (%s) için token gönderilir", async (url) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(200, new Uint8Array([1])));
    await client(fetchImpl).download(url);
    expect(new Headers(fetchImpl.mock.calls[0]![1]?.headers).get("authorization")).toBe(
      `Bearer ${TOKEN}`,
    );
  });

  it.each([
    "https://evil.example.test/x",
    "https://media.example.test/x", // joker apex'i kapsamaz
    "https://cdn.example.test.evil.test/x",
    "https://evilcdn.example.test/x",
    "https://cdn.example.test@evil.test/x",
    "https://user:pw@cdn.example.test/x",
    "https://cdn.example.test:8443/x",
    "https://a.media.example.test:444/x",
    "http://cdn.example.test/x",
    "not a url",
  ])("izinsiz host (%s) reddedilir ve istek/token hiç gönderilmez", async (url) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(200, new Uint8Array([1])));
    const err = await client(fetchImpl)
      .download(url)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(MediaUnavailableError);
    expect((err as Error).message).not.toContain(TOKEN);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([301, 302, 307, 308])(
    "HTTP %i: izinli host kötü hosta yönlendirse de ikinci istek atılmaz, token sızmaz",
    async (status) => {
      const evil = "https://evil.example.test/yakala";
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(null, { status, headers: { location: evil } }));

      const err = await client(fetchImpl)
        .download(SIGNED_URL)
        .catch((e: unknown) => e);

      expect(err).toBeInstanceOf(MediaUnavailableError);
      expect((err as Error).message).toBe("redirect_blocked");
      expect((err as Error).message).not.toContain(TOKEN);
      expect((err as Error).message).not.toContain("evil");
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      const init = fetchImpl.mock.calls[0]![1];
      expect(init?.redirect).toBe("manual");
      expect(fetchImpl.mock.calls.some(([u]) => String(u).includes("evil"))).toBe(false);
    },
  );

  it("getMediaUrl yanıtı yönlendirirse de takip edilmez", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(null, { status: 302, headers: { location: "https://evil.example.test/" } }),
      );
    await expect(client(fetchImpl).getMediaUrl(MEDIA_ID)).rejects.toBeInstanceOf(
      MediaUnavailableError,
    );
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]![1]?.redirect).toBe("manual");
  });

  it("ağ hatası geçicidir", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed"));
    await expect(client(fetchImpl).download(SIGNED_URL)).rejects.toBeInstanceOf(MetaTransientError);
  });
});
