/**
 * Meta WhatsApp Cloud API medya istemcisi (ADR-005).
 *
 * Doğrulanmış (docs/dogrulama §1): `GET /{Media-ID}` taze indirme URL'si
 * döner; URL 5 dakikada geçersizleşir, saklanmaz. Gelen medya ID'si 7 gün
 * geçerlidir.
 * [DOĞRULANACAK] Yanıt alanları (`url`, `mime_type`), indirmenin de Bearer
 * token istemesi ve HTTP durum kodlarının anlamı resmî kaynakla
 * işaretlenmedi. API tabanı (sürüm dahil) yapılandırmadan gelir.
 *
 * Hata mesajları yalnızca durum kodu taşır; token, URL veya gövde taşımaz.
 */

/** Medya kalıcı olarak alınamaz (ör. ID süresi dolmuş, boyut sınırı). */
export class MediaUnavailableError extends Error {
  override name = "MediaUnavailableError";
}

/** İmzalı indirme URL'si artık geçerli değil; taze URL çekilmeli. */
export class MediaUrlExpiredError extends Error {
  override name = "MediaUrlExpiredError";
}

/** Ağ, 429 veya 5xx: yeniden denenebilir. */
export class MetaTransientError extends Error {
  override name = "MetaTransientError";
}

export interface MetaMediaClient {
  getMediaUrl(mediaId: string): Promise<{ url: string; mimeType: string | null }>;
  download(url: string): Promise<Uint8Array>;
}

export interface MetaMediaClientOptions {
  /** Ör. https://graph.facebook.com/vNN.0 — [DOĞRULANACAK] sürüm. */
  apiBase: string;
  accessToken: string;
  /** Bellekte tutulacak en büyük dosya (bayt). */
  maxBytes: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const EXPIRED_STATUSES = new Set([401, 403, 404, 410]);

function isTransientStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

export function createMetaMediaClient(options: MetaMediaClientOptions): MetaMediaClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const apiBase = options.apiBase.replace(/\/+$/, "");

  async function request(url: string): Promise<Response> {
    try {
      return await fetchImpl(url, {
        headers: { Authorization: `Bearer ${options.accessToken}` },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new MetaTransientError("Meta isteği başarısız (ağ).");
    }
  }

  return {
    async getMediaUrl(mediaId) {
      const res = await request(`${apiBase}/${encodeURIComponent(mediaId)}`);
      if (!res.ok) {
        if (isTransientStatus(res.status)) throw new MetaTransientError(`http_${res.status}`);
        throw new MediaUnavailableError(`http_${res.status}`);
      }
      const body: unknown = await res.json().catch(() => null);
      const url = (body as { url?: unknown } | null)?.url;
      const mime = (body as { mime_type?: unknown } | null)?.mime_type;
      // Token yalnızca https üzerinden gönderilir.
      if (typeof url !== "string" || !url.startsWith("https://")) {
        throw new MetaTransientError("Meta medya yanıtı geçersiz.");
      }
      return { url, mimeType: typeof mime === "string" && mime.length > 0 ? mime : null };
    },

    async download(url) {
      const res = await request(url);
      if (!res.ok) {
        if (EXPIRED_STATUSES.has(res.status)) throw new MediaUrlExpiredError(`http_${res.status}`);
        if (isTransientStatus(res.status)) throw new MetaTransientError(`http_${res.status}`);
        throw new MediaUnavailableError(`http_${res.status}`);
      }
      const declared = Number(res.headers.get("content-length"));
      if (Number.isFinite(declared) && declared > options.maxBytes) {
        await res.body?.cancel().catch(() => undefined);
        throw new MediaUnavailableError("too_large");
      }
      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(await res.arrayBuffer());
      } catch {
        throw new MetaTransientError("Meta indirmesi yarıda kaldı.");
      }
      if (bytes.byteLength > options.maxBytes) throw new MediaUnavailableError("too_large");
      return bytes;
    },
  };
}
