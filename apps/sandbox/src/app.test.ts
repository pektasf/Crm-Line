import { createHmac, randomBytes } from "node:crypto";
import { get } from "node:http";
import type { AddressInfo } from "node:net";

import { describe, expect, it, vi } from "vitest";

import { buildApp, INGEST_PATH, type SandboxDeps } from "./app.js";
import type { Auth } from "./auth.js";
import type { ActivityStore } from "./activity.js";
import type { ReportsStore } from "./reports.js";
import { createChanges } from "./changes.js";
import { decryptContent, encryptContent } from "./crypto.js";
import { createKillSwitch, killable } from "./kill-switch.js";
import type { OwnerSyncControl } from "./owner-sync-control.js";
import { createSender } from "./sender.js";
import { CHANNEL_ID, type SandboxStore } from "./store.js";
import type { WahaClient } from "./waha-client.js";
import type { ZohoConnection } from "./zoho-connection.js";
import { parseWahaEvent, type ChatMessage } from "./waha-event.js";

const HMAC_KEY = "sahte-hmac-anahtari";
const PORT = 3100;
const HOST = `127.0.0.1:${PORT}`;
const ADMIN_COOKIE = "izgi=sahte-yonetici";
const AGENT_COOKIE = "izgi=sahte-danisman";

const event = (payload: Record<string, unknown> = {}) => ({
  event: "message.any",
  session: "default",
  payload: {
    id: "false_111@lid_AAA",
    from: "111@lid",
    fromMe: false,
    timestamp: 1_790_000_000,
    body: "sahte mesaj",
    hasMedia: false,
    _data: { pushName: "Sahte Kişi" },
    ...payload,
  },
});

function setup(
  overrides: Partial<SandboxStore> = {},
  extra: { trial?: SandboxDeps["trial"]; zoho?: Pick<ZohoConnection, "isConnected"> } = {},
) {
  const saved: ChatMessage[] = [];
  const logError = vi.fn();
  const store: SandboxStore = {
    save: async (m) => {
      const isNew = !saved.some((s) => s.messageId === m.messageId);
      if (isNew) saved.push(m);
      return isNew;
    },
    listChats: async () => [],
    dbNow: async () => new Date(),
    firstInbound: async () => ({ name: null, messages: [] }),
    listMessages: async () => [],
    unlinkedChats: async () => [],
    linkLead: async () => {},
    markRead: async () => {},
    recoverFieldJobs: async () => {},
    claimFieldJobs: async () => [],
    completeFieldJob: async () => {},
    failFieldJob: async () => {},
    replyTarget: async () => null,
    saveDelivery: async () => {},
    mediaOf: async () => null,
    chatLine: async () => ({ ref: "111@lid", session: "default", userId: null }),
    lines: async () => [{ id: "hat", session: "default", userId: null, name: "Ana hat" }],
    createLine: vi.fn(async () => true),
    archiveLine: vi.fn(async () => ({ chats: 0 })),
    archivedLines: async () => [],
    knownRef: async () => null,
    firstMessageAt: async () => null,
    storedId: async () => null,
    linkedChats: async () => [],
    setOwner: async () => {},
    ownerHistory: async () => [],
    ...overrides,
  };
  const waha: WahaClient = {
    avatar: async () => null,
    status: async () => "SCAN_QR_CODE",
    qr: async () => Buffer.from("png"),
    connect: vi.fn(async () => {}),
    logout: vi.fn(async () => {}),
    phoneOf: async () => null,
    otherRef: async () => null,
    history: async () => [],
    messageWithMedia: async () => null,
    sendText: vi.fn(async () => {}),
    sendMedia: vi.fn(async () => {}),
  };
  const auth: Auth = {
    needsSetup: async () => false,
    setupBlocked: vi.fn(() => false),
    setupAttempt: vi.fn(),
    setup: vi.fn(async () => "exists" as const),
    login: async () => null,
    user: async (token) =>
      token === "sahte-yonetici" || token === "sahte-danisman"
        ? {
            id: token,
            email: "a@example.invalid",
            name: "Sahte",
            role: token === "sahte-yonetici" ? "admin" : "agent",
          }
        : null,
    logout: async () => {},
    users: async () => [],
    createUser: vi.fn(async () => "created" as const),
    updateUser: vi.fn(async () => "ok" as const),
    suspendUser: vi.fn(async () => "ok" as const),
    enableUser: vi.fn(async () => "ok" as const),
    resetPassword: vi.fn(async () => ({ result: "ok" as const, password: "gecici-parola" })),
    changePassword: vi.fn(async () => "ok" as const),
    audit: vi.fn(async () => {}),
  };
  const changes = createChanges(0);
  const activity: ActivityStore = {
    people: async () => [],
    today: async () => new Map(),
    openChats: async () => new Map(),
    firstResponse: async () => new Map(),
  };
  const reports: ReportsStore = {
    volume: vi.fn(async (days: 7 | 30) => ({
      days: Array.from({ length: days }, (_, i) => ({
        date: `2026-01-${String(i + 1).padStart(2, "0")}`,
        received: i,
        sent: 0,
      })),
      since: "2026-01-02",
    })),
    firstResponse: vi.fn(async () => ({
      under15m: 3,
      from15to60m: 1,
      over60m: 0,
      medianSec: 120.4,
    })),
  };
  let killed = { on: false, at: null as string | null };
  const kill = createKillSwitch({ load: () => killed, save: (v) => void (killed = v) });
  const ownerSync: OwnerSyncControl = {
    tick: async () => {},
    syncNow: vi.fn(async () => "done" as const),
    stats: () => ({
      intervalSec: 120,
      pageSize: 50,
      lastRunAt: null,
      lastPassMs: null,
      lastPassPages: null,
      worstDelaySec: null,
      running: false,
      manualAt: null,
    }),
  };
  const inner = createSender({
    target: async () => "111@lid",
    sendText: waha.sendText,
    sendMedia: waha.sendMedia,
    // Sayaç anahtarı oturum adıdır (main.ts: lineOf = to.session); hat kimliğinden farklıdır.
    lineOf: () => "default",
    logError,
  });
  const app = buildApp({
    activity,
    reports,
    kill,
    ownerSync,
    media: { fetch: async () => null, read: async () => Buffer.from("sahte") },
    assets: new Map([["/", { type: "text/html", body: "<div id=root></div>" }]]),
    hmacKey: HMAC_KEY,
    panelPassword: "sahte-parola",
    auth,
    changes,
    port: PORT,
    store,
    waha: () => waha,
    logError,
    zohoNote: () => null,
    leadUrl: () => null,
    sender: killable(inner, kill),
    trial: extra.trial ?? null,
    zoho: (extra.zoho as ZohoConnection | undefined) ?? null,
  });
  return { app, reports, saved, logError, waha, auth, changes, kill, ownerSync, inner };
}

function ingest(app: ReturnType<typeof setup>["app"], body: unknown, key = HMAC_KEY) {
  const payload = JSON.stringify(body);
  return app.inject({
    method: "POST",
    url: INGEST_PATH,
    headers: {
      host: `host.docker.internal:${PORT}`,
      "content-type": "application/json",
      "x-webhook-hmac": createHmac("sha512", key).update(payload).digest("hex"),
    },
    payload,
  });
}

describe("ingest", () => {
  it("aynı olay iki kez gelirse tek mesaj kaydeder", async () => {
    const { app, saved } = setup();
    expect((await ingest(app, event())).json()).toEqual({ result: "saved" });
    expect((await ingest(app, event())).json()).toEqual({ result: "duplicate" });
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ chatRef: "111@lid", direction: "in", text: "sahte mesaj" });
  });

  it("yanlış veya eksik imzayı reddeder", async () => {
    const { app, saved } = setup();
    expect((await ingest(app, event(), "baska-anahtar")).statusCode).toBe(401);
    const unsigned = await app.inject({ method: "POST", url: INGEST_PATH, payload: "{}" });
    expect(unsigned.statusCode).toBe(401);
    expect(saved).toHaveLength(0);
  });

  it("eksik kimlikli olayı reddeder", async () => {
    const { app, saved } = setup();
    expect((await ingest(app, event({ id: undefined }))).statusCode).toBe(400);
    expect(saved).toHaveLength(0);
  });

  it("grup, Status ve kanal mesajını kaydetmez", async () => {
    const { app, saved } = setup();
    for (const chat of ["123@g.us", "status@broadcast", "123@newsletter"]) {
      const res = await ingest(app, event({ id: `false_${chat}_AAA`, from: chat }));
      expect(res.json()).toEqual({ result: "ignored" });
    }
    expect(saved).toHaveLength(0);
  });

  it("kayıt hatasında 500 döner; log metin, kimlik ve sır taşımaz", async () => {
    const { app, logError } = setup({
      save: async () => {
        throw Object.assign(new Error("sahte mesaj 111@lid"), { code: "23505" });
      },
    });
    expect((await ingest(app, event())).statusCode).toBe(500);
    expect(logError.mock.calls).toEqual([["istek", "23505"]]);
  });
});

describe("olay ayrıştırma", () => {
  it("giden mesajda sohbeti kimlikten alır ve kendi adımızı yazmaz", () => {
    const parsed = parseWahaEvent(
      event({ id: "true_222@c.us_BBB", from: "999@c.us", to: null, fromMe: true }),
    );
    expect(parsed).toMatchObject({
      kind: "message",
      message: { chatRef: "222@c.us", direction: "out", name: null },
    });
  });
});

describe("panel", () => {
  it("yabancı Host başlığını reddeder", async () => {
    const res = await setup().app.inject({ url: "/", headers: { host: "kotu.example" } });
    expect(res.statusCode).toBe(421);
  });

  it("oturumsuz içerik, medya ve QR vermez; kodlanmış adres de geçmez", async () => {
    const { app } = setup();
    for (const url of [
      "/api/lines/x/qr",
      "/api/state",
      "/api/users",
      "/api/media/x",
      "/%61pi/state",
    ]) {
      for (const headers of [{ host: HOST }, { host: HOST, cookie: "izgi=sahte-yok" }]) {
        expect((await app.inject({ url, headers })).statusCode).toBe(401);
      }
    }
    expect((await app.inject({ url: "/", headers: { host: HOST } })).statusCode).toBe(200);
  });

  it("kurulum parolası hatalıysa sayılır; sayaç kilitliyse 429 ve kurulum denenmez (D2)", async () => {
    const { app, auth } = setup();
    const headers = { host: HOST, origin: `http://${HOST}`, "content-type": "application/json" };
    const post = (panelPassword: string) =>
      app.inject({
        method: "POST",
        url: "/api/setup",
        headers,
        payload: JSON.stringify({ panelPassword, email: "a@example.invalid", name: "S" }),
      });
    expect((await post("yanlis")).statusCode).toBe(403);
    expect(auth.setupAttempt).toHaveBeenLastCalledWith(false);
    vi.mocked(auth.setupBlocked).mockReturnValue(true);
    expect((await post("sahte-parola")).statusCode).toBe(429);
    expect(auth.setup).not.toHaveBeenCalled();
  });

  it("danışman hattı yönetemez ve kullanıcı ekleyemez; hat durumunu alır", async () => {
    const { app, waha, auth } = setup();
    const headers = { host: HOST, origin: `http://${HOST}`, cookie: AGENT_COOKIE };
    for (const url of [
      "/api/lines/connect",
      "/api/lines/disconnect",
      "/api/lines/archive",
      "/api/sending",
      "/api/users",
    ]) {
      expect((await app.inject({ method: "POST", url, headers })).statusCode).toBe(403);
    }
    expect((await app.inject({ url: "/api/lines/archived", headers })).statusCode).toBe(403);
    expect(waha.connect).not.toHaveBeenCalled();
    expect(auth.createUser).not.toHaveBeenCalled();
    expect((await app.inject({ url: "/api/state", headers })).statusCode).toBe(200);
  });

  it("siteler arası POST ile bağlantıyı değiştirtmez", async () => {
    const { app, waha } = setup();
    const bad = await app.inject({
      method: "POST",
      url: "/api/lines/disconnect",
      payload: JSON.stringify({ id: "hat" }),
      headers: { host: HOST, origin: "http://kotu.example", cookie: ADMIN_COOKIE },
    });
    expect(bad.statusCode).toBe(403);
    expect(waha.logout).not.toHaveBeenCalled();
    const good = await app.inject({
      method: "POST",
      url: "/api/lines/connect",
      payload: JSON.stringify({ id: "hat" }),
      headers: { host: HOST, origin: `http://${HOST}`, cookie: ADMIN_COOKIE },
    });
    expect(good.statusCode).toBe(200);
    expect(waha.connect).toHaveBeenCalled();
  });

  it("durumu ve mesajı JSON olarak verir; okundu yalnız POST ile işaretlenir", async () => {
    const markRead = vi.fn(async () => {});
    const { app } = setup({
      markRead,
      listMessages: async () => [
        {
          id: "m",
          direction: "in",
          type: "text",
          text: "<script>x()</script>",
          sentAt: new Date(0),
          mime: null,
          fileName: null,
          delivery: null,
        },
      ],
    });
    const url = "/api/state?chat=00000000-0000-4000-8000-000000000009";
    const res = await app.inject({ url, headers: { host: HOST, cookie: ADMIN_COOKIE } });
    expect(res.json()).toMatchObject({ lines: [{ status: "SCAN_QR_CODE" }], sending: false });
    expect(res.headers["content-type"]).toContain("application/json");
    expect(res.headers["content-security-policy"]).not.toContain("unsafe");
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(markRead).not.toHaveBeenCalled();
    // B13: GET durum değiştirmez; okundu POST ile işaretlenir.
    await app.inject({ url: `${url}&read=1`, headers: { host: HOST, cookie: ADMIN_COOKIE } });
    expect(markRead).not.toHaveBeenCalled();
    await app.inject({
      method: "POST",
      url: "/api/chats/00000000-0000-4000-8000-000000000009/read",
      headers: { host: HOST, origin: `http://${HOST}`, cookie: ADMIN_COOKIE },
    });
    expect(markRead).toHaveBeenCalledOnce();
  });
});

describe("yanıt", () => {
  const post = (app: ReturnType<typeof setup>["app"], url: string, body: object, origin = HOST) =>
    app.inject({
      method: "POST",
      url,
      headers: { host: HOST, origin: `http://${origin}`, cookie: ADMIN_COOKIE },
      payload: JSON.stringify(body),
    });
  const reply = { chat: "00000000-0000-4000-8000-000000000009", text: "sahte yanit" };

  it("yalnızca gönderim açıkken ve kendi panelinden gönderir", async () => {
    const { app, waha, auth } = setup();
    expect((await post(app, "/api/reply", reply)).json()).toMatchObject({ result: "off" });
    const foreign = await post(app, "/api/sending", { enabled: true }, "kotu.example");
    expect(foreign.statusCode).toBe(403);
    await post(app, "/api/sending", { enabled: true });
    expect((await post(app, "/api/reply", reply)).json()).toMatchObject({ result: "sent" });
    expect(waha.sendText).toHaveBeenCalledExactlyOnceWith("111@lid", "sahte yanit");
    expect(auth.audit).toHaveBeenCalledOnce();
  });
});

describe("kişi kimliği", () => {
  const phone = { id: "true_222@c.us_C", from: "222@c.us", fromMe: true };

  it("iki biçimi tek sohbette toplar", async () => {
    // Var olan sohbet @lid ise numarayla gelen mesaj oraya yazılır.
    const first = setup({ knownRef: async (refs) => refs.find((r) => r === "111@lid") ?? null });
    await ingest(first.app, event({ ...phone, _data: { key: { remoteJidAlt: "111@lid" } } }));
    expect(first.saved[0]!.chatRef).toBe("111@lid");
    // Yalnız numaralı eski sohbet varsa @lid ile gelen mesaj ona devam eder.
    const old = setup({ knownRef: async (refs) => refs.find((r) => r === "222@c.us") ?? null });
    await ingest(old.app, event({ _data: { key: { remoteJidAlt: "222@s.whatsapp.net" } } }));
    expect(old.saved[0]!.chatRef).toBe("222@c.us");
  });
});

describe("teslim ve medya", () => {
  it("yalnızca bizim mesajların durumunu alır", () => {
    const ack = (fromMe: boolean, value: number) =>
      parseWahaEvent({
        event: "message.ack",
        session: "default",
        payload: { id: "true_1@lid_A", fromMe, ack: value },
      });
    expect(ack(true, 3)).toEqual({ kind: "ack", messageId: "waha:true_1@lid_A", status: "read" });
    expect(ack(false, 3).kind).toBe("ignored");
    expect(ack(true, 0).kind).toBe("ignored");
  });

  it("belgeyi indirme olarak sunar", async () => {
    const { app } = setup({
      mediaOf: async () => ({ key: "k", mime: "application/pdf", fileName: 'a".pdf' }),
    });
    const res = await app.inject({
      url: "/api/media/00000000-0000-4000-8000-000000000009",
      headers: { host: HOST, cookie: ADMIN_COOKIE },
    });
    expect(res.headers["content-disposition"]).toBe("attachment; filename*=UTF-8''a.pdf");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });
});

describe("içerik şifreleme", () => {
  it("düz metni saklamaz ve geri çözer", () => {
    const key = randomBytes(32);
    const stored = encryptContent("sahte mesaj", key);
    expect(stored).not.toContain("sahte");
    expect(decryptContent(stored, key)).toBe("sahte mesaj");
    expect(() => decryptContent(stored, randomBytes(32))).toThrow();
  });
});

describe("dosya gönderme", () => {
  it("izinli dosyayı kapıdan gönderir, izinsizi ve yabancı Origin'i reddeder", async () => {
    const { app, waha } = setup();
    const post = (type: string, origin = `http://${HOST}`) =>
      app.inject({
        method: "POST",
        url: "/api/reply-file?chat=00000000-0000-4000-8000-000000000009&name=a.pdf",
        headers: { host: HOST, origin, cookie: ADMIN_COOKIE, "content-type": type },
        payload: Buffer.concat([Buffer.from("%PDF-1.7"), Buffer.alloc(2 * 1024 * 1024, 1)]),
      });
    expect((await post("application/pdf")).json().result).toBe("off");
    await app.inject({
      method: "POST",
      url: "/api/sending",
      headers: { host: HOST, origin: `http://${HOST}`, cookie: ADMIN_COOKIE },
      payload: JSON.stringify({ enabled: true }),
    });
    expect((await post("text/html")).json().result).toBe("bad_file");
    expect((await post("application/pdf", "http://kotu.example")).statusCode).toBe(403);
    expect((await post("application/pdf")).json().result).toBe("sent");
    expect(waha.sendMedia).toHaveBeenCalledOnce();
  });
});

describe("hat ayrımı", () => {
  const chat = "00000000-0000-4000-8000-000000000009";
  const headers = { host: HOST, origin: `http://${HOST}`, cookie: AGENT_COOKIE };

  it("danışman kendi hattının sohbetini görür; yönetim uçları 403 kalır (ADR-021, K43)", async () => {
    const listMessages = vi.fn(async () => []);
    const listChats = vi.fn(async () => []);
    const { app } = setup({
      listMessages,
      listChats,
      lines: async () => [
        { id: "hat", session: "default", userId: "sahte-danisman", name: "Kendi" },
        { id: "hat2", session: "h2", userId: "baska", name: "Başka" },
      ],
      chatLine: async () => ({ ref: "111@lid", session: "default", userId: "sahte-danisman" }),
      mediaOf: async () => ({ key: "k", mime: "application/pdf", fileName: null, chatId: chat }),
    });
    const state = await app.inject({ url: `/api/state?chat=${chat}&read=1`, headers });
    expect(state.json()).toMatchObject({ chats: [], messages: [], backfillNote: null });
    expect(state.json().lines).toMatchObject([{ id: "hat" }]);
    expect(state.json().lines).toHaveLength(1);
    // Sohbet satırları danışmanın kimliğiyle süzülür (hat/sahip süzgeci sorguda).
    expect(listChats).toHaveBeenCalledWith("sahte-danisman");
    expect(listMessages).toHaveBeenCalledWith(chat);
    for (const p of ["avatar", "history", "info"]) {
      const res = await app.inject({ url: `/api/chats/${chat}/${p}`, headers });
      expect(res.statusCode).not.toBe(403);
    }
    for (const url of ["/api/lines", "/api/users", "/api/ops"]) {
      expect((await app.inject({ url, headers })).statusCode).toBe(403);
    }
  });

  it("tanınmayan oturumun mesajını kaydetmez", async () => {
    const { app, saved } = setup();
    const res = await ingest(app, { ...event(), session: "baska" });
    expect(res.json()).toEqual({ result: "ignored" });
    expect(saved).toHaveLength(0);
  });
});

describe("giriş hız sınırı (B9)", () => {
  it("giriş ucu istemci IP'sini hız sınırına iletir", async () => {
    const { app, auth } = setup();
    const login = vi.fn(async () => null);
    auth.login = login;
    const res = await app.inject({
      method: "POST",
      url: "/api/login",
      remoteAddress: "198.51.100.7",
      headers: { host: HOST, origin: `http://${HOST}`, "content-type": "application/json" },
      payload: JSON.stringify({ email: "a@example.invalid", password: "yanlis" }),
    });
    expect(res.statusCode).toBe(401);
    expect(login).toHaveBeenCalledWith("a@example.invalid", "yanlis", "198.51.100.7");
  });
});

describe("anlık güncelleme", () => {
  it("oturumsuz akış açılmaz", async () => {
    const res = await setup().app.inject({ url: "/api/events", headers: { host: HOST } });
    expect(res.statusCode).toBe(401);
  });

  it("değişiklikte veri taşımayan sinyal gönderir", async () => {
    const { app, changes } = setup();
    await app.listen({ host: "127.0.0.1", port: 0 });
    const { port } = app.server.address() as AddressInfo;
    const received = await new Promise<string>((resolve, reject) => {
      const request = get(
        { port, path: "/api/events", headers: { host: HOST, cookie: ADMIN_COOKIE } },
        (res) => {
          let text = "";
          res.on("data", (chunk) => {
            text += String(chunk);
            if (text.includes("data:")) {
              request.destroy();
              resolve(text);
            } else changes.notify();
          });
        },
      );
      request.on("error", reject);
    });
    expect(received).toContain("data: change");
    await app.close();
  });
});

describe("kullanıcı yönetimi ve işletme uçları (K38)", () => {
  const ID = "00000000-0000-4000-8000-0000000000aa";
  const call = (
    app: ReturnType<typeof setup>["app"],
    cookie: string,
    url: string,
    body: object = {},
    method: "GET" | "POST" = "POST",
  ) =>
    app.inject({
      method,
      url,
      headers: { host: HOST, origin: `http://${HOST}`, cookie },
      ...(method === "POST" && { payload: JSON.stringify(body) }),
    });

  it("danışman yönetici uçlarına 403 alır ve hiçbir işlem çalışmaz", async () => {
    const { app, auth, ownerSync, kill } = setup();
    for (const [url, method] of [
      ["/api/users/activity", "GET"],
      ["/api/users/update", "POST"],
      ["/api/users/suspend", "POST"],
      ["/api/users/enable", "POST"],
      ["/api/users/reset-password", "POST"],
      ["/api/ops", "GET"],
      ["/api/kill-switch", "POST"],
      ["/api/owner-sync", "POST"],
      ["/api/lines/hat/gaps", "GET"],
      ["/api/sending/limits", "GET"],
    ] as const) {
      expect((await call(app, AGENT_COOKIE, url, { id: ID, on: true }, method)).statusCode).toBe(
        403,
      );
    }
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(auth.suspendUser).not.toHaveBeenCalled();
    expect(auth.enableUser).not.toHaveBeenCalled();
    expect(auth.resetPassword).not.toHaveBeenCalled();
    expect(ownerSync.syncNow).not.toHaveBeenCalled();
    expect(kill.active()).toBe(false);
  });

  it("rapor uçları: danışman 403 (sorgu çalışmaz), anonim 401, yönetici 200", async () => {
    const { app, reports } = setup();
    for (const url of [
      "/api/reports/volume?days=7",
      "/api/reports/volume?days=30",
      "/api/reports/first-response",
    ]) {
      expect((await call(app, AGENT_COOKIE, url, {}, "GET")).json()).toEqual({ code: "forbidden" });
      expect((await app.inject({ url, headers: { host: HOST } })).statusCode).toBe(401);
    }
    expect(reports.volume).not.toHaveBeenCalled();
    expect(reports.firstResponse).not.toHaveBeenCalled();
    const vol = await call(app, ADMIN_COOKIE, "/api/reports/volume?days=7", {}, "GET");
    expect(vol.statusCode).toBe(200);
    expect(vol.headers["cache-control"]).toBe("no-store");
    expect(vol.json()).toMatchObject({ since: "2026-01-02" });
    expect(vol.json().days).toHaveLength(7);
    const fr = await call(app, ADMIN_COOKIE, "/api/reports/first-response", {}, "GET");
    expect(fr.json()).toEqual({
      windowDays: 7,
      buckets: { under15m: 3, from15to60m: 1, over60m: 0 },
      total: 4,
      medianSec: 120,
    });
  });

  it("rapor days beyaz listesi: 1, abc, boş, çift değer 400; sorgu çalışmaz", async () => {
    const { app, reports } = setup();
    for (const q of ["days=1", "days=abc", "days=", "", "days=7&days=30", "days=7%20"]) {
      const res = await call(app, ADMIN_COOKIE, `/api/reports/volume?${q}`, {}, "GET");
      expect(res.statusCode).toBe(400);
    }
    expect(reports.volume).not.toHaveBeenCalled();
    const ok = await call(app, ADMIN_COOKIE, "/api/reports/volume?days=30&x=1", {}, "GET");
    expect(ok.statusCode).toBe(200);
  });

  it("oturumsuz çağrı 401 alır", async () => {
    const { app } = setup();
    const res = await app.inject({ url: "/api/users/activity", headers: { host: HOST } });
    expect(res.statusCode).toBe(401);
  });

  it("geçersiz kimlik sorguya gitmez; geçerli kimlik yönetici adına çalışır", async () => {
    const { app, auth } = setup();
    const bad = await call(app, ADMIN_COOKIE, "/api/users/suspend", { id: "x'; DROP" });
    expect(bad.json()).toMatchObject({ result: "not_found" });
    expect(auth.suspendUser).not.toHaveBeenCalled();
    const ok = await call(app, ADMIN_COOKIE, "/api/users/suspend", { id: ID });
    expect(ok.json()).toMatchObject({ result: "ok" });
    expect(auth.suspendUser).toHaveBeenCalledWith(expect.objectContaining({ role: "admin" }), ID);
    await call(app, ADMIN_COOKIE, "/api/users/update", { id: ID, name: "Yeni Ad", role: "agent" });
    expect(auth.updateUser).toHaveBeenCalledWith(expect.anything(), ID, {
      name: "Yeni Ad",
      role: "agent",
    });
    const badRole = await call(app, ADMIN_COOKIE, "/api/users/update", { id: ID, role: "root" });
    expect(badRole.json()).toMatchObject({ result: "invalid" });
  });

  it("geçici parola yalnız sıfırlama yanıtında döner", async () => {
    const { app } = setup();
    const res = await call(app, ADMIN_COOKIE, "/api/users/reset-password", { id: ID });
    expect(res.json()).toMatchObject({ result: "ok", temporaryPassword: "gecici-parola" });
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("kullanıcı kendi parolasını değiştirir; başarıda çerez silinir", async () => {
    const { app } = setup();
    const res = await call(app, AGENT_COOKIE, "/api/password", {
      current: "a",
      next: "yeni-parola",
    });
    expect(res.json()).toMatchObject({ result: "ok" });
    expect(String(res.headers["set-cookie"])).toContain("Max-Age=0");
  });

  it("kapatma anahtarı gönderimi durdurur, kapanınca gönderim kapalı kalır, audit yazılır", async () => {
    const { app, auth, kill } = setup();
    const state = () =>
      app.inject({ url: "/api/state", headers: { host: HOST, cookie: ADMIN_COOKIE } });
    await call(app, ADMIN_COOKIE, "/api/sending", { enabled: true });
    const reply = { chat: "00000000-0000-4000-8000-000000000009", text: "sahte" };
    expect((await call(app, ADMIN_COOKIE, "/api/reply", reply)).json()).toMatchObject({
      result: "sent",
    });
    const on = await call(app, ADMIN_COOKIE, "/api/kill-switch", { on: true });
    expect(on.json()).toMatchObject({ killed: true });
    expect(kill.active()).toBe(true);
    await call(app, ADMIN_COOKIE, "/api/sending", { enabled: true });
    expect((await call(app, ADMIN_COOKIE, "/api/reply", reply)).json()).toMatchObject({
      result: "off",
    });
    expect((await state()).json()).toMatchObject({ killed: true, sending: false });
    await call(app, ADMIN_COOKIE, "/api/kill-switch", { on: false });
    expect((await state()).json()).toMatchObject({ killed: false, sending: false });
    expect(auth.audit).toHaveBeenCalledWith(expect.anything(), "kill_switch.on");
    expect(auth.audit).toHaveBeenCalledWith(expect.anything(), "kill_switch.off");
  });

  it("şimdi eşitle yalnızca yöneticiden ve kendi panelinden çalışır", async () => {
    const { app, ownerSync, auth } = setup();
    const foreign = await app.inject({
      method: "POST",
      url: "/api/owner-sync",
      headers: { host: HOST, origin: "http://kotu.example", cookie: ADMIN_COOKIE },
    });
    expect(foreign.statusCode).toBe(403);
    expect(ownerSync.syncNow).not.toHaveBeenCalled();
    const ok = await call(app, ADMIN_COOKIE, "/api/owner-sync");
    expect(ok.json()).toMatchObject({ result: "done" });
    expect(auth.audit).toHaveBeenCalledWith(expect.anything(), "owner_sync.manual");
  });

  it("kopukluk aralıkları yalnız bilinen hat için döner", async () => {
    const { app } = setup();
    expect((await call(app, ADMIN_COOKIE, "/api/lines/hat/gaps", {}, "GET")).json()).toEqual([]);
    expect((await call(app, ADMIN_COOKIE, "/api/lines/yok/gaps", {}, "GET")).statusCode).toBe(404);
  });
});

describe("GET /api/sending/limits (ADR-019)", () => {
  const url = "/api/sending/limits";
  const headers = (cookie: string) => ({ host: HOST, cookie });

  it("anonim 401, danışman 403 forbidden, yönetici 200; no-store", async () => {
    const { app } = setup();
    const anon = await app.inject({ url, headers: { host: HOST } });
    expect(anon.statusCode).toBe(401);
    const agent = await app.inject({ url, headers: headers(AGENT_COOKIE) });
    expect(agent.statusCode).toBe(403);
    expect(agent.json()).toEqual({ code: "forbidden" });
    const admin = await app.inject({ url, headers: headers(ADMIN_COOKIE) });
    expect(admin.statusCode).toBe(200);
    expect(admin.headers["cache-control"]).toBe("no-store");
  });

  it("sayaçsız hat sıfırla listelenir; yalnız beyaz listedeki anahtarlar döner", async () => {
    const { app } = setup();
    const body = (await app.inject({ url, headers: headers(ADMIN_COOKIE) })).json();
    expect(Object.keys(body).sort()).toEqual(["enabled", "limits", "lines"]);
    expect(Object.keys(body.limits).sort()).toEqual(["maxLength", "minGapMs", "perDay", "perHour"]);
    expect(body.enabled).toBe(false);
    expect(body.lines).toEqual([
      {
        lineId: "hat",
        sentLastHour: 0,
        sentLast24h: 0,
        remainingHour: 30,
        remainingDay: 100,
        nextSlotAt: null,
      },
    ]);
    expect(Object.keys(body.lines[0]).sort()).toEqual([
      "lineId",
      "nextSlotAt",
      "remainingDay",
      "remainingHour",
      "sentLast24h",
      "sentLastHour",
    ]);
  });

  it("sayaç anahtarı (oturum adı) hat kimliğine doğru eşlenir", async () => {
    const { app, kill, inner } = setup();
    inner.setEnabled(true);
    expect(await inner.send("c", "sahte")).toBe("sent");
    const on = (await app.inject({ url, headers: headers(ADMIN_COOKIE) })).json();
    expect(on.enabled).toBe(true);
    expect(on.lines[0]).toMatchObject({ lineId: "hat", sentLastHour: 1, sentLast24h: 1 });
    kill.set(true);
    const off = (await app.inject({ url, headers: headers(ADMIN_COOKIE) })).json();
    expect(off.enabled).toBe(false);
    expect(off.lines[0].sentLast24h).toBe(1);
  });

  it("yanıtta telefon, chat_id ve metin yoktur", async () => {
    const { app, inner } = setup();
    inner.setEnabled(true);
    await inner.send("c", "gizli-metin-sahte");
    const raw = (await app.inject({ url, headers: headers(ADMIN_COOKIE) })).body;
    expect(raw).not.toContain("gizli-metin-sahte");
    expect(raw).not.toContain("111@lid");
    expect(raw).not.toContain("default");
  });
});

describe("POST /api/zoho/trial-check (K45)", () => {
  const url = "/api/zoho/trial-check";

  it("yönetici: hemen yeniden dener, audit yazar, 30 sn'de bir; danışman 403", async () => {
    const retryNow = vi.fn(async () => ({
      state: "unreadable" as const,
      reason: "scope" as const,
    }));
    const { app, auth } = setup({}, { trial: { retryNow }, zoho: { isConnected: () => true } });
    const headers = (cookie: string) => ({ host: HOST, origin: `http://${HOST}`, cookie });
    expect(
      (await app.inject({ method: "POST", url, headers: headers(AGENT_COOKIE) })).statusCode,
    ).toBe(403);
    const first = await app.inject({ method: "POST", url, headers: headers(ADMIN_COOKIE) });
    expect(first.json()).toEqual({ state: "unreadable", reason: "scope" });
    expect(auth.audit).toHaveBeenCalledWith(expect.anything(), "zoho.trial_check");
    const again = await app.inject({ method: "POST", url, headers: headers(ADMIN_COOKIE) });
    expect(again.statusCode).toBe(429);
    expect(retryNow).toHaveBeenCalledOnce();
  });

  it("bağlı değilken ya da kapatma anahtarı açıkken Zoho okunmaz (409)", async () => {
    const retryNow = vi.fn(async () => ({ state: "ok" as const, reason: null }));
    const headers = { host: HOST, origin: `http://${HOST}`, cookie: ADMIN_COOKIE };
    const off = setup({}, { trial: { retryNow }, zoho: { isConnected: () => false } });
    expect((await off.app.inject({ method: "POST", url, headers })).json()).toEqual({
      code: "not_connected",
    });
    const killed = setup({}, { trial: { retryNow }, zoho: { isConnected: () => true } });
    killed.kill.set(true);
    expect((await killed.app.inject({ method: "POST", url, headers })).json()).toEqual({
      code: "killed",
    });
    expect(retryNow).not.toHaveBeenCalled();
  });
});

describe("hat kaldırma (K45)", () => {
  const LINE = "00000000-0000-4000-8000-0000000000f1";
  const userLine = { id: LINE, session: "h-sahte", userId: "u1", name: "Uydurma Kişi 1" };
  const post = (app: ReturnType<typeof setup>["app"], cookie: string, id: unknown) =>
    app.inject({
      method: "POST",
      url: "/api/lines/archive",
      headers: { host: HOST, origin: `http://${HOST}`, cookie },
      payload: JSON.stringify({ id }),
    });

  it("oturumu kapatır, arşivler, audit'e yalnız hat kimliğini yazar", async () => {
    const archiveLine = vi.fn(async () => ({ chats: 3 }));
    const { app, waha, auth, changes } = setup({
      lines: async () => [userLine],
      archiveLine,
    });
    const notified = vi.fn();
    changes.subscribe(notified);
    const res = await post(app, ADMIN_COOKIE, LINE);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ chats: 3, sessionClosed: true });
    expect(waha.logout).toHaveBeenCalledTimes(1);
    expect(archiveLine).toHaveBeenCalledWith(LINE);
    expect(auth.audit).toHaveBeenCalledWith(expect.anything(), "line.archive", undefined, LINE);
    // Audit çağrısında ad veya oturum adı yok.
    expect(JSON.stringify(vi.mocked(auth.audit).mock.calls)).not.toMatch(/Uydurma|h-sahte/);
    await new Promise((r) => setTimeout(r, 5));
    expect(notified).toHaveBeenCalled();
  });

  it("WhatsApp oturumu kapatılamasa da kaldırır ve bunu bildirir; log yalnız kod taşır", async () => {
    const { app, waha, logError } = setup({ lines: async () => [userLine] });
    vi.mocked(waha.logout).mockRejectedValueOnce(new Error("waha_http_500"));
    const res = await post(app, ADMIN_COOKIE, LINE);
    expect(res.json()).toEqual({ chats: 0, sessionClosed: false });
    expect(logError).toHaveBeenCalledWith("hat_kaldir", "waha_http_500");
  });

  it("hiç kurulmamış oturumda çıkış denenmez", async () => {
    const { app, waha } = setup({ lines: async () => [userLine] });
    waha.status = async () => "NONE";
    const res = await post(app, ADMIN_COOKIE, LINE);
    expect(res.json()).toEqual({ chats: 0, sessionClosed: true });
    expect(waha.logout).not.toHaveBeenCalled();
  });

  it("ana hat kaldırılamaz (409), bilinmeyen hat 404; ikisinde de işlem yapılmaz", async () => {
    const archiveLine = vi.fn(async () => ({ chats: 0 }));
    const { app, waha, auth } = setup({
      lines: async () => [{ id: CHANNEL_ID, session: "default", userId: null, name: "Ana hat" }],
      archiveLine,
    });
    const main = await post(app, ADMIN_COOKIE, CHANNEL_ID);
    expect(main.statusCode).toBe(409);
    expect(main.json()).toEqual({ code: "main_line" });
    expect((await post(app, ADMIN_COOKIE, LINE)).statusCode).toBe(404);
    expect(waha.logout).not.toHaveBeenCalled();
    expect(archiveLine).not.toHaveBeenCalled();
    expect(auth.audit).not.toHaveBeenCalled();
  });

  it("danışman ve oturumsuz kaldıramaz; siteler arası POST reddedilir", async () => {
    const archiveLine = vi.fn(async () => ({ chats: 0 }));
    const { app, waha } = setup({ lines: async () => [userLine], archiveLine });
    expect((await post(app, AGENT_COOKIE, LINE)).statusCode).toBe(403);
    expect((await post(app, "izgi=yok", LINE)).statusCode).toBe(401);
    const foreign = await app.inject({
      method: "POST",
      url: "/api/lines/archive",
      headers: { host: HOST, origin: "http://kotu.example", cookie: ADMIN_COOKIE },
      payload: JSON.stringify({ id: LINE }),
    });
    expect(foreign.statusCode).toBe(403);
    expect(waha.logout).not.toHaveBeenCalled();
    expect(archiveLine).not.toHaveBeenCalled();
  });

  it("arşiv listesi tarihi ISO verir; yalnız kimlik, ad, tarih ve sayı taşır", async () => {
    const { app } = setup({
      archivedLines: async () => [
        { id: LINE, name: "Uydurma Kişi 1", archivedAt: new Date(0), chats: 2 },
      ],
    });
    const res = await app.inject({
      url: "/api/lines/archived",
      headers: { host: HOST, cookie: ADMIN_COOKIE },
    });
    expect(res.json()).toEqual([
      { id: LINE, name: "Uydurma Kişi 1", archivedAt: "1970-01-01T00:00:00.000Z", chats: 2 },
    ]);
  });
});
