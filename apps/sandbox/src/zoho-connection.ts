/*
 * ADR-014: uygulama içinden Zoho OAuth bağlantısı (yetkilendirme kodu akışı).
 * Zoho uç noktaları ve kapsamları [DOĞRULANACAK]: docs/dogrulama/ altında resmî kaynakla
 * doğrulanana kadar varsayımdır. Belirteç hiçbir yanıta, loga veya hata mesajına girmez.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

import { decryptContent, encryptContent } from "./crypto.js";
import type { ZohoConfig } from "./zoho.js";
import type { ZohoConnectionStore } from "./zoho-connection-store.js";
import type { ZohoStatusView } from "./api-types.js";

export const CALLBACK_PATH = "/api/zoho/callback";
/** [DOĞRULANACAK] kapsam adları ve virgülle ayırma (Zoho scopes belgesi). */
export const SCOPES = [
  "ZohoCRM.modules.ALL",
  "ZohoCRM.users.READ",
  "ZohoCRM.settings.fields.READ",
] as const;
export const STATE_TTL_SECONDS = 600;
const STATE_SHAPE = /^[A-Za-z0-9_-]{43}$/;
const CODE_SHAPE = /^[A-Za-z0-9._~-]{1,512}$/;
const TOKEN_CACHE_MS = 5_000;

/** Yönlendirmede dönen sabit neden kodları; arayüz bunları Türkçe açıklar. */
export const FAILURE_REASONS = [
  "gecersiz_istek",
  "state_gecersiz",
  "yetki_yok",
  "reddedildi",
  "kod_yok",
  "degisim_basarisiz",
  "refresh_yok",
] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];

export type CompleteResult = { ok: true } | { ok: false; reason: FailureReason };

export interface ZohoConnection {
  status(): Promise<ZohoStatusView>;
  /** Yetkilendirme adresi ve tarayıcıya bağlanacak state değeri. */
  connect(userId: string): Promise<{ url: string; state: string }>;
  complete(input: {
    state: unknown;
    /** SameSite=Lax çerezindeki state (tarayıcı bağı). */
    cookieState: string | null;
    code: unknown;
    error: unknown;
  }): Promise<CompleteResult>;
  disconnect(userId: string): Promise<{ removed: boolean; revoked: boolean }>;
  /** DB'deki bağlantı, yoksa env belirteci; ikisi de yoksa null. */
  refreshToken(): Promise<string | null>;
  /** Zoho çağrısı yetki hatasıyla düştü: son hata kaydedilir (belirteçsiz kod). */
  noteFailure(code: string): Promise<void>;
  /** Son bilinen bağlılık (eşzamanlı okuma için). */
  isConnected(): boolean;
}

export interface ZohoConnectionDeps {
  config: ZohoConfig;
  redirectUri: string;
  store: ZohoConnectionStore;
  key: Buffer;
  fetchFn?: typeof fetch;
  audit: (userId: string, action: string) => Promise<void>;
  /** Bağlantı değişti (bağlanma/kesme): deneme hesabı doğrulaması sıfırlanır. */
  onChange?: () => void;
  logError: (context: string, code: string) => void;
}

/**
 * ZOHO_REDIRECT_URI (varsayılan: yerel adres). Yol sabit callback olmalı; düz http yalnız
 * döngü adresinde (127.0.0.1/localhost) kabul edilir. Zoho API Console'daki kayıtla aynı olmalı.
 */
export function readRedirectUri(env: NodeJS.ProcessEnv, port: number): string {
  const raw = env.ZOHO_REDIRECT_URI?.trim() || `http://127.0.0.1:${port}${CALLBACK_PATH}`;
  const url = new URL(raw);
  const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  if (
    url.pathname !== CALLBACK_PATH ||
    url.search ||
    url.hash ||
    url.username ||
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback))
  ) {
    throw new Error("ZOHO_REDIRECT_URI geçersiz (yol /api/zoho/callback, https veya yerel http).");
  }
  return url.toString();
}

const sha256 = (v: string) => createHash("sha256").update(v).digest();
const sameValue = (a: string, b: string) => timingSafeEqual(sha256(a), sha256(b));
const safeCode = (value: unknown): string | null =>
  typeof value === "string" && /^[A-Za-z0-9_]{1,60}$/.test(value) ? value : null;
const errName = (e: unknown) => (e instanceof Error ? e.name : typeof e);

export function createZohoConnection(deps: ZohoConnectionDeps): ZohoConnection {
  const { config, store } = deps;
  const fetchFn = deps.fetchFn ?? fetch;
  let cache: { value: string | null; source: "db" | "env" | null; until: number } | null = null;
  let connected = config.envRefreshToken !== null;
  let lastNoted = "";

  const changed = () => {
    cache = null;
    lastNoted = "";
    deps.onChange?.();
  };

  async function load(): Promise<{ value: string | null; source: "db" | "env" | null }> {
    if (cache && Date.now() < cache.until) return cache;
    let value: string | null = null;
    let source: "db" | "env" | null = null;
    try {
      const row = await store.get();
      if (row) {
        value = decryptContent(row.refreshTokenEnc, deps.key);
        source = "db";
      }
    } catch (e) {
      // Okunamayan kayıt (anahtar değişmiş vb.): env'ye düşülür, neden loglanır.
      deps.logError("zoho-baglanti", errName(e));
    }
    if (!value && config.envRefreshToken) {
      value = config.envRefreshToken;
      source = "env";
    }
    connected = value !== null;
    cache = { value, source, until: Date.now() + TOKEN_CACHE_MS };
    return cache;
  }

  /** Zoho yanıtından yalnız güvenli kod alınır. */
  async function tokenCall(
    path: string,
    body: URLSearchParams,
  ): Promise<{ ok: boolean; json: Record<string, unknown> | null }> {
    const res = await fetchFn(`${config.accountsBase}${path}`, {
      method: "POST",
      body,
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { ok: res.ok, json };
  }

  return {
    isConnected: () => connected,

    async refreshToken() {
      return (await load()).value;
    },

    async status() {
      const row = await store.get().catch(() => null);
      const { source } = await load();
      const host = new URL(config.accountsBase).hostname;
      return {
        configured: true,
        connected: source !== null,
        source,
        dataCenter: host.replace(/^accounts\./, ""),
        accountsHost: host,
        apiHost: new URL(config.apiBase).hostname,
        connectedAt: source === "db" && row ? row.connectedAt.toISOString() : null,
        connectedBy: source === "db" ? (row?.connectedByName ?? null) : null,
        lastError: row?.lastError ?? null,
        lastErrorAt: row?.lastErrorAt?.toISOString() ?? null,
      };
    },

    async connect(userId) {
      const state = randomBytes(32).toString("base64url");
      await store.createState(sha256(state).toString("hex"), userId, STATE_TTL_SECONDS);
      const url = new URL(`${config.accountsBase}/oauth/v2/auth`);
      url.search = new URLSearchParams({
        scope: SCOPES.join(","),
        client_id: config.clientId,
        response_type: "code",
        access_type: "offline",
        prompt: "consent",
        redirect_uri: deps.redirectUri,
        state,
      }).toString();
      await deps.audit(userId, "zoho.connect_start");
      return { url: url.toString(), state };
    },

    async complete({ state, cookieState, code, error }) {
      if (typeof state !== "string" || !STATE_SHAPE.test(state)) {
        return { ok: false, reason: "gecersiz_istek" };
      }
      // Tarayıcı bağı: state'i başlatan tarayıcı dışında kullanılamaz (CSRF).
      if (!cookieState || !sameValue(cookieState, state)) {
        return { ok: false, reason: "state_gecersiz" };
      }
      // Hangi sonuçla dönerse dönsün state tek kullanımlıktır.
      const userId = await store.consumeState(sha256(state).toString("hex"));
      if (!userId) return { ok: false, reason: "state_gecersiz" };
      if (!(await store.isAdmin(userId))) return { ok: false, reason: "yetki_yok" };

      const fail = async (reason: FailureReason, detail: string): Promise<CompleteResult> => {
        // Yan etki hataları sonucu değiştirmez ama sessiz kalmaz: yalnız hata adı loglanır.
        await store
          .setError(detail)
          .catch((e: unknown) => deps.logError("zoho-hata-kaydi", errName(e)));
        await deps
          .audit(userId, "zoho.connect_failed")
          .catch((e: unknown) => deps.logError("zoho-audit", errName(e)));
        return { ok: false, reason };
      };
      if (typeof error === "string" && error) return fail("reddedildi", "access_denied");
      if (typeof code !== "string" || !CODE_SHAPE.test(code)) return fail("kod_yok", "no_code");

      let exchanged;
      try {
        exchanged = await tokenCall(
          "/oauth/v2/token",
          new URLSearchParams({
            grant_type: "authorization_code",
            client_id: config.clientId,
            client_secret: config.clientSecret,
            redirect_uri: deps.redirectUri,
            code,
          }),
        );
      } catch (e) {
        deps.logError("zoho-baglan", errName(e));
        return fail("degisim_basarisiz", "exchange_network");
      }
      const refresh = exchanged.json?.refresh_token;
      if (!exchanged.ok || typeof exchanged.json?.access_token !== "string") {
        const detail = `exchange_${safeCode(exchanged.json?.error) ?? "failed"}`;
        deps.logError("zoho-baglan", detail);
        return fail("degisim_basarisiz", detail);
      }
      if (typeof refresh !== "string" || !refresh) return fail("refresh_yok", "no_refresh_token");

      await store.save({
        refreshTokenEnc: encryptContent(refresh, deps.key),
        accountsBase: config.accountsBase,
        apiBase: config.apiBase,
        scopes: SCOPES.join(","),
        connectedBy: userId,
      });
      changed();
      connected = true;
      await deps.audit(userId, "zoho.connect");
      return { ok: true };
    },

    async disconnect(userId) {
      const row = await store.get();
      let revoked = false;
      if (row) {
        try {
          const token = decryptContent(row.refreshTokenEnc, deps.key);
          // [DOĞRULANACAK] iptal ucu: POST /oauth/v2/token/revoke?token=...
          const result = await tokenCall(
            `/oauth/v2/token/revoke?${new URLSearchParams({ token })}`,
            new URLSearchParams(),
          );
          revoked = result.ok;
          if (!result.ok) deps.logError("zoho-iptal", safeCode(result.json?.error) ?? "failed");
        } catch (e) {
          // Zoho'da iptal edilemese de yerel kayıt silinir.
          deps.logError("zoho-iptal", errName(e));
        }
      }
      const removed = await store.remove();
      changed();
      connected = config.envRefreshToken !== null;
      if (removed) await deps.audit(userId, "zoho.disconnect");
      return { removed, revoked };
    },

    async noteFailure(code) {
      if (!/^oauth_(?!cooldown)[A-Za-z0-9_]{1,60}$/.test(code) || code === lastNoted) return;
      lastNoted = code;
      await store.setError(code).catch(() => undefined);
    },
  };
}
