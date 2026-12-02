import { describe, expect, it, vi } from "vitest";

import {
  createZohoNotesApi,
  ZohoPermanentError,
  ZohoRateLimitError,
  ZohoTransientError,
} from "./zoho-client.js";

// Sahte Zoho API: gerçek hesaba/token'a istek atılmaz.
const API_BASE = "https://zoho.example.test/crm/vX";
const TOKEN = "sahte-zoho-token";
const NOTE = { module: "Contacts", recordId: "100000000000001", title: "T", content: "C" };

function response(status: number, body?: unknown, headers: Record<string, string> = {}) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers });
}

function api(fetchImpl: typeof fetch) {
  return createZohoNotesApi({
    apiBase: API_BASE,
    getAccessToken: async () => TOKEN,
    fetchImpl,
  });
}

const SUCCESS = {
  data: [{ code: "SUCCESS", details: { id: "200000000000001" }, status: "success" }],
};

describe("ZohoNotesApi.createNote", () => {
  it("kaydın Notes alt listesine POST eder ve not kimliğini döner", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(201, SUCCESS));

    await expect(api(fetchImpl).createNote(NOTE)).resolves.toEqual({ noteId: "200000000000001" });

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(`${API_BASE}/Contacts/100000000000001/Notes`);
    expect(init?.method).toBe("POST");
    const headers = new Headers(init?.headers);
    expect(headers.get("authorization")).toBe(`Zoho-oauthtoken ${TOKEN}`);
    expect(headers.get("content-type")).toBe("application/json");
    expect(JSON.parse(String(init?.body))).toEqual({
      data: [{ Note_Title: "T", Note_Content: "C" }],
    });
  });

  it("kimlikleri yola kodlayarak ekler", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(201, SUCCESS));
    await api(fetchImpl).createNote({ ...NOTE, recordId: "1/../x" });
    expect(fetchImpl.mock.calls[0]![0]).toBe(`${API_BASE}/Contacts/1%2F..%2Fx/Notes`);
  });

  it("429'da Retry-After (sn) ile ZohoRateLimitError atar", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response(429, {}, { "retry-after": "120" }));
    const error = await api(fetchImpl)
      .createNote(NOTE)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ZohoRateLimitError);
    expect((error as ZohoRateLimitError).retryAfterMs).toBe(120_000);
  });

  it("429'da Retry-After yoksa retryAfterMs null olur", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(429, {}));
    const error = await api(fetchImpl)
      .createNote(NOTE)
      .catch((e: unknown) => e);
    expect((error as ZohoRateLimitError).retryAfterMs).toBeNull();
  });

  it.each([500, 502, 401])("HTTP %i geçicidir", async (status) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(status, {}));
    await expect(api(fetchImpl).createNote(NOTE)).rejects.toBeInstanceOf(ZohoTransientError);
  });

  it.each([400, 404])("HTTP %i kalıcıdır", async (status) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(response(status, {}));
    await expect(api(fetchImpl).createNote(NOTE)).rejects.toThrow(
      expect.objectContaining({ name: "ZohoPermanentError", code: `http_${status}` }),
    );
  });

  it("satır kodu SUCCESS değilse kodla kalıcı hata atar", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response(200, { data: [{ code: "INVALID_DATA", status: "error" }] }));
    await expect(api(fetchImpl).createNote(NOTE)).rejects.toThrow(
      expect.objectContaining({ name: "ZohoPermanentError", code: "INVALID_DATA" }),
    );
  });

  it("ağ hatası geçicidir ve mesajında token yoktur", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed"));
    const error = await api(fetchImpl)
      .createNote(NOTE)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ZohoTransientError);
    expect((error as Error).message).not.toContain(TOKEN);
  });

  it("ZohoPermanentError kodu taşır", () => {
    expect(new ZohoPermanentError("X").code).toBe("X");
  });
});
