/**
 * Zoho CRM Notes istemcisi (ADR-005).
 *
 * [DOĞRULANACAK] Aşağıdakiler docs/dogrulama'da resmî kaynakla henüz
 * işaretlenmedi; tümü bu dosyada toplandı ki doğrulamada tek yer değişsin:
 * - Uç nokta: POST {apiBase}/{Module}/{record_id}/Notes
 * - Gövde: { data: [{ Note_Title, Note_Content }] }
 * - Yanıt: { data: [{ code: "SUCCESS", details: { id } }] }
 * - Yetki başlığı: "Authorization: Zoho-oauthtoken <token>"
 * - 429 ve Retry-After (saniye) davranışı
 * API tabanı (veri merkezi: EU/TR, K9) yapılandırmadan gelir; varsayılan yok.
 *
 * Hata mesajları yalnızca kod taşır; token ve not içeriği taşımaz.
 */

export class ZohoRateLimitError extends Error {
  override name = "ZohoRateLimitError";
  constructor(readonly retryAfterMs: number | null) {
    super("rate_limited");
  }
}

/** Ağ, 5xx, 401 (token yenilenebilir): yeniden denenebilir. */
export class ZohoTransientError extends Error {
  override name = "ZohoTransientError";
  constructor(readonly code: string) {
    super(code);
  }
}

/** İstek tekrarlansa da başarılı olmaz (ör. INVALID_DATA, 400, 404). */
export class ZohoPermanentError extends Error {
  override name = "ZohoPermanentError";
  constructor(readonly code: string) {
    super(code);
  }
}

export interface ZohoNotesApi {
  createNote(input: {
    module: string;
    recordId: string;
    title: string;
    content: string;
  }): Promise<{ noteId: string }>;
}

export interface ZohoNotesApiOptions {
  apiBase: string;
  /** [AÇIK] OAuth yenileme akışı; şimdilik yapılandırmadan statik token. */
  getAccessToken: () => Promise<string>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

function retryAfterMs(header: string | null): number | null {
  if (header === null || !/^\d{1,6}$/.test(header.trim())) return null;
  return Number(header.trim()) * 1000;
}

export function createZohoNotesApi(options: ZohoNotesApiOptions): ZohoNotesApi {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const apiBase = options.apiBase.replace(/\/+$/, "");

  return {
    async createNote({ module, recordId, title, content }) {
      const url = `${apiBase}/${encodeURIComponent(module)}/${encodeURIComponent(recordId)}/Notes`;
      const token = await options.getAccessToken();

      let res: Response;
      try {
        res = await fetchImpl(url, {
          method: "POST",
          headers: {
            Authorization: `Zoho-oauthtoken ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ data: [{ Note_Title: title, Note_Content: content }] }),
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new ZohoTransientError("network");
      }

      if (res.status === 429)
        throw new ZohoRateLimitError(retryAfterMs(res.headers.get("retry-after")));
      if (res.status === 401 || res.status >= 500)
        throw new ZohoTransientError(`http_${res.status}`);
      if (!res.ok) throw new ZohoPermanentError(`http_${res.status}`);

      const body: unknown = await res.json().catch(() => null);
      const row = (body as { data?: unknown } | null)?.data;
      const first = Array.isArray(row)
        ? (row[0] as Record<string, unknown> | undefined)
        : undefined;
      const code = typeof first?.code === "string" ? first.code : "invalid_response";
      const id = (first?.details as { id?: unknown } | undefined)?.id;
      if (code !== "SUCCESS") throw new ZohoPermanentError(code);
      if (typeof id !== "string" || id.length === 0) {
        throw new ZohoPermanentError("invalid_response");
      }
      return { noteId: id };
    },
  };
}
