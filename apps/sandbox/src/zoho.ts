/*
 * Sandbox için küçük Zoho istemcisi: yalnızca Leads telefon araması ve Lead açma.
 * Kaynak (okundu 2026-12-08): zoho.com/crm/developer/docs/api/v8/search-records.html,
 * insert-records.html, scopes.html. Kapsam: ZohoCRM.modules.leads.READ + .CREATE,
 * ZohoSearch.securesearch.READ. [DOĞRULANACAK] boş sonucun HTTP kodu (204 varsayıldı).
 */

export interface Lead {
  id: string;
  name: string;
  /** Aramada dönen telefon alanları (Phone, Mobile). */
  phones?: string[];
}

export interface Owner {
  id: string;
  name: string;
  email: string;
}

export interface ZohoLeads {
  /** Lead sahibi (docs/api/v8/get-records); kayıt yoksa null. */
  leadOwner(id: string): Promise<Owner | null>;
  searchByPhone(phone: string): Promise<Lead[]>;
  createLead(input: { lastName: string; phone: string }): Promise<Lead>;
  /** Lead'in verilen alanlarını günceller (docs/api/v8/update-records). */
  updateLead(id: string, fields: Record<string, string>): Promise<void>;
}

/** Yalnızca güvenli kod taşır; yanıt gövdesi, numara veya token taşımaz. */
export class ZohoError extends Error {
  constructor(
    readonly code: string,
    /** true: istek Zoho'da işlenmiş olabilir. */
    readonly uncertain = false,
  ) {
    super(code);
    this.name = "ZohoError";
  }
}

export interface ZohoOptions {
  accountsBase: string;
  apiBase: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

/** Zoho değişkenleri yoksa null (özellik kapalı); eksik veya yabancı host ise hata. */
export function readZohoOptions(env: NodeJS.ProcessEnv): ZohoOptions | null {
  const get = (k: string) => env[k]?.trim() ?? "";
  if (!get("ZOHO_REFRESH_TOKEN")) return null;
  const url = (key: string, host: RegExp) => {
    const parsed = new URL(get(key));
    if (parsed.protocol !== "https:" || !host.test(parsed.hostname) || parsed.port) {
      throw new Error(`${key} resmî Zoho adresi değil.`);
    }
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  };
  const tld = "(com|eu|in|com\\.au|jp|com\\.cn|sa|ca)";
  if (!get("ZOHO_CLIENT_ID") || !get("ZOHO_CLIENT_SECRET")) {
    throw new Error("ZOHO_CLIENT_ID/ZOHO_CLIENT_SECRET eksik.");
  }
  return {
    accountsBase: url(
      "ZOHO_ACCOUNTS_BASE",
      new RegExp(`^accounts\\.(zoho\\.${tld}|zohocloud\\.ca)$`),
    ),
    apiBase: url("ZOHO_API_BASE", new RegExp(`^(www|sandbox|developer)\\.zohoapis\\.${tld}$`)),
    clientId: get("ZOHO_CLIENT_ID"),
    clientSecret: get("ZOHO_CLIENT_SECRET"),
    refreshToken: get("ZOHO_REFRESH_TOKEN"),
  };
}

const safeCode = (value: unknown): string | null =>
  typeof value === "string" && /^[A-Za-z0-9_]{1,60}$/.test(value) ? value : null;

export function createZohoLeads(options: ZohoOptions, fetchFn: typeof fetch = fetch): ZohoLeads {
  let cached: { token: string; until: number } | null = null;
  let blockedUntil = 0;

  async function accessToken(): Promise<string> {
    if (cached && Date.now() < cached.until) return cached.token;
    // 10 dakikada en çok 10 token: hata sonrası 2 dakika beklenir.
    if (Date.now() < blockedUntil) throw new ZohoError("oauth_cooldown");
    const res = await fetchFn(`${options.accountsBase}/oauth/v2/token`, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: options.refreshToken,
        client_id: options.clientId,
        client_secret: options.clientSecret,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => null)) as {
      access_token?: unknown;
      expires_in?: unknown;
      error?: unknown;
    } | null;
    if (typeof body?.access_token !== "string") {
      blockedUntil = Date.now() + 120_000;
      throw new ZohoError(`oauth_${safeCode(body?.error) ?? res.status}`);
    }
    const ttl = typeof body.expires_in === "number" ? body.expires_in : 3600;
    cached = { token: body.access_token, until: Date.now() + (ttl - 300) * 1000 };
    return cached.token;
  }

  async function call(path: string, init: RequestInit = {}) {
    const res = await fetchFn(`${options.apiBase}${path}`, {
      ...init,
      headers: {
        Authorization: `Zoho-oauthtoken ${await accessToken()}`,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
      },
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 401) cached = null;
    const body = (res.status === 204 ? null : await res.json().catch(() => null)) as {
      code?: unknown;
      data?: Array<Record<string, unknown> & { code?: unknown; details?: { id?: unknown } }>;
    } | null;
    return { res, body };
  }

  return {
    async searchByPhone(phone) {
      const { res, body } = await call(`/Leads/search?phone=${encodeURIComponent(phone)}`);
      if (res.status === 204) return [];
      if (!res.ok || !Array.isArray(body?.data)) {
        throw new ZohoError(safeCode(body?.code) ?? `http_${res.status}`);
      }
      return body.data.map((r) => ({
        id: String(r.id),
        name: String(r.Full_Name ?? r.Last_Name ?? r.id),
        phones: [r.Phone, r.Mobile].filter((v): v is string => typeof v === "string"),
      }));
    },

    async leadOwner(id) {
      const { res, body } = await call(`/Leads/${encodeURIComponent(id)}`);
      if (res.status === 204) return null;
      if (!res.ok || !Array.isArray(body?.data)) {
        throw new ZohoError(safeCode(body?.code) ?? `http_${res.status}`);
      }
      const owner = body.data[0]?.Owner as Partial<Owner> | undefined;
      return owner?.id && owner.name && owner.email
        ? { id: String(owner.id), name: String(owner.name), email: String(owner.email) }
        : null;
    },

    async updateLead(id, fields) {
      const { res, body } = await call(`/Leads/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({ data: [{ ...fields, id }] }),
      });
      const code = body?.data?.[0]?.code;
      if (code !== "SUCCESS") {
        throw new ZohoError(safeCode(code) ?? safeCode(body?.code) ?? `http_${res.status}`);
      }
    },

    async createLead({ lastName, phone }) {
      const { res, body } = await call("/Leads", {
        method: "POST",
        body: JSON.stringify({ data: [{ Last_Name: lastName, Phone: phone }] }),
      });
      const row = body?.data?.[0];
      const id = row?.details?.id;
      const code = safeCode(row?.code) ?? safeCode(body?.code);
      // Zoho mükerrer derse var olan kaydın kimliği döner; ona bağlanılır (K19).
      if (typeof id === "string" && (row?.code === "SUCCESS" || row?.code === "DUPLICATE_DATA")) {
        return { id, name: lastName };
      }
      // 5xx veya okunamayan yanıt: kayıt açılmış olabilir.
      const uncertain = res.status >= 500 || !code || code === "SUCCESS";
      throw new ZohoError(code ?? `http_${res.status}`, uncertain);
    },
  };
}
