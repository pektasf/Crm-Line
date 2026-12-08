import { createHmac, randomBytes } from "node:crypto";
import { get } from "node:http";
import type { AddressInfo } from "node:net";

import { describe, expect, it, vi } from "vitest";

import { buildApp, INGEST_PATH } from "./app.js";
import type { Auth } from "./auth.js";
import { createChanges } from "./changes.js";
import { decryptContent, encryptContent } from "./crypto.js";
import { createSender } from "./sender.js";
import type { SandboxStore } from "./store.js";
import type { WahaClient } from "./waha-client.js";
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

function setup(overrides: Partial<SandboxStore> = {}) {
  const saved: ChatMessage[] = [];
  const logError = vi.fn();
  const store: SandboxStore = {
    save: async (m) => {
      const isNew = !saved.some((s) => s.messageId === m.messageId);
      if (isNew) saved.push(m);
      return isNew;
    },
    listChats: async () => [],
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
    setup: async () => "exists",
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
    disableUser: async () => true,
    audit: vi.fn(async () => {}),
  };
  const changes = createChanges(0);
  const app = buildApp({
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
    sender: createSender({
      target: async () => "111@lid",
      sendText: waha.sendText,
      sendMedia: waha.sendMedia,
      logError,
    }),
  });
  return { app, saved, logError, waha, auth, changes };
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

  it("danışman hattı yönetemez ve kullanıcı ekleyemez; hat durumunu alır", async () => {
    const { app, waha, auth } = setup();
    const headers = { host: HOST, origin: `http://${HOST}`, cookie: AGENT_COOKIE };
    for (const url of [
      "/api/lines/connect",
      "/api/lines/disconnect",
      "/api/sending",
      "/api/users",
    ]) {
      expect((await app.inject({ method: "POST", url, headers })).statusCode).toBe(403);
    }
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

  it("durumu ve mesajı JSON olarak verir; okundu yalnız istenince işaretlenir", async () => {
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
    await app.inject({ url: `${url}&read=1`, headers: { host: HOST, cookie: ADMIN_COOKIE } });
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

  it("danışman kendi hattında bile içerik okuyamaz ve yazamaz (K36)", async () => {
    const listMessages = vi.fn(async () => []);
    const listChats = vi.fn(async () => []);
    const { app, waha } = setup({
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
    expect(listMessages).not.toHaveBeenCalled();
    expect(listChats).not.toHaveBeenCalled();
    const urls = ["avatar", "history", "info"].map((p) => `/api/chats/${chat}/${p}`);
    for (const url of [...urls, `/api/media/${chat}`, "/api/events"]) {
      expect((await app.inject({ url, headers })).statusCode).toBe(403);
    }
    for (const url of ["/api/reply", `/api/reply-file?chat=${chat}`]) {
      const payload = JSON.stringify({ chat, text: "sahte" });
      const res = await app.inject({ method: "POST", url, headers, payload });
      expect(res.statusCode).toBe(403);
    }
    expect(waha.sendText).not.toHaveBeenCalled();
  });

  it("tanınmayan oturumun mesajını kaydetmez", async () => {
    const { app, saved } = setup();
    const res = await ingest(app, { ...event(), session: "baska" });
    expect(res.json()).toEqual({ result: "ignored" });
    expect(saved).toHaveLength(0);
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
