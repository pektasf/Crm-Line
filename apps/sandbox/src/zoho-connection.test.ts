import { randomBytes } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { decryptContent } from "./crypto.js";
import { createZohoLeads, readZohoConfig } from "./zoho.js";
import {
  createZohoConnection,
  readRedirectUri,
  SCOPES,
  STATE_TTL_SECONDS,
} from "./zoho-connection.js";
import { fakeConnectionStore } from "./zoho-fakes.js";

const key = randomBytes(32);
const REDIRECT = "http://127.0.0.1:3100/api/zoho/callback";
const SECRET_REFRESH = "sahte-yenileme-belirteci";
const env = {
  ZOHO_CLIENT_ID: "sahte-istemci",
  ZOHO_CLIENT_SECRET: "sahte-sir",
  ZOHO_ACCOUNTS_BASE: "https://accounts.zoho.eu",
  ZOHO_API_BASE: "https://www.zohoapis.eu/crm/v8",
};

type Handler = (url: string, init?: RequestInit) => { status?: number; body: unknown };

function setup(options: { envToken?: string; handler?: Handler; admins?: string[] } = {}) {
  const config = readZohoConfig({
    ...env,
    ...(options.envToken ? { ZOHO_REFRESH_TOKEN: options.envToken } : {}),
  })!;
  const fake = fakeConnectionStore(options.admins);
  const calls: Array<{ url: string; body: string }> = [];
  const fetchFn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: String(init?.body ?? "") });
    const out = options.handler?.(String(url), init) ?? { body: {} };
    return new Response(JSON.stringify(out.body), { status: out.status ?? 200 });
  }) as unknown as typeof fetch;
  const audit = vi.fn(async () => {});
  const onChange = vi.fn();
  const logError = vi.fn();
  const zoho = createZohoConnection({
    config,
    redirectUri: REDIRECT,
    store: fake.store,
    key,
    fetchFn,
    audit,
    onChange,
    logError,
  });
  return { zoho, fake, calls, audit, onChange, logError, config };
}

const exchangeOk: Handler = () => ({
  body: { access_token: "sahte-erisim", refresh_token: SECRET_REFRESH, expires_in: 3600 },
});

describe("Zoho ayarı", () => {
  it("istemci kimliği yoksa kapalı; belirteç env'den isteğe bağlı", () => {
    expect(readZohoConfig({})).toBeNull();
    expect(readZohoConfig(env)!.envRefreshToken).toBeNull();
    expect(readZohoConfig({ ...env, ZOHO_REFRESH_TOKEN: "x" })!.envRefreshToken).toBe("x");
  });

  it("yabancı host ve eksik sırrı reddeder", () => {
    expect(() => readZohoConfig({ ...env, ZOHO_ACCOUNTS_BASE: "https://kotu.example" })).toThrow();
    expect(() =>
      readZohoConfig({ ...env, ZOHO_API_BASE: "https://www.zohoapis.eu.kotu.io" }),
    ).toThrow();
    expect(() => readZohoConfig({ ...env, ZOHO_CLIENT_SECRET: "" })).toThrow();
  });

  it("yönlendirme adresi: varsayılan yerel; yol sabit, uzak http yok", () => {
    expect(readRedirectUri({}, 3100)).toBe(REDIRECT);
    expect(
      readRedirectUri({ ZOHO_REDIRECT_URI: "https://izgi.example/api/zoho/callback" }, 3100),
    ).toBe("https://izgi.example/api/zoho/callback");
    for (const bad of [
      "http://izgi.example/api/zoho/callback",
      "http://127.0.0.1:3100/baska",
      "http://127.0.0.1:3100/api/zoho/callback?x=1",
    ]) {
      expect(() => readRedirectUri({ ZOHO_REDIRECT_URI: bad }, 3100)).toThrow();
    }
  });
});

describe("connect", () => {
  it("Zoho yetkilendirme adresini kurar; state yalnız özet olarak saklanır", async () => {
    const { zoho, fake, audit } = setup();
    const { url, state } = await zoho.connect("yonetici");
    const parsed = new URL(url);
    expect(`${parsed.origin}${parsed.pathname}`).toBe("https://accounts.zoho.eu/oauth/v2/auth");
    expect(Object.fromEntries(parsed.searchParams)).toEqual({
      scope: SCOPES.join(","),
      client_id: "sahte-istemci",
      response_type: "code",
      access_type: "offline",
      prompt: "consent",
      redirect_uri: REDIRECT,
      state,
    });
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect([...fake.states.keys()]).toHaveLength(1);
    expect(fake.states.has(state)).toBe(false);
    expect(url).not.toContain("sahte-sir");
    expect(audit).toHaveBeenCalledWith("yonetici", "zoho.connect_start");
  });

  it("her çağrıda farklı state üretir", async () => {
    const { zoho } = setup();
    const a = await zoho.connect("yonetici");
    const b = await zoho.connect("yonetici");
    expect(a.state).not.toBe(b.state);
  });
});

describe("callback (complete)", () => {
  it("kodu belirteçle değiştirir, yenileme belirtecini şifreli yazar", async () => {
    const { zoho, fake, calls, audit, onChange } = setup({ handler: exchangeOk });
    const { state } = await zoho.connect("yonetici");
    const result = await zoho.complete({
      state,
      cookieState: state,
      code: "sahte-kod",
      error: null,
    });
    expect(result).toEqual({ ok: true });

    expect(calls[0]!.url).toBe("https://accounts.zoho.eu/oauth/v2/token");
    const form = new URLSearchParams(calls[0]!.body);
    expect(form.get("grant_type")).toBe("authorization_code");
    expect(form.get("code")).toBe("sahte-kod");
    expect(form.get("redirect_uri")).toBe(REDIRECT);

    const row = fake.row()!;
    expect(row.refreshTokenEnc).not.toContain(SECRET_REFRESH);
    expect(decryptContent(row.refreshTokenEnc, key)).toBe(SECRET_REFRESH);
    expect(row).toMatchObject({
      accountsBase: "https://accounts.zoho.eu",
      apiBase: "https://www.zohoapis.eu/crm/v8",
      scopes: SCOPES.join(","),
      connectedBy: "yonetici",
    });
    expect(audit).toHaveBeenCalledWith("yonetici", "zoho.connect");
    expect(onChange).toHaveBeenCalledOnce();
    expect(await zoho.refreshToken()).toBe(SECRET_REFRESH);
    expect(zoho.isConnected()).toBe(true);
  });

  it("state tek kullanımlıktır: ikinci kullanım reddedilir", async () => {
    const { zoho, calls } = setup({ handler: exchangeOk });
    const { state } = await zoho.connect("yonetici");
    expect((await zoho.complete({ state, cookieState: state, code: "k", error: null })).ok).toBe(
      true,
    );
    const again = await zoho.complete({ state, cookieState: state, code: "k", error: null });
    expect(again).toEqual({ ok: false, reason: "state_gecersiz" });
    expect(calls).toHaveLength(1);
  });

  it("10 dakikadan sonra state geçersizdir", async () => {
    const { zoho, fake, calls } = setup({ handler: exchangeOk });
    const { state } = await zoho.connect("yonetici");
    fake.advance(STATE_TTL_SECONDS * 1000);
    expect(await zoho.complete({ state, cookieState: state, code: "k", error: null })).toEqual({
      ok: false,
      reason: "state_gecersiz",
    });
    expect(calls).toHaveLength(0);
  });

  it("tarayıcı çerezi yok veya farklıysa reddeder (CSRF); state tüketilmez", async () => {
    const { zoho, calls } = setup({ handler: exchangeOk });
    const { state } = await zoho.connect("yonetici");
    const other = await zoho.connect("yonetici");
    for (const cookieState of [null, other.state]) {
      expect(await zoho.complete({ state, cookieState, code: "k", error: null })).toEqual({
        ok: false,
        reason: "state_gecersiz",
      });
    }
    expect(calls).toHaveLength(0);
    // Gerçek sahip hâlâ tamamlayabilir.
    expect((await zoho.complete({ state, cookieState: state, code: "k", error: null })).ok).toBe(
      true,
    );
  });

  it("bilinmeyen state ve biçimsiz değerleri reddeder", async () => {
    const { zoho, calls } = setup({ handler: exchangeOk });
    const fake = "A".repeat(43);
    expect(await zoho.complete({ state: fake, cookieState: fake, code: "k", error: null })).toEqual(
      {
        ok: false,
        reason: "state_gecersiz",
      },
    );
    for (const state of [undefined, "kisa", ["a", "b"], 42]) {
      expect(await zoho.complete({ state, cookieState: "x", code: "k", error: null })).toEqual({
        ok: false,
        reason: "gecersiz_istek",
      });
    }
    expect(calls).toHaveLength(0);
  });

  it("yönetici olmayan veya artık yetkisiz kullanıcıda bağlamaz", async () => {
    const { zoho, fake, calls } = setup({ handler: exchangeOk, admins: [] });
    const { state } = await zoho.connect("danisman");
    expect(await zoho.complete({ state, cookieState: state, code: "k", error: null })).toEqual({
      ok: false,
      reason: "yetki_yok",
    });
    expect(calls).toHaveLength(0);
    expect(fake.row()).toBeNull();
  });

  it("kullanıcı reddederse (error=access_denied) değişim yapılmaz", async () => {
    const { zoho, calls, audit } = setup({ handler: exchangeOk });
    const { state } = await zoho.connect("yonetici");
    expect(
      await zoho.complete({ state, cookieState: state, code: null, error: "access_denied" }),
    ).toEqual({ ok: false, reason: "reddedildi" });
    expect(calls).toHaveLength(0);
    expect(audit).toHaveBeenCalledWith("yonetici", "zoho.connect_failed");
  });

  it("başarısızlık audit'i yazılamazsa sonuç değişmez ama hata loglanır", async () => {
    const { zoho, audit, logError } = setup({ handler: exchangeOk });
    const { state } = await zoho.connect("yonetici");
    audit.mockRejectedValueOnce(new TypeError("sahte audit hatasi"));
    expect(
      await zoho.complete({ state, cookieState: state, code: null, error: "access_denied" }),
    ).toEqual({ ok: false, reason: "reddedildi" });
    expect(logError).toHaveBeenCalledWith("zoho-audit", "TypeError");
    // Hata ayrıntısı (mesaj) loglanmaz: yalnız hata adı.
    expect(JSON.stringify(logError.mock.calls)).not.toContain("sahte audit hatasi");
  });

  it("kod yoksa veya biçimsizse reddeder", async () => {
    const { zoho, calls } = setup({ handler: exchangeOk });
    for (const code of [undefined, "", "a b", "x".repeat(600)]) {
      const { state } = await zoho.connect("yonetici");
      expect(await zoho.complete({ state, cookieState: state, code, error: null })).toEqual({
        ok: false,
        reason: "kod_yok",
      });
    }
    expect(calls).toHaveLength(0);
  });

  it("değişim hatasında bağlantı yazılmaz; log yalnız güvenli kod taşır", async () => {
    const { zoho, fake, logError } = setup({
      handler: () => ({ status: 400, body: { error: "invalid_code", access_token: "sizmasin" } }),
    });
    const { state } = await zoho.connect("yonetici");
    expect(await zoho.complete({ state, cookieState: state, code: "k", error: null })).toEqual({
      ok: false,
      reason: "degisim_basarisiz",
    });
    expect(fake.row()).toBeNull();
    expect(logError).toHaveBeenCalledWith("zoho-baglan", "exchange_invalid_code");
    expect(JSON.stringify(logError.mock.calls)).not.toContain("sizmasin");
  });

  it("ağ hatasında bağlanmaz; hata nesnesi (adres/sır) loga girmez", async () => {
    const config = readZohoConfig(env)!;
    const fake = fakeConnectionStore();
    const logError = vi.fn();
    const zoho = createZohoConnection({
      config,
      redirectUri: REDIRECT,
      store: fake.store,
      key,
      fetchFn: (async () => {
        throw new TypeError("fetch failed https://accounts.zoho.eu client_secret=sahte-sir");
      }) as typeof fetch,
      audit: async () => {},
      logError,
    });
    const { state } = await zoho.connect("yonetici");
    expect((await zoho.complete({ state, cookieState: state, code: "k", error: null })).ok).toBe(
      false,
    );
    expect(logError).toHaveBeenCalledWith("zoho-baglan", "TypeError");
  });

  it("yenileme belirteci dönmezse (refresh_token yok) bağlamaz", async () => {
    const { zoho, fake } = setup({ handler: () => ({ body: { access_token: "a" } }) });
    const { state } = await zoho.connect("yonetici");
    expect(await zoho.complete({ state, cookieState: state, code: "k", error: null })).toEqual({
      ok: false,
      reason: "refresh_yok",
    });
    expect(fake.row()).toBeNull();
  });
});

describe("belirteç kaynağı ve durum", () => {
  it("DB bağlantısı env belirtecinden önceliklidir; yoksa env'e düşer", async () => {
    const { zoho } = setup({ envToken: "env-belirteci", handler: exchangeOk });
    expect(await zoho.refreshToken()).toBe("env-belirteci");
    expect((await zoho.status()).source).toBe("env");
    const { state } = await zoho.connect("yonetici");
    await zoho.complete({ state, cookieState: state, code: "k", error: null });
    expect(await zoho.refreshToken()).toBe(SECRET_REFRESH);
    expect((await zoho.status()).source).toBe("db");
  });

  it("hiç bağlantı yoksa null ve bağlı değil", async () => {
    const { zoho } = setup();
    expect(await zoho.refreshToken()).toBeNull();
    expect(zoho.isConnected()).toBe(false);
    expect(await zoho.status()).toMatchObject({ configured: true, connected: false, source: null });
  });

  it("durum belirteç taşımaz", async () => {
    const { zoho } = setup({ handler: exchangeOk });
    const { state } = await zoho.connect("yonetici");
    await zoho.complete({ state, cookieState: state, code: "k", error: null });
    const status = await zoho.status();
    expect(status).toMatchObject({
      connected: true,
      source: "db",
      dataCenter: "zoho.eu",
      accountsHost: "accounts.zoho.eu",
      connectedBy: "Sahte Yönetici",
      connectedAt: "2026-01-01T00:00:00.000Z",
      lastError: null,
    });
    const text = JSON.stringify(status);
    expect(text).not.toContain(SECRET_REFRESH);
    expect(text).not.toContain("sahte-erisim");
    expect(text).not.toContain("sahte-sir");
  });

  it("yetki hatası son hata olarak kaydedilir; bekleme kodu kaydedilmez", async () => {
    const { zoho } = setup({ handler: exchangeOk });
    const { state } = await zoho.connect("yonetici");
    await zoho.complete({ state, cookieState: state, code: "k", error: null });
    await zoho.noteFailure("oauth_cooldown");
    expect((await zoho.status()).lastError).toBeNull();
    await zoho.noteFailure("oauth_invalid_code");
    expect((await zoho.status()).lastError).toBe("oauth_invalid_code");
  });

  it("şifresi çözülemeyen kayıt env'ye düşer ve loglanır", async () => {
    const { zoho, fake, logError } = setup({ envToken: "env-belirteci" });
    await fake.store.save({
      refreshTokenEnc: "v1:bozuk:bozuk:bozuk",
      accountsBase: "https://accounts.zoho.eu",
      apiBase: "https://www.zohoapis.eu/crm/v8",
      scopes: "x",
      connectedBy: "yonetici",
    });
    expect(await zoho.refreshToken()).toBe("env-belirteci");
    expect(logError).toHaveBeenCalled();
  });
});

describe("disconnect", () => {
  it("Zoho'da iptal eder, kaydı siler, audit yazar", async () => {
    const { zoho, fake, calls, audit, onChange } = setup({
      handler: (url) =>
        url.includes("/revoke") ? { body: { status: "success" } } : exchangeOk(url),
    });
    const { state } = await zoho.connect("yonetici");
    await zoho.complete({ state, cookieState: state, code: "k", error: null });
    expect(await zoho.disconnect("yonetici")).toEqual({ removed: true, revoked: true });
    expect(calls.at(-1)!.url).toContain("/oauth/v2/token/revoke");
    expect(fake.row()).toBeNull();
    expect(zoho.isConnected()).toBe(false);
    expect(await zoho.refreshToken()).toBeNull();
    expect(audit).toHaveBeenCalledWith("yonetici", "zoho.disconnect");
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("iptal hatası yutulur ama loglanır; kayıt yine silinir", async () => {
    const { zoho, fake, logError } = setup({
      handler: (url) =>
        url.includes("/revoke")
          ? { status: 500, body: { error: "server_error" } }
          : exchangeOk(url),
    });
    const { state } = await zoho.connect("yonetici");
    await zoho.complete({ state, cookieState: state, code: "k", error: null });
    expect(await zoho.disconnect("yonetici")).toEqual({ removed: true, revoked: false });
    expect(fake.row()).toBeNull();
    expect(logError).toHaveBeenCalledWith("zoho-iptal", "server_error");
    expect(JSON.stringify(logError.mock.calls)).not.toContain(SECRET_REFRESH);
  });

  it("bağlantı yokken kesmek zararsızdır", async () => {
    const { zoho, audit } = setup();
    expect(await zoho.disconnect("yonetici")).toEqual({ removed: false, revoked: false });
    expect(audit).not.toHaveBeenCalled();
  });
});

describe("Zoho istemcisi DB belirtecini kullanır", () => {
  it("belirteç kaynağı değişince eski erişim belirteci atılır; yoksa not_connected", async () => {
    let refresh: string | null = "birinci";
    const seen: string[] = [];
    const client = createZohoLeads(
      {
        ...readZohoConfig(env)!,
        refreshToken: async () => refresh,
      },
      (async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        if (u.includes("/oauth/v2/token")) {
          seen.push(new URLSearchParams(String(init?.body)).get("refresh_token")!);
          return new Response(
            JSON.stringify({ access_token: `erisim-${seen.length}`, expires_in: 3600 }),
          );
        }
        return new Response(
          JSON.stringify({ data: [{ Owner: { id: "1", name: "A", email: "a@example.invalid" } }] }),
        );
      }) as typeof fetch,
    );
    await client.leadOwner("1");
    await client.leadOwner("1");
    expect(seen).toEqual(["birinci"]);
    refresh = "ikinci";
    await client.leadOwner("1");
    expect(seen).toEqual(["birinci", "ikinci"]);
    refresh = null;
    await expect(client.leadOwner("1")).rejects.toMatchObject({ code: "not_connected" });
  });
});
