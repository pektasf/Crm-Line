/**
 * Zoho CRM kayıt güncelleme istemcisi (ADR-005, K5 revizyonu 2026-12-04).
 *
 * Zoho Notes kullanılmaz; yalnızca izin verilen alanlar güncellenir.
 *
 * Resmî doküman (okundu 2026-12-04, docs/dogrulama §7):
 *   https://www.zoho.com/crm/developer/docs/api/v8/update-records.html
 * - ONAYLANDI: PUT /{module_api_name}/{record_id}; gövde { data: [ {...} ] }
 *   ve kayıt nesnesinde `id` zorunlu (bu yüzden gövdeye de yazılır);
 *   yanıt { data: [{ code, details: { id }, message, status }] }, kısmi
 *   sonuçta HTTP 207; "Authorization: Zoho-oauthtoken <token>".
 * - DateTime örnekleri ofsetli ISO 8601, saniye çözünürlüklü.
 * - [DOĞRULANACAK] Tek kayıt uç noktasında gövdedeki `id`nin gerekliliği
 *   (yalnızca çoklu uç nokta sayfası okunabildi), `Z` ve milisaniye
 *   kabulü, picklist hata kodu, 429/Retry-After (sayfada yok; yalnızca
 *   TOO_MANY_REQUESTS hata adı geçer), workflow/cadence tetikleme.
 * API tabanı (veri merkezi: EU/TR, K9) yapılandırmadan gelir; varsayılan yok.
 * Alan API adları burada bilinmez; çağıran verir (yapılandırılabilir eşleme).
 *
 * Hata mesajları yalnızca kod taşır; token ve alan değerleri taşımaz.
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

export interface ZohoRecordsApi {
  /** Aynı alanlarla tekrar çağrılması güvenlidir (idempotent PUT). */
  updateFields(input: {
    module: string;
    recordId: string;
    /** Alan API adı → değer. Yalnızca çağıranın verdiği alanlar gönderilir. */
    fields: Readonly<Record<string, string>>;
    /** Lease kaybında çağrıyı iptal etmek için; iptal geçici hata olarak görünür. */
    signal?: AbortSignal;
  }): Promise<{ recordId: string }>;
}

export interface ZohoRecordsApiOptions {
  apiBase: string;
  /**
   * Erişim token'ı (OAuth sağlayıcısı veya statik token). `signal`, çağrının lease signal'ıdır
   * (T-19/B12): lease kaybında token beklemesi de biter.
   */
  getAccessToken: (signal?: AbortSignal) => Promise<string>;
  /**
   * Verilirse 401'de reddedilen token bildirilir ve istek yeni token'la BİR kez
   * tekrarlanır (PUT idempotent). Verilmezse (statik token) yeniden denenmez.
   */
  onUnauthorized?: (rejectedToken: string) => void;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

function retryAfterMs(header: string | null): number | null {
  if (header === null || !/^\d{1,6}$/.test(header.trim())) return null;
  return Number(header.trim()) * 1000;
}

export function createZohoRecordsApi(options: ZohoRecordsApiOptions): ZohoRecordsApi {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const apiBase = options.apiBase.replace(/\/+$/, "");

  return {
    async updateFields({ module, recordId, fields, signal }) {
      const url = `${apiBase}/${encodeURIComponent(module)}/${encodeURIComponent(recordId)}`;
      const requestBody = JSON.stringify({ data: [{ ...fields, id: recordId }] });
      const send = async (token: string): Promise<Response> => {
        try {
          return await fetchImpl(url, {
            method: "PUT",
            headers: {
              Authorization: `Zoho-oauthtoken ${token}`,
              "Content-Type": "application/json",
            },
            // Doküman kayıt nesnesinde id ister; alanlar id'yi ezemez.
            body: requestBody,
            // Token ve gövde yönlendirmeyle başka hosta gitmesin; 3xx kalıcı hata sayılır.
            redirect: "manual",
            signal: signal
              ? AbortSignal.any([AbortSignal.timeout(timeoutMs), signal])
              : AbortSignal.timeout(timeoutMs),
          });
        } catch {
          throw new ZohoTransientError("network");
        }
      };

      const token = await options.getAccessToken(signal);
      let res = await send(token);
      if (res.status === 401 && options.onUnauthorized) {
        options.onUnauthorized(token);
        // Yenileme başarısızsa o hata iletilir; ikinci PUT atılmaz.
        res = await send(await options.getAccessToken(signal));
      }

      if (res.status >= 300 && res.status < 400) await res.body?.cancel();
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
      // [DOĞRULANACAK] Eşzamanlılık aşımı için dokümandaki hata adı; HTTP kodu belirtilmemiş.
      if (code === "TOO_MANY_REQUESTS") throw new ZohoRateLimitError(null);
      if (code !== "SUCCESS") throw new ZohoPermanentError(code);
      if (typeof id !== "string" || id.length === 0) {
        throw new ZohoPermanentError("invalid_response");
      }
      return { recordId: id };
    },
  };
}
