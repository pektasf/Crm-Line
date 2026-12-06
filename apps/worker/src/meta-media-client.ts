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
 * İndirme URL'sinin barındırıcı (host) listesi RESMÎ OLARAK DOĞRULANMADI;
 * bu yüzden kodda varsayılan liste yoktur. Bearer token yalnızca operatörün
 * yapılandırdığı (`downloadHosts`) hostlara gönderilir; diğer hostlarda istek
 * hiç atılmaz.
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
  /**
   * Token gönderilebilecek indirme hostları: tam ad ("cdn.example.test") veya
   * alt alan joker ("*.example.test", apex hariç). [DOĞRULANACAK] Meta'nın
   * gerçek CDN host listesi; varsayılan yok, yapılandırmadan gelir.
   */
  downloadHosts: readonly string[];
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

// Resmî doküman (docs/dogrulama §8): 404 = medya yok / URL süresi dolmuş; 401 = geçersiz veya
// eksik erişim token'ı. 403 ve 410 dokümanda yok; süresi dolmuş sayılır (tek yeni URL denenir).
const EXPIRED_STATUSES = new Set([403, 404, 410]);

/**
 * 401 token sorunudur (operasyonel): medyayı kalıcı "alınamadı" yapmaz,
 * yeniden denenir; token düzelince medya (ID 7 gün geçerli) alınabilir.
 */
function isTransientStatus(status: number): boolean {
  return status === 401 || status === 429 || status >= 500;
}

function hostAllowed(url: string, allowed: readonly string[]): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) return false;
  // hostname portu içermez; varsayılan (443) dışı port aynı hostta başka servis olabilir.
  if (parsed.port !== "") return false;
  const host = parsed.hostname.toLowerCase();
  return allowed.some((entry) => {
    const rule = entry.trim().toLowerCase();
    if (rule.startsWith("*.")) return host.endsWith(rule.slice(1)) && host.length > rule.length - 1;
    return rule.length > 0 && host === rule;
  });
}

export function createMetaMediaClient(options: MetaMediaClientOptions): MetaMediaClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const apiBase = options.apiBase.replace(/\/+$/, "");

  async function request(url: string): Promise<Response> {
    try {
      return await fetchImpl(url, {
        headers: { Authorization: `Bearer ${options.accessToken}` },
        // Yönlendirme takip edilmez: Authorization ikinci bir hosta gitmesin.
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new MetaTransientError("Meta isteği başarısız (ağ).");
    }
  }

  /** 3xx: hedef (Location) okunmaz, izlenmez, mesaja yazılmaz. */
  async function rejectRedirect(res: Response): Promise<void> {
    if (res.status < 300 || res.status > 399) return;
    await res.body?.cancel().catch(() => undefined);
    throw new MediaUnavailableError("redirect_blocked");
  }

  return {
    async getMediaUrl(mediaId) {
      const res = await request(`${apiBase}/${encodeURIComponent(mediaId)}`);
      await rejectRedirect(res);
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
      // Token göndermeden önce: güvenilmeyen hosta istek atılmaz.
      if (!hostAllowed(url, options.downloadHosts)) {
        throw new MediaUnavailableError("untrusted_host");
      }
      const res = await request(url);
      await rejectRedirect(res);
      if (!res.ok) {
        if (EXPIRED_STATUSES.has(res.status)) throw new MediaUrlExpiredError(`http_${res.status}`);
        if (isTransientStatus(res.status)) throw new MetaTransientError(`http_${res.status}`);
        throw new MediaUnavailableError(`http_${res.status}`);
      }
      // Başlık yoksa Number(null) === 0 olur: yalnızca ondalık rakamlı değer geçerli sayılır.
      const rawLength = res.headers.get("content-length")?.trim() ?? "";
      const declared = /^\d+$/.test(rawLength) ? Number(rawLength) : Number.NaN;
      if (Number.isFinite(declared) && declared > options.maxBytes) {
        await res.body?.cancel().catch(() => undefined);
        throw new MediaUnavailableError("too_large");
      }
      if (!res.body) return new Uint8Array(0);

      // Content-Length yok/yalan olabilir: sınırı akış sırasında uygula.
      const reader = res.body.getReader();
      // T-08: boyut biliniyorsa tek tampon ayrılır, parçalar doğrudan içine yazılır
      // (parça listesi + birleştirme kopyası = ~2×maxBytes olmaz). Bilinmiyorsa
      // parçalar toplanıp sonunda bir kez birleştirilir.
      const known =
        Number.isInteger(declared) && declared >= 0 && declared <= options.maxBytes
          ? declared
          : null;
      const fixed = known === null ? null : new Uint8Array(known);
      const chunks: Uint8Array[] = [];
      let total = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > (known ?? options.maxBytes)) {
            await reader.cancel().catch(() => undefined);
            throw new MediaUnavailableError("too_large");
          }
          if (fixed) fixed.set(value, total - value.byteLength);
          else chunks.push(value);
        }
      } catch (err) {
        if (err instanceof MediaUnavailableError) throw err;
        throw new MetaTransientError("Meta indirmesi yarıda kaldı.");
      }

      if (fixed) return total === fixed.byteLength ? fixed : fixed.slice(0, total);
      // Tek parça (büyük yanıtlarda tipik): ikinci kopya yapma.
      if (chunks.length === 1) return chunks[0]!;
      if (chunks.length === 0) return new Uint8Array(0);

      const bytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return bytes;
    },
  };
}
