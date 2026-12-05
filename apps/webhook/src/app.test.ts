import { createHmac } from "node:crypto";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildApp, type WebhookDeps } from "./app.js";

// Yalnızca sahte sır, token ve yük. Gerçek telefon/mesaj yok.
const SECRET = "test-app-secret";
const VERIFY_TOKEN = "test-verify-token";
const EVENT_ID = "8f0c6a3e-1d2b-4c5d-9e8f-0a1b2c3d4e5f";
const BODY = JSON.stringify({
  object: "whatsapp_business_account",
  entry: [{ id: "000000000000000", changes: [{ field: "messages", value: { fake: true } }] }],
});

function sign(body: string, secret = SECRET): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

function makeDeps() {
  const store = { insertMetaEvent: vi.fn().mockResolvedValue({ id: EVENT_ID }) };
  const queue = { enqueueMetaEvent: vi.fn().mockResolvedValue(undefined) };
  const deps: WebhookDeps = {
    config: { metaAppSecret: SECRET, metaVerifyToken: VERIFY_TOKEN },
    store,
    queue,
  };
  return { deps, store, queue };
}

let ctx: ReturnType<typeof makeDeps>;
let app: Awaited<ReturnType<typeof buildApp>>;

beforeEach(async () => {
  ctx = makeDeps();
  app = await buildApp(ctx.deps);
});

afterEach(async () => {
  await app.close();
});

function postEvent(payload: string, headers: Record<string, string>) {
  return app.inject({ method: "POST", url: "/webhooks/meta", headers, payload });
}

describe("GET /webhooks/meta (abonelik doğrulaması)", () => {
  it("mode=subscribe ve token eşleşirse challenge'ı düz metin 200 döner", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/webhooks/meta",
      query: {
        "hub.mode": "subscribe",
        "hub.verify_token": VERIFY_TOKEN,
        "hub.challenge": "1158201444",
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe("1158201444");
    expect(res.headers["content-type"]).toMatch(/^text\/plain/);
  });

  it.each([
    [
      "yanlış token",
      { "hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "1" },
    ],
    [
      "yanlış mode",
      { "hub.mode": "unsubscribe", "hub.verify_token": VERIFY_TOKEN, "hub.challenge": "1" },
    ],
    ["token yok", { "hub.mode": "subscribe", "hub.challenge": "1" }],
    ["mode yok", { "hub.verify_token": VERIFY_TOKEN, "hub.challenge": "1" }],
    ["challenge yok", { "hub.mode": "subscribe", "hub.verify_token": VERIFY_TOKEN }],
    ["parametre yok", {}],
  ])("%s ise 403 döner", async (_name, query) => {
    const res = await app.inject({ method: "GET", url: "/webhooks/meta", query });
    expect(res.statusCode).toBe(403);
    expect(res.body).not.toBe("1");
  });

  it("tekrarlanan parametreyle (dizi) 403 döner", async () => {
    const res = await app.inject({
      method: "GET",
      url:
        `/webhooks/meta?hub.mode=subscribe&hub.verify_token=${VERIFY_TOKEN}` +
        `&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=1`,
    });
    expect(res.statusCode).toBe(403);
  });
});

describe("loglama", () => {
  it("istek logunda sorgu dizesi (verify token) yer almaz", async () => {
    const lines: string[] = [];
    const logged = await buildApp(ctx.deps, {
      logger: true,
      logStream: { write: (line: string) => void lines.push(line) },
    });
    await logged.inject({
      method: "GET",
      url: `/webhooks/meta?hub.mode=subscribe&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=1`,
    });
    await logged.close();

    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join("\n")).not.toContain(VERIFY_TOKEN);
  });
});

describe("loglama: hata ayrıntısı", () => {
  it("kayıt hatasında hata mesajı ve veritabanı ayrıntısı loglanmaz (yalnızca ad ve kod)", async () => {
    const lines: string[] = [];
    const logged = await buildApp(ctx.deps, {
      logger: true,
      logStream: { write: (line: string) => void lines.push(line) },
    });
    ctx.store.insertMetaEvent.mockRejectedValueOnce(
      Object.assign(new Error("DETAY-MESAJ-SAHTE"), {
        code: "22P05",
        detail: "DETAY-ALAN-SAHTE",
      }),
    );
    const res = await logged.inject({
      method: "POST",
      url: "/webhooks/meta",
      headers: { "content-type": "application/json", "x-hub-signature-256": sign(BODY) },
      payload: BODY,
    });
    await logged.close();

    expect(res.statusCode).toBe(500);
    const text = lines.join(" ");
    expect(text).toContain("22P05");
    expect(text).not.toContain("DETAY-MESAJ-SAHTE");
    expect(text).not.toContain("DETAY-ALAN-SAHTE");
  });
});

describe("POST /webhooks/meta (olay)", () => {
  it("geçerli imzada ham yükü kaydeder, kuyruğa atar ve 200 döner", async () => {
    const res = await postEvent(BODY, {
      "content-type": "application/json",
      "x-hub-signature-256": sign(BODY),
    });

    expect(res.statusCode).toBe(200);
    expect(ctx.store.insertMetaEvent).toHaveBeenCalledExactlyOnceWith(BODY);
    expect(ctx.queue.enqueueMetaEvent).toHaveBeenCalledExactlyOnceWith(EVENT_ID);
    // Önce kayıt, sonra kuyruk (kaynak PostgreSQL'dir).
    expect(ctx.store.insertMetaEvent.mock.invocationCallOrder[0]!).toBeLessThan(
      ctx.queue.enqueueMetaEvent.mock.invocationCallOrder[0]!,
    );
  });

  it("imza ham bayt üzerinden doğrulanır (boşluk/sıra korunur)", async () => {
    const raw = '{ "entry" : [ ],   "object":"whatsapp_business_account" }';
    const res = await postEvent(raw, {
      "content-type": "application/json",
      "x-hub-signature-256": sign(raw),
    });
    expect(res.statusCode).toBe(200);
    expect(ctx.store.insertMetaEvent).toHaveBeenCalledWith(raw);
  });

  it("charset'li content-type ile de çalışır", async () => {
    const res = await postEvent(BODY, {
      "content-type": "application/json; charset=utf-8",
      "x-hub-signature-256": sign(BODY),
    });
    expect(res.statusCode).toBe(200);
  });

  it.each([
    ["başlık yok", undefined],
    ["yanlış sır", sign(BODY, "other-secret")],
    ["biçimsiz", "sha256=nothex"],
  ])("imza geçersizse (%s) 401 döner, kaydetmez ve kuyruğa atmaz", async (_name, signature) => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (signature !== undefined) headers["x-hub-signature-256"] = signature;
    const res = await postEvent(BODY, headers);

    expect(res.statusCode).toBe(401);
    // OpenAPI Error şeması: code, message, request_id
    expect(res.json()).toEqual({
      code: "invalid_signature",
      message: expect.any(String),
      request_id: expect.any(String),
    });
    expect(ctx.store.insertMetaEvent).not.toHaveBeenCalled();
    expect(ctx.queue.enqueueMetaEvent).not.toHaveBeenCalled();
  });

  it("imzalı gövde değiştirilmişse 401 döner", async () => {
    const res = await postEvent(BODY.replace("messages", "statuses"), {
      "content-type": "application/json",
      "x-hub-signature-256": sign(BODY),
    });
    expect(res.statusCode).toBe(401);
    expect(ctx.store.insertMetaEvent).not.toHaveBeenCalled();
  });

  it("JSON dışı content-type'ta da imza kontrol edilir", async () => {
    const res = await postEvent("x", {
      "content-type": "text/plain",
      "x-hub-signature-256": sign("x", "other-secret"),
    });
    expect(res.statusCode).toBe(401);
  });

  it("imza geçerli ama gövde JSON değilse 400 döner ve kaydetmez", async () => {
    const raw = "not json";
    const res = await postEvent(raw, {
      "content-type": "application/json",
      "x-hub-signature-256": sign(raw),
    });
    expect(res.statusCode).toBe(400);
    expect(ctx.store.insertMetaEvent).not.toHaveBeenCalled();
  });

  it("kayıt başarısızsa 500 döner (Meta yeniden dener) ve kuyruğa atmaz", async () => {
    ctx.store.insertMetaEvent.mockRejectedValueOnce(new Error("db down"));
    const res = await postEvent(BODY, {
      "content-type": "application/json",
      "x-hub-signature-256": sign(BODY),
    });
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain("db down");
    expect(ctx.queue.enqueueMetaEvent).not.toHaveBeenCalled();
  });

  it("kuyruk başarısızsa yine 200 döner (olay PostgreSQL'de 'received' kalır)", async () => {
    ctx.queue.enqueueMetaEvent.mockRejectedValueOnce(new Error("redis down"));
    const res = await postEvent(BODY, {
      "content-type": "application/json",
      "x-hub-signature-256": sign(BODY),
    });
    expect(res.statusCode).toBe(200);
    expect(ctx.store.insertMetaEvent).toHaveBeenCalledOnce();
  });
});
