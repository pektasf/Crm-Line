import { ZohoTransientError } from "./zoho-client.js";

/**
 * Zoho OAuth erişim token'ı sağlayıcısı (T-04): refresh token ile token alır,
 * süresi dolana kadar önbellekte tutar.
 *
 * Resmî doküman (okundu 2026-12-05):
 *   https://www.zoho.com/crm/developer/docs/api/refresh.html
 *   https://www.zoho.com/accounts/protocol/oauth/web-apps/access-token-expiry.html
 *   https://www.zoho.com/crm/developer/docs/api/v8/token-validity.html
 * - ONAYLANDI: POST {accounts}/oauth/v2/token; parametreler client_id,
 *   client_secret, grant_type=refresh_token, refresh_token; gövde
 *   (form) veya sorgu dizesi kabul edilir. Sırlar URL'e değil gövdeye yazılır.
 * - ONAYLANDI: yanıt access_token, expires_in (sn, 3600), api_domain.
 * - ONAYLANDI: refresh token'dan 10 dakikada en çok 10 access token; 15 aktif
 *   token sınırı. Bu yüzden: tek uçuş (single-flight), önbellek, hata sonrası bekleme.
 * - [DOĞRULANACAK] Hata gövdesi biçimi ve HTTP durum kodları dokümanda yok
 *   (yalnızca hata adları: invalid_client, invalid_client_secret, invalid_code).
 *   Bu yüzden hata, durumdan bağımsız olarak gövdedeki `error` alanından okunur.
 * - [DOĞRULANACAK] Yenileme yanıtında yeni refresh_token dönüp dönmediği
 *   belirtilmemiş; dönse de kullanılmaz, yapılandırılan refresh token kalır.
 * - [DOĞRULANACAK] Türkiye veri merkezi hesaplar adresi dokümanda yok;
 *   adres yapılandırmadan gelir (K9).
 *
 * Hata kodları yalnızca "oauth_*" kodudur; sırlar ve token hata/log'a girmez.
 */

/**
 * OAuth/kimlik bilgisi hatası (T-17, T-19/B12): iptal edilmiş refresh token, yanlış secret,
 * hesaplar sunucusuna ulaşılamaması. Bu sağlayıcıdan çıkan her hata budur; çağıran (field-sync)
 * kodun önekine değil sınıfa bakar. Geçici hatanın alt sınıfıdır: diğer çağıranlar için davranış
 * değişmez.
 */
export class ZohoAuthError extends ZohoTransientError {
  override name = "ZohoAuthError";
}

export interface ZohoTokenProvider {
  /**
   * `signal` (ör. iş lease'i) iptal olursa yalnız bu çağıranın beklemesi biter
   * (`ZohoTransientError("aborted")`, kimlik hatası sayılmaz). Ortak (tek uçuş) yenileme isteği
   * iptal edilmez: başka çağıranlar da bekliyor olabilir; kendi zaman aşımıyla sınırlıdır.
   */
  getAccessToken(signal?: AbortSignal): Promise<string>;
  /**
   * Zoho'nun 401 ile reddettiği token'ı bildirir. Önbellekteki token buysa
   * silinir; başka bir çağrı zaten yenilemişse dokunulmaz (gereksiz yenileme yok).
   */
  invalidate(rejectedToken: string): void;
}

export interface ZohoTokenProviderOptions {
  /** Veri merkezine özgü hesaplar adresi, ör. https://accounts.zoho.eu */
  accountsBase: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  timeoutMs?: number;
  /** Token bitişinden bu kadar önce yenilenir. */
  refreshSkewMs?: number;
  /** Başarısız yenilemeden sonra bu süre yeniden istek atılmaz (10 dk / 10 token sınırı). */
  failureCooldownMs?: number;
  /**
   * Token alındıktan bu süre geçmeden 401 ile geçersiz kılma yok sayılır:
   * kalıcı 401'de (yanlış kapsam/api domain) her işte yenileme yapılıp 10 dk / 10
   * token sınırı aşılmasın.
   */
  invalidateMinAgeMs?: number;
  now?: () => Date;
  fetchImpl?: typeof fetch;
}

interface Cached {
  token: string;
  usableUntil: number;
  issuedAt: number;
}

/** Zoho `error` değeri güvenli bir kod ise ("invalid_code"), değilse genel "rejected". */
function oauthErrorCode(body: unknown): string | null {
  const error = (body as { error?: unknown } | null)?.error;
  if (typeof error !== "string") return null;
  return /^[a-z][a-z0-9_]{0,40}$/.test(error) ? `oauth_${error}` : "oauth_rejected";
}

/** Ortak sözü bekler; signal iptal olunca yalnız bu bekleyiş biter. */
function abortable(shared: Promise<string>, signal: AbortSignal): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const onAbort = () => reject(new ZohoTransientError("aborted"));
    signal.addEventListener("abort", onAbort, { once: true });
    shared.then(
      (token) => {
        signal.removeEventListener("abort", onAbort);
        resolve(token);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

export function createZohoTokenProvider(options: ZohoTokenProviderOptions): ZohoTokenProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => new Date());
  const timeoutMs = options.timeoutMs ?? 30_000;
  const skewMs = options.refreshSkewMs ?? 5 * 60_000;
  const cooldownMs = options.failureCooldownMs ?? 30_000;
  const invalidateMinAgeMs = options.invalidateMinAgeMs ?? 60_000;
  const url = `${options.accountsBase.replace(/\/+$/, "")}/oauth/v2/token`;

  let cached: Cached | null = null;
  let inFlight: Promise<string> | null = null;
  let failure: { code: string; until: number } | null = null;

  async function refresh(): Promise<string> {
    let res: Response;
    try {
      res = await fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: options.refreshToken,
          client_id: options.clientId,
          client_secret: options.clientSecret,
        }),
        // Sırlar gövdede: yönlendirme izlenirse başka hosta yeniden gönderilebilir.
        redirect: "manual",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new ZohoAuthError("oauth_network");
    }
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel();
      throw new ZohoAuthError("oauth_redirect_blocked");
    }

    const body: unknown = await res.json().catch(() => null);
    const errorCode = oauthErrorCode(body);
    if (errorCode) throw new ZohoAuthError(errorCode);
    if (!res.ok) throw new ZohoAuthError(`oauth_http_${res.status}`);

    const { access_token: token, expires_in: expiresIn } = (body ?? {}) as {
      access_token?: unknown;
      expires_in?: unknown;
    };
    if (
      typeof token !== "string" ||
      token.length === 0 ||
      typeof expiresIn !== "number" ||
      !Number.isFinite(expiresIn) ||
      expiresIn <= 0
    ) {
      throw new ZohoAuthError("oauth_invalid_response");
    }
    const ttl = expiresIn * 1000;
    const issuedAt = now().getTime();
    cached = { token, issuedAt, usableUntil: issuedAt + Math.max(ttl - skewMs, ttl / 2) };
    return token;
  }

  return {
    async getAccessToken(signal) {
      if (signal?.aborted) throw new ZohoTransientError("aborted");
      const t = now().getTime();
      if (cached && t < cached.usableUntil) return cached.token;
      if (failure && t < failure.until) throw new ZohoAuthError(failure.code);
      inFlight ??= refresh()
        .then(
          (token) => {
            failure = null;
            return token;
          },
          (error: unknown) => {
            const code = error instanceof ZohoTransientError ? error.code : "oauth_unknown";
            failure = { code, until: now().getTime() + cooldownMs };
            throw error instanceof ZohoAuthError ? error : new ZohoAuthError(code);
          },
        )
        .finally(() => {
          inFlight = null;
        });
      return signal ? abortable(inFlight, signal) : inFlight;
    },
    invalidate(rejectedToken) {
      if (
        cached?.token === rejectedToken &&
        now().getTime() - cached.issuedAt >= invalidateMinAgeMs
      ) {
        cached = null;
      }
    },
  };
}
