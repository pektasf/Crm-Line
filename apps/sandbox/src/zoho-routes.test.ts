import type { ActivityStore } from "./activity.js";
import type { ReportsStore } from "./reports.js";
import { randomBytes } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { buildApp } from "./app.js";
import type { Auth } from "./auth.js";
import { createSender } from "./sender.js";
import type { SandboxStore } from "./store.js";
import { readZohoConfig } from "./zoho.js";
import { createZohoConnection } from "./zoho-connection.js";
import { fakeConnectionStore } from "./zoho-fakes.js";

const PORT = 3100;
const HOST = `127.0.0.1:${PORT}`;
const ORIGIN = `http://${HOST}`;
const ADMIN = "izgi=sahte-yonetici";
const AGENT = "izgi=sahte-danisman";
const REFRESH = "sahte-yenileme-belirteci";

function setup(configured = true) {
  const fake = fakeConnectionStore(["sahte-yonetici"]);
  const logError = vi.fn();
  const audit = vi.fn(async () => {});
  const fetchFn = vi.fn(async (url: string | URL | Request) =>
    String(url).includes("/revoke")
      ? new Response(JSON.stringify({ status: "success" }))
      : new Response(JSON.stringify({ access_token: "sahte-erisim", refresh_token: REFRESH })),
  ) as unknown as typeof fetch;
  const zoho = configured
    ? createZohoConnection({
        config: readZohoConfig({
          ZOHO_CLIENT_ID: "sahte-istemci",
          ZOHO_CLIENT_SECRET: "sahte-sir",
          ZOHO_ACCOUNTS_BASE: "https://accounts.zoho.eu",
          ZOHO_API_BASE: "https://www.zohoapis.eu/crm/v8",
        })!,
        redirectUri: `${ORIGIN}/api/zoho/callback`,
        store: fake.store,
        key: randomBytes(32),
        fetchFn,
        audit,
        logError,
      })
    : null;
  const auth = {
    user: async (token: string | null) =>
      token === "sahte-yonetici" || token === "sahte-danisman"
        ? {
            id: token,
            email: "a@example.invalid",
            name: "Sahte",
            role: token === "sahte-yonetici" ? "admin" : "agent",
          }
        : null,
    audit: vi.fn(async () => {}),
  } as unknown as Auth;
  const app = buildApp({
    media: { fetch: async () => null, read: async () => Buffer.alloc(0) },
    assets: new Map([["/", { type: "text/html", body: "<div id=root></div>" }]]),
    hmacKey: "k",
    activity: {} as unknown as ActivityStore,
    reports: {} as unknown as ReportsStore,
    panelPassword: "p",
    auth,
    port: PORT,
    store: {} as SandboxStore,
    waha: () => {
      throw new Error("kullanılmaz");
    },
    logError,
    zohoNote: () => null,
    leadUrl: () => null,
    sender: createSender({
      target: async () => null,
      sendText: async () => {},
      sendMedia: async () => {},
      logError,
    }),
    zoho,
  });
  return { app, fake, logError, audit };
}

const get = (app: ReturnType<typeof setup>["app"], url: string, cookie?: string) =>
  app.inject({ method: "GET", url, headers: { host: HOST, ...(cookie ? { cookie } : {}) } });
const post = (app: ReturnType<typeof setup>["app"], url: string, cookie?: string) =>
  app.inject({
    method: "POST",
    url,
    headers: {
      host: HOST,
      origin: ORIGIN,
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    payload: "{}",
  });

/** connect çağırır; dönen yetkilendirme adresi ve state çerezi. */
async function start(app: ReturnType<typeof setup>["app"]) {
  const res = await post(app, "/api/zoho/connect", ADMIN);
  const url = new URL((res.json() as { url: string }).url);
  const state = url.searchParams.get("state")!;
  const setCookie = String(res.headers["set-cookie"]);
  return { res, url, state, setCookie };
}

describe("yetki", () => {
  it("oturumsuz 401; danışman 403 (status, connect, disconnect)", async () => {
    const { app } = setup();
    for (const [method, url] of [
      ["GET", "/api/zoho/status"],
      ["POST", "/api/zoho/connect"],
      ["POST", "/api/zoho/disconnect"],
    ] as const) {
      const headers = { host: HOST, origin: ORIGIN };
      expect((await app.inject({ method, url, headers })).statusCode).toBe(401);
      const agent = await app.inject({ method, url, headers: { ...headers, cookie: AGENT } });
      expect(agent.statusCode).toBe(403);
    }
  });

  it("siteler arası POST (yanlış Origin) reddedilir", async () => {
    const { app } = setup();
    const res = await app.inject({
      method: "POST",
      url: "/api/zoho/connect",
      headers: { host: HOST, origin: "http://kotu.example", cookie: ADMIN },
      payload: "{}",
    });
    expect(res.statusCode).toBe(403);
  });
});

describe("status ve connect", () => {
  it("özellik kapalıyken status configured=false, connect 409", async () => {
    const { app } = setup(false);
    expect((await get(app, "/api/zoho/status", ADMIN)).json()).toMatchObject({
      configured: false,
      connected: false,
    });
    expect((await post(app, "/api/zoho/connect", ADMIN)).statusCode).toBe(409);
  });

  it("connect Zoho adresini ve Lax/HttpOnly state çerezini döner", async () => {
    const { app } = setup();
    const { res, url, state, setCookie } = await start(app);
    expect(res.statusCode).toBe(200);
    expect(url.origin + url.pathname).toBe("https://accounts.zoho.eu/oauth/v2/auth");
    expect(setCookie).toContain(`izgi_zoho=${state}`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Path=/api/zoho/callback");
    expect(res.headers["content-security-policy"]).toContain("default-src 'none'");
  });
});

describe("callback", () => {
  it("oturum çerezi olmadan (Strict çerez gitmez) state ile bağlar ve panele yönlendirir", async () => {
    const { app, fake, audit } = setup();
    const { state } = await start(app);
    const res = await get(
      app,
      `/api/zoho/callback?state=${state}&code=sahte-kod`,
      `izgi_zoho=${state}`,
    );
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe("/?zoho=ok#/lines");
    expect(String(res.headers["set-cookie"])).toContain("Max-Age=0");
    expect(fake.row()).not.toBeNull();
    expect(audit).toHaveBeenCalledWith("sahte-yonetici", "zoho.connect");

    const status = (await get(app, "/api/zoho/status", ADMIN)).json();
    expect(status).toMatchObject({ connected: true, source: "db", connectedBy: "Sahte Yönetici" });
    expect(JSON.stringify(status)).not.toContain(REFRESH);
  });

  it("state çerezi yoksa bağlamaz ve anlaşılır nedenle yönlendirir", async () => {
    const { app, fake } = setup();
    const { state } = await start(app);
    const res = await get(app, `/api/zoho/callback?state=${state}&code=sahte-kod`);
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe("/?zoho=hata&neden=state_gecersiz#/lines");
    expect(fake.row()).toBeNull();
  });

  it("kullanıcı reddederse hata nedeniyle yönlendirir", async () => {
    const { app } = setup();
    const { state } = await start(app);
    const res = await get(
      app,
      `/api/zoho/callback?state=${state}&error=access_denied`,
      `izgi_zoho=${state}`,
    );
    expect(res.headers.location).toBe("/?zoho=hata&neden=reddedildi#/lines");
  });

  it("yönlendirme hedefi sabittir: sorgu parametreleri Location'a girmez", async () => {
    const { app } = setup();
    const res = await get(
      app,
      "/api/zoho/callback?state=x&redirect=https://kotu.example&next=//kotu.example&error=<script>",
      "izgi_zoho=x",
    );
    expect(res.statusCode).toBe(302);
    expect(String(res.headers.location)).toMatch(/^\/\?zoho=hata&neden=[a-z_]+#\/lines$/);
    expect(String(res.headers.location)).not.toContain("kotu");
  });

  it("kapalı özellikte callback bağlamaz", async () => {
    const { app } = setup(false);
    const res = await get(app, `/api/zoho/callback?state=${"A".repeat(43)}&code=k`);
    expect(res.headers.location).toBe("/?zoho=hata&neden=gecersiz_istek#/lines");
  });

  it("yabancı Host ile (DNS rebinding) callback reddedilir", async () => {
    const { app } = setup();
    const res = await app.inject({
      method: "GET",
      url: "/api/zoho/callback",
      headers: { host: "kotu.example" },
    });
    expect(res.statusCode).toBe(421);
  });
});

describe("disconnect", () => {
  it("bağlantıyı siler; sonra status bağlı değil", async () => {
    const { app, fake, audit } = setup();
    const { state } = await start(app);
    await get(app, `/api/zoho/callback?state=${state}&code=k`, `izgi_zoho=${state}`);
    const res = await post(app, "/api/zoho/disconnect", ADMIN);
    expect(res.json()).toEqual({ removed: true, revoked: true });
    expect(fake.row()).toBeNull();
    expect(audit).toHaveBeenCalledWith("sahte-yonetici", "zoho.disconnect");
    expect((await get(app, "/api/zoho/status", ADMIN)).json()).toMatchObject({ connected: false });
  });
});
