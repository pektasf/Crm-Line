/*
 * Sandbox için küçük Zoho istemcisi: Leads telefon araması, Lead açma/güncelleme; K40 ile yeni
 * Lead'e ilk mesajların Not'u ve ek dosyası (create-notes.html, upload-attachment.html, okundu
 * 2026-12-11; ADR-018). [DOĞRULANACAK] Note_Title anahtarı (yalnız Deluge örneğinde), Note_Content
 * ve ek dosya boyut sınırı, geçersiz seçim değerinde hata gövdesi (details.api_name).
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
  /** fields: ek alanlar (Company, Lead_Status, dil...). existing: Zoho mükerrer dedi, kayıt eskidir. */
  createLead(input: {
    lastName: string;
    phone: string;
    fields?: Record<string, string>;
  }): Promise<Lead & { existing?: boolean }>;
  /** Lead'e not ekler (POST /Leads/{id}/Notes); not kimliğini döndürür. */
  createNote(leadId: string, note: { title: string; content: string }): Promise<string>;
  /** Lead'e tek dosya yükler (POST /Leads/{id}/Attachments, multipart "file"). */
  uploadAttachment(
    leadId: string,
    file: { name: string; mime: string; data: Buffer },
  ): Promise<string>;
  /** Lead'in verilen alanlarını günceller (docs/api/v8/update-records). */
  updateLead(id: string, fields: Record<string, string>): Promise<void>;
}

/**
 * Deneme hesabı kapısı için Lead varlık okuması (K31, K45). leadOwner'dan ayrıdır: Owner alanı
 * doğrulama koşulu değildir. found: 200 ve data[0].id istenen kimlik; ownerComplete: Owner
 * id/ad/e-posta tam mı (yalnız bilgi). Kayıt yoksa (204) found false. Diğer hatalar ZohoError.
 */
export interface ZohoLeadProbe {
  leadProbe(id: string): Promise<{ found: boolean; ownerComplete: boolean }>;
}

/** Yalnızca güvenli kod taşır; yanıt gövdesi, numara veya token taşımaz. */
export class ZohoError extends Error {
  constructor(
    readonly code: string,
    /** true: istek Zoho'da işlenmiş olabilir. */
    readonly uncertain = false,
    /** HTTP durumu; istek gitmediyse 0. */
    readonly status = 0,
    /** Zoho'nun hatalı dediği alanın API adı (varsa, güvenli biçimde). */
    readonly field: string | null = null,
  ) {
    super(code);
    this.name = "ZohoError";
  }
}

/** Yenileme belirteci: sabit değer (env) veya her çağrıda okunan kaynak (DB, ADR-014). */
export type RefreshTokenSource = string | (() => Promise<string | null>);

export interface ZohoOptions {
  accountsBase: string;
  apiBase: string;
  clientId: string;
  clientSecret: string;
  refreshToken: RefreshTokenSource;
}

/** Belirteçsiz Zoho ayarı: adresler, istemci ve (isteğe bağlı) env belirteci. */
export interface ZohoConfig {
  accountsBase: string;
  apiBase: string;
  clientId: string;
  clientSecret: string;
  /** Geriye uyum: DB'de bağlantı yoksa kullanılır. */
  envRefreshToken: string | null;
}

/** `https`, portsuz, resmî Zoho host'u; aksi hâlde hata (host allowlist). */
function officialUrl(env: NodeJS.ProcessEnv, key: string, host: RegExp): string {
  const parsed = new URL(env[key]?.trim() ?? "");
  if (parsed.protocol !== "https:" || !host.test(parsed.hostname) || parsed.port) {
    throw new Error(`${key} resmî Zoho adresi değil.`);
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
}

const TLD = "(com|eu|in|com\\.au|jp|com\\.cn|sa|ca)";

/** Zoho özelliği kapalıysa (istemci kimliği yok) null; eksik veya yabancı host ise hata. */
export function readZohoConfig(env: NodeJS.ProcessEnv): ZohoConfig | null {
  const get = (k: string) => env[k]?.trim() ?? "";
  if (!get("ZOHO_CLIENT_ID")) return null;
  if (!get("ZOHO_CLIENT_SECRET")) throw new Error("ZOHO_CLIENT_ID/ZOHO_CLIENT_SECRET eksik.");
  return {
    accountsBase: officialUrl(
      env,
      "ZOHO_ACCOUNTS_BASE",
      new RegExp(`^accounts\\.(zoho\\.${TLD}|zohocloud\\.ca)$`),
    ),
    apiBase: officialUrl(
      env,
      "ZOHO_API_BASE",
      new RegExp(`^(www|sandbox|developer)\\.zohoapis\\.${TLD}$`),
    ),
    clientId: get("ZOHO_CLIENT_ID"),
    clientSecret: get("ZOHO_CLIENT_SECRET"),
    envRefreshToken: get("ZOHO_REFRESH_TOKEN") || null,
  };
}

/** Yalnız env belirteci (eski yol): belirteç yoksa null. */
export function readZohoOptions(env: NodeJS.ProcessEnv): ZohoOptions | null {
  if (!env.ZOHO_REFRESH_TOKEN?.trim()) return null;
  if (!env.ZOHO_CLIENT_ID?.trim() || !env.ZOHO_CLIENT_SECRET?.trim()) {
    throw new Error("ZOHO_CLIENT_ID/ZOHO_CLIENT_SECRET eksik.");
  }
  const { envRefreshToken, ...config } = readZohoConfig(env)!;
  return { ...config, refreshToken: envRefreshToken! };
}

const safeCode = (value: unknown): string | null =>
  typeof value === "string" && /^[A-Za-z0-9_]{1,60}$/.test(value) ? value : null;

const apiName = (value: unknown): string | null =>
  typeof value === "string" && /^[A-Za-z][A-Za-z0-9_]{0,99}$/.test(value) ? value : null;

/** 429 ve 5xx, ağ hatası, zaman aşımı: sonra yeniden denenir. */
export function transient(error: unknown): boolean {
  if (!(error instanceof ZohoError)) return true;
  return error.status === 429 || error.status >= 500 || error.code === "TOO_MANY_REQUESTS";
}

/** Not/ek yanıtı: data[0].code SUCCESS ise details.id. */
function created(
  res: Response,
  body: { code?: unknown; data?: Array<{ code?: unknown; details?: { id?: unknown } }> } | null,
): string {
  const row = body?.data?.[0];
  if (row?.code === "SUCCESS" && typeof row.details?.id === "string") return row.details.id;
  const code = safeCode(row?.code) ?? safeCode(body?.code) ?? `http_${res.status}`;
  // 5xx veya okunamayan başarı: Zoho'da oluşmuş olabilir.
  throw new ZohoError(code, res.status >= 500 || row?.code === "SUCCESS", res.status);
}

export function createZohoLeads(
  options: ZohoOptions,
  fetchFn: typeof fetch = fetch,
): ZohoLeads & ZohoLeadProbe {
  let cached: { token: string; until: number; source: string } | null = null;
  let blockedUntil = 0;
  let blockedSource = "";

  async function accessToken(): Promise<string> {
    const source =
      typeof options.refreshToken === "string"
        ? options.refreshToken
        : await options.refreshToken();
    if (!source) throw new ZohoError("not_connected");
    // Bağlantı değiştiyse (başka hesap) eski erişim belirteci kullanılmaz.
    if (cached && cached.source !== source) cached = null;
    if (cached && Date.now() < cached.until) return cached.token;
    // 10 dakikada en çok 10 token: hata sonrası 2 dakika beklenir.
    if (Date.now() < blockedUntil && blockedSource === source)
      throw new ZohoError("oauth_cooldown");
    const res = await fetchFn(`${options.accountsBase}/oauth/v2/token`, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: source,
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
      blockedSource = source;
      throw new ZohoError(`oauth_${safeCode(body?.error) ?? res.status}`);
    }
    const ttl = typeof body.expires_in === "number" ? body.expires_in : 3600;
    cached = { token: body.access_token, until: Date.now() + (ttl - 300) * 1000, source };
    return cached.token;
  }

  async function call(path: string, init: RequestInit = {}) {
    const res = await fetchFn(`${options.apiBase}${path}`, {
      ...init,
      headers: {
        Authorization: `Zoho-oauthtoken ${await accessToken()}`,
        // Çok parçalı gövdede (FormData) sınır bilgisini fetch kendisi yazar.
        ...(typeof init.body === "string" ? { "Content-Type": "application/json" } : {}),
      },
      redirect: "error",
      signal: AbortSignal.timeout(init.body instanceof FormData ? 60_000 : 15_000),
    });
    if (res.status === 401) cached = null;
    const body = (res.status === 204 ? null : await res.json().catch(() => null)) as {
      code?: unknown;
      data?: Array<
        Record<string, unknown> & { code?: unknown; details?: { id?: unknown; api_name?: unknown } }
      >;
    } | null;
    return { res, body };
  }

  return {
    async searchByPhone(phone) {
      const { res, body } = await call(`/Leads/search?phone=${encodeURIComponent(phone)}`);
      if (res.status === 204) return [];
      if (!res.ok || !Array.isArray(body?.data)) {
        throw new ZohoError(safeCode(body?.code) ?? `http_${res.status}`, false, res.status);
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
        throw new ZohoError(safeCode(body?.code) ?? `http_${res.status}`, false, res.status);
      }
      const owner = body.data[0]?.Owner as Partial<Owner> | undefined;
      return owner?.id && owner.name && owner.email
        ? { id: String(owner.id), name: String(owner.name), email: String(owner.email) }
        : null;
    },

    async leadProbe(id) {
      const { res, body } = await call(`/Leads/${encodeURIComponent(id)}`);
      if (res.status === 204) return { found: false, ownerComplete: false };
      if (!res.ok || !Array.isArray(body?.data)) {
        throw new ZohoError(safeCode(body?.code) ?? `http_${res.status}`, false, res.status);
      }
      const row = body.data[0] as { id?: unknown; Owner?: Partial<Owner> } | undefined;
      const found = row?.id !== undefined && String(row.id) === id;
      const owner = row?.Owner;
      return { found, ownerComplete: !!(owner?.id && owner.name && owner.email) };
    },

    async updateLead(id, fields) {
      const { res, body } = await call(`/Leads/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({ data: [{ ...fields, id }] }),
      });
      const code = body?.data?.[0]?.code;
      if (code !== "SUCCESS") {
        throw new ZohoError(
          safeCode(code) ?? safeCode(body?.code) ?? `http_${res.status}`,
          false,
          res.status,
        );
      }
    },

    async createLead({ lastName, phone, fields = {} }) {
      const { res, body } = await call("/Leads", {
        method: "POST",
        // Sabit alanlar ek alanların üzerine yazılır.
        body: JSON.stringify({ data: [{ ...fields, Last_Name: lastName, Phone: phone }] }),
      });
      const row = body?.data?.[0];
      const id = row?.details?.id;
      const code = safeCode(row?.code) ?? safeCode(body?.code);
      // Zoho mükerrer derse var olan kaydın kimliği döner; ona bağlanılır (K19).
      if (typeof id === "string" && row?.code === "SUCCESS") return { id, name: lastName };
      if (typeof id === "string" && row?.code === "DUPLICATE_DATA") {
        return { id, name: lastName, existing: true };
      }
      // 5xx veya okunamayan yanıt: kayıt açılmış olabilir.
      const uncertain = res.status >= 500 || !code || code === "SUCCESS";
      throw new ZohoError(
        code ?? `http_${res.status}`,
        uncertain,
        res.status,
        apiName(row?.details?.api_name),
      );
    },

    async createNote(leadId, { title, content }) {
      const { res, body } = await call(`/Leads/${encodeURIComponent(leadId)}/Notes`, {
        method: "POST",
        body: JSON.stringify({
          data: [
            {
              Note_Title: title,
              Note_Content: content,
              Parent_Id: { module: { api_name: "Leads" }, id: leadId },
            },
          ],
        }),
      });
      return created(res, body);
    },

    async uploadAttachment(leadId, { name, mime, data }) {
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(data)], { type: mime }), name);
      const { res, body } = await call(`/Leads/${encodeURIComponent(leadId)}/Attachments`, {
        method: "POST",
        body: form,
      });
      return created(res, body);
    },
  };
}
