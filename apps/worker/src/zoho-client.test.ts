import { describe, expect, it, vi } from "vitest";

import {
  createZohoRecordsApi,
  ZohoPermanentError,
  ZohoRateLimitError,
  ZohoTransientError,
} from "./zoho-client.js";

// Sahte Zoho API: gerçek hesaba/token'a istek atılmaz.
const API_BASE = "https://zoho.example.test/crm/vX";
const TOKEN = "sahte-zoho-token";
const UPDATE = {
  module: "Contacts",
  recordId: "100000000000001",
  fields: { Ornek_Zaman: "2026-12-03T07:20:00+00:00", Ornek_Yon: "Gelen" },
};

function response(status: number, body?: unknown, headers: Record<string, string> = {}) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers });
}

function api(fetchImpl: typeof fetch) {
  return createZohoRecordsApi({
    apiBase: API_BASE,
    getAccessToken: async () => TOKEN,
    fetchImpl,
  });
}

const SUCCESS = {
  data: [{ code: "SUCCESS", details: { id: "100000000000001" }, status: "success" }],
};

describe("ZohoRecordsApi.updateFields", () => {
  it("kaydı PUT /{modül}/{id} ile günceller; gövde yalnızca verilen alanlar ve id'dir", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(200, SUCCESS));

    await expect(api(fetchImpl).updateFields(UPDATE)).resolves.toEqual({
      recordId: "100000000000001",
    });

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(`${API_BASE}/Contacts/100000000000001`);
    expect(init?.method).toBe("PUT");
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe(`Zoho-oauthtoken ${TOKEN}`);
    expect(headers.get("content-type")).toBe("application/json");
    // Doküman kayıt nesnesinde id ister; alanlar dışında yalnızca id gider.
    expect(JSON.parse(String(init?.body))).toEqual({
      data: [{ ...UPDATE.fields, id: "100000000000001" }],
    });
  });

  it("yönlendirmeyi izlemez (token/gövde başka hosta gitmez); 3xx kalıcı hatadır", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(null, { status: 307, headers: { location: "https://x.test" } }),
      );
    await expect(api(fetchImpl).updateFields(UPDATE)).rejects.toBeInstanceOf(ZohoPermanentError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]![1]?.redirect).toBe("manual");
  });

  it("Notes uç noktasına hiç istek atmaz", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(200, SUCCESS));
    await api(fetchImpl).updateFields(UPDATE);
    for (const [url, init] of fetchImpl.mock.calls) {
      expect(String(url)).not.toContain("Notes");
      expect(init?.method).not.toBe("POST");
    }
  });

  it("aynı alanlarla tekrar çağrı aynı isteği üretir (idempotent)", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => response(200, SUCCESS));
    await api(fetchImpl).updateFields(UPDATE);
    await api(fetchImpl).updateFields(UPDATE);
    expect(fetchImpl.mock.calls[0]![1]?.body).toBe(fetchImpl.mock.calls[1]![1]?.body);
    expect(fetchImpl.mock.calls[0]![0]).toBe(fetchImpl.mock.calls[1]![0]);
  });

  it("kimlikleri yola kodlayarak ekler", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(200, SUCCESS));
    await api(fetchImpl).updateFields({ ...UPDATE, recordId: "1/../x" });
    expect(fetchImpl.mock.calls[0]![0]).toBe(`${API_BASE}/Contacts/1%2F..%2Fx`);
  });

  it("429'da Retry-After (sn) ile ZohoRateLimitError atar", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response(429, {}, { "retry-after": "120" }));
    const error = await api(fetchImpl)
      .updateFields(UPDATE)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ZohoRateLimitError);
    expect((error as ZohoRateLimitError).retryAfterMs).toBe(120_000);
  });

  it("429'da Retry-After yoksa retryAfterMs null olur", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(429, {}));
    const error = await api(fetchImpl)
      .updateFields(UPDATE)
      .catch((e: unknown) => e);
    expect((error as ZohoRateLimitError).retryAfterMs).toBeNull();
  });

  it.each([500, 502, 401])("HTTP %i geçicidir", async (status) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(status, {}));
    await expect(api(fetchImpl).updateFields(UPDATE)).rejects.toBeInstanceOf(ZohoTransientError);
  });

  it.each([400, 404])("HTTP %i kalıcıdır", async (status) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(status, {}));
    await expect(api(fetchImpl).updateFields(UPDATE)).rejects.toThrow(
      expect.objectContaining({ name: "ZohoPermanentError", code: `http_${status}` }),
    );
  });

  it("satır kodu SUCCESS değilse kodla kalıcı hata atar (değer mesaja yazılmaz)", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response(200, { data: [{ code: "INVALID_DATA", status: "error" }] }));
    const error = await api(fetchImpl)
      .updateFields(UPDATE)
      .catch((e: unknown) => e);
    expect(error).toMatchObject({ name: "ZohoPermanentError", code: "INVALID_DATA" });
    expect((error as Error).message).not.toContain("Gelen");
  });

  it("alan adı 'id' olsa bile kayıt kimliğini ezemez", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(200, SUCCESS));
    await api(fetchImpl).updateFields({ ...UPDATE, fields: { id: "BASKA", Ornek_Yon: "Gelen" } });
    expect(JSON.parse(String(fetchImpl.mock.calls[0]![1]?.body)).data[0].id).toBe(
      "100000000000001",
    );
  });

  it("TOO_MANY_REQUESTS satır kodu hız sınırı sayılır", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response(200, { data: [{ code: "TOO_MANY_REQUESTS", status: "error" }] }));
    await expect(api(fetchImpl).updateFields(UPDATE)).rejects.toBeInstanceOf(ZohoRateLimitError);
  });

  it("verilen sinyal iptal edilince istek geçici hata olarak biter", async () => {
    const controller = new AbortController();
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(
      (_url, init) =>
        new Promise((_, reject) => {
          // Gerçek fetch gibi: sinyal zaten iptalse hemen, değilse iptalde reddeder.
          if (init?.signal?.aborted) reject(new Error("iptal"));
          init?.signal?.addEventListener("abort", () => reject(new Error("iptal")));
        }),
    );
    const pending = api(fetchImpl)
      .updateFields({ ...UPDATE, signal: controller.signal })
      .catch((e: unknown) => e);
    controller.abort();
    expect(await pending).toBeInstanceOf(ZohoTransientError);
  });

  it("ağ hatası geçicidir ve mesajında token yoktur", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed"));
    const error = await api(fetchImpl)
      .updateFields(UPDATE)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ZohoTransientError);
    expect((error as Error).message).not.toContain(TOKEN);
  });

  it("ZohoPermanentError kodu taşır", () => {
    expect(new ZohoPermanentError("X").code).toBe("X");
  });
});

describe("ZohoRecordsApi: 401'de token yenileme", () => {
  function withRefresh(fetchImpl: typeof fetch) {
    let current = "eski-token";
    const onUnauthorized = vi.fn((rejected: string) => {
      if (rejected === current) current = "yeni-token";
    });
    const getAccessToken = vi.fn(async () => current);
    return {
      onUnauthorized,
      getAccessToken,
      client: createZohoRecordsApi({
        apiBase: API_BASE,
        getAccessToken,
        onUnauthorized,
        fetchImpl,
      }),
    };
  }

  it("401 alınca reddedilen token'ı bildirir, yeni token'la bir kez yeniden dener", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response(401, {}))
      .mockResolvedValueOnce(response(200, SUCCESS));
    const { client, onUnauthorized } = withRefresh(fetchImpl);

    await expect(client.updateFields(UPDATE)).resolves.toEqual({ recordId: "100000000000001" });

    expect(onUnauthorized).toHaveBeenCalledExactlyOnceWith("eski-token");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(new Headers(fetchImpl.mock.calls[0]![1]?.headers).get("authorization")).toBe(
      "Zoho-oauthtoken eski-token",
    );
    expect(new Headers(fetchImpl.mock.calls[1]![1]?.headers).get("authorization")).toBe(
      "Zoho-oauthtoken yeni-token",
    );
    // Aynı gövde: yeniden deneme idempotent PUT'tur.
    expect(fetchImpl.mock.calls[1]![1]?.body).toBe(fetchImpl.mock.calls[0]![1]?.body);
  });

  it("ikinci 401 de gelirse döngüye girmez; geçici hata verir (en çok 2 istek)", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(401, {}));
    const { client } = withRefresh(fetchImpl);

    await expect(client.updateFields(UPDATE)).rejects.toMatchObject({ code: "http_401" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("yenileme (getAccessToken) hata verirse o hata iletilir, ikinci PUT atılmaz", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(401, {}));
    let calls = 0;
    const client = createZohoRecordsApi({
      apiBase: API_BASE,
      getAccessToken: async () => {
        if (++calls > 1) throw new ZohoTransientError("oauth_invalid_code");
        return "eski-token";
      },
      onUnauthorized: () => undefined,
      fetchImpl,
    });

    await expect(client.updateFields(UPDATE)).rejects.toMatchObject({ code: "oauth_invalid_code" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("T-19/B12: lease signal'ı token isteğine de iletilir", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(200, SUCCESS));
    const { client, getAccessToken } = withRefresh(fetchImpl);
    const controller = new AbortController();

    await client.updateFields({ ...UPDATE, signal: controller.signal });

    expect(getAccessToken).toHaveBeenCalledWith(controller.signal);
  });

  it("onUnauthorized verilmemişse (statik token) yeniden denemez", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(401, {}));
    await expect(api(fetchImpl).updateFields(UPDATE)).rejects.toBeInstanceOf(ZohoTransientError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("401 dışı hatalarda token yenileme tetiklenmez", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(500, {}));
    const { client, onUnauthorized } = withRefresh(fetchImpl);
    await expect(client.updateFields(UPDATE)).rejects.toBeInstanceOf(ZohoTransientError);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
