/*
 * ADR-021 / K43: danışmanın kendi sohbetleri. Her açılan uç için "başka hat" ve "devir" testi,
 * yönetici-yalnız uçlar için 403, sızıntı, audit ve gönderim kapıları. Yalnız sahte veri.
 */
import { randomUUID } from "node:crypto";
import { get } from "node:http";
import type { AddressInfo } from "node:net";

import { describe, expect, it, vi } from "vitest";

import type { ActivityStore } from "./activity.js";
import type { ReportsStore } from "./reports.js";
import { buildApp, registeredRoutes, SSE_PER_USER } from "./app.js";
import type { Auth } from "./auth.js";
import { createChanges } from "./changes.js";
import type { NoteRow, NotesStore } from "./notes-store.js";
import { createSender, LIMITS } from "./sender.js";
import type { SandboxStore, StoredMessage } from "./store.js";
import type { WahaClient } from "./waha-client.js";

const PORT = 3105;
const HOST = `127.0.0.1:${PORT}`;
const ADMIN = "00000000-0000-4000-8000-0000000000a1";
const AGENT_A = "00000000-0000-4000-8000-0000000000b1";
const AGENT_B = "00000000-0000-4000-8000-0000000000b2";
const CHAT_A = "00000000-0000-4000-8000-0000000000c1"; // A'nın hattı
const CHAT_B = "00000000-0000-4000-8000-0000000000c2"; // B'nin hattı
const CHAT_FREE = "00000000-0000-4000-8000-0000000000c3"; // hattı olmayan
const MEDIA_A = "00000000-0000-4000-8000-0000000000d1";
const MEDIA_B = "00000000-0000-4000-8000-0000000000d2";
const TAG = "00000000-0000-4000-8000-0000000000e1";
const SECRET_SESSION = "oturum-sahte-gizli";
const SYNC_ERROR = "ham-zoho-hatasi-sahte";
const cookies: Record<string, string> = {
  [ADMIN]: "yonetici",
  [AGENT_A]: "ana",
  [AGENT_B]: "bana",
};
const roleOf: Record<string, "admin" | "agent"> = {
  yonetici: "admin",
  ana: "agent",
  bana: "agent",
};
const idOfCookie: Record<string, string> = { yonetici: ADMIN, ana: AGENT_A, bana: AGENT_B };

const CHATS: Record<string, { ref: string; session: string; userId: string | null; line: string }> =
  {
    [CHAT_A]: { ref: "1@lid", session: `${SECRET_SESSION}-a`, userId: AGENT_A, line: "hat-a" },
    [CHAT_B]: { ref: "2@lid", session: `${SECRET_SESSION}-b`, userId: AGENT_B, line: "hat-b" },
    [CHAT_FREE]: { ref: "3@lid", session: `${SECRET_SESSION}-o`, userId: null, line: "hat-o" },
  };

function setup(options: { heartbeatMs?: number; mediaWithoutChat?: boolean } = {}) {
  const owners = new Map<string, string>();
  const noteRows: NoteRow[] = [];
  const clock = { t: 1_800_000_000_000 };
  const now = () => clock.t;
  const audit = vi.fn(async () => {});
  const markRead = vi.fn(async () => {});
  const listMessages = vi.fn(async (chatId: string): Promise<StoredMessage[]> => [
    {
      id: `m-${chatId}`,
      direction: "in",
      type: "text",
      text: `sahte mesaj ${chatId}`,
      sentAt: new Date(clock.t),
      mime: null,
      fileName: null,
      delivery: null,
    } as StoredMessage,
  ]);
  const listChats = vi.fn(async (userId?: string) =>
    Object.entries(CHATS)
      .filter(([id, c]) => (userId ? (owners.get(id) ?? c.userId) === userId && c.userId : true))
      .map(([id, c]) => ({
        id,
        lineId: c.line,
        ref: c.ref,
        name: null,
        lastAt: new Date(clock.t),
        count: 1,
        unread: 1,
        preview: "sahte",
        lastDirection: "in" as const,
        waitingSince: null,
        lead: null,
        leadId: "123",
        owner: null,
        syncError: SYNC_ERROR,
      })),
  );
  const store = {
    chatLine: async (id: string) => {
      const c = CHATS[id];
      return c ? { ref: c.ref, session: c.session, userId: c.userId } : null;
    },
    lines: async () => [
      { id: "hat-a", session: CHATS[CHAT_A]!.session, userId: AGENT_A, name: "Hat A" },
      { id: "hat-b", session: CHATS[CHAT_B]!.session, userId: AGENT_B, name: "Hat B" },
    ],
    listChats,
    listMessages,
    markRead,
    mediaOf: async (id: string) =>
      id === MEDIA_A || id === MEDIA_B
        ? {
            key: "k",
            mime: "image/png",
            fileName: null,
            ...(!options.mediaWithoutChat && { chatId: id === MEDIA_A ? CHAT_A : CHAT_B }),
          }
        : null,
    ownerHistory: vi.fn(async () => []),
  } as unknown as SandboxStore;
  const notes = {
    currentOwnerId: async (id: string) => owners.get(id) ?? null,
    listNotes: async (chatId: string, admin: boolean) =>
      noteRows.filter((n) => n.chatId === chatId && (admin || n.visibility === "team")),
    addNote: async (n: Omit<NoteRow, "id" | "author" | "createdAt">) => {
      const id = randomUUID();
      noteRows.push({ ...n, id, author: "Sahte", createdAt: new Date() });
      return id;
    },
    listTags: async () => [{ id: TAG, name: "VIP", color: "green" }],
    tagIdsByChat: async () =>
      new Map([
        [CHAT_A, [TAG]],
        [CHAT_B, [TAG]],
      ]),
    addChatTag: vi.fn(async () => true),
    removeChatTag: vi.fn(async () => {}),
    listCanned: async () => [],
  } as unknown as NotesStore;
  const waha: WahaClient = {
    avatar: vi.fn(async () => ({ type: "image/png", data: Buffer.from("png") })),
    status: async () => "WORKING",
    qr: async () => Buffer.from("png"),
    connect: async () => {},
    logout: async () => {},
    phoneOf: vi.fn(async () => "+900000000000"),
    otherRef: async () => null,
    history: async () => [],
    messageWithMedia: async () => null,
    sendText: vi.fn(async () => {}),
    sendMedia: vi.fn(async () => {}),
  };
  const sender = createSender<{ line: string }>({
    target: async (id) => (CHATS[id] ? { line: CHATS[id]!.line } : null),
    sendText: async (t, text) => waha.sendText(t.line, text),
    sendMedia: async (t, f) => waha.sendMedia(t.line, f as never),
    lineOf: (t) => t.line,
    logError: () => {},
    now,
  });
  let suspended = false;
  const auth = {
    user: async (token: string | null) =>
      token && roleOf[token] && !(suspended && token === "ana")
        ? {
            id: idOfCookie[token]!,
            email: "a@example.invalid",
            name: "Sahte",
            role: roleOf[token]!,
          }
        : null,
    audit,
    changePassword: async () => "ok",
  } as unknown as Auth;
  const changes = createChanges(0);
  const app = buildApp({
    media: { fetch: async () => null, read: vi.fn(async () => Buffer.from("png")) },
    assets: new Map(),
    hmacKey: "k",
    panelPassword: "p",
    activity: {} as unknown as ActivityStore,
    reports: {
      volume: async () => ({ days: [], since: null }),
      firstResponse: async () => new Map(),
    } as unknown as ReportsStore,
    auth,
    changes,
    notes,
    port: PORT,
    store,
    waha: () => waha,
    sender,
    logError: () => {},
    zohoNote: (id) => (id ? null : "Zoho genel durum sahte"),
    backfillNote: () => "dolgu notu sahte",
    firstTransfer: () => null,
    leadUrl: () => null,
    now,
    ...(options.heartbeatMs && { heartbeatMs: options.heartbeatMs }),
  });
  const call = (
    as: string,
    method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH",
    url: string,
    payload?: object,
  ) =>
    app.inject({
      method,
      url,
      headers: {
        host: HOST,
        origin: `http://${HOST}`,
        cookie: `izgi=${cookies[as] ?? as}`,
        ...(payload && { "content-type": "application/json" }),
      },
      ...(payload && { payload: JSON.stringify(payload) }),
    });
  return {
    app,
    changes,
    call,
    owners,
    noteRows,
    audit,
    markRead,
    listMessages,
    listChats,
    waha,
    sender,
    clock,
    suspend: () => (suspended = true),
  };
}

type Ctx = ReturnType<typeof setup>;
const reply = (c: Ctx, as: string, chat: string, text = "sahte yanıt") =>
  c.call(as, "POST", "/api/reply", { chat, text });

/** Danışman A için, sohbet C'ye yönelik açılan her sohbet ucu. */
const chatCalls = (chat: string, media: string) =>
  [
    ["GET", `/api/chats/${chat}/avatar`],
    ["GET", `/api/chats/${chat}/info`],
    ["GET", `/api/chats/${chat}/history`],
    ["GET", `/api/media/${media}`],
    ["GET", `/api/chats/${chat}/notes`],
    ["POST", `/api/chats/${chat}/notes`, { text: "sahte not" }],
    ["PUT", `/api/chats/${chat}/tags/${TAG}`],
    ["DELETE", `/api/chats/${chat}/tags/${TAG}`],
  ] as const;

describe("danışman kendi sohbetinde (açılan uçlar)", () => {
  it("kendi sohbetinin durum, medya, avatar, bilgi, geçmiş, not ve etiket uçları açılır", async () => {
    const c = setup();
    for (const [method, url, body] of chatCalls(CHAT_A, MEDIA_A)) {
      const res = await c.call("ana", method, url, body);
      expect(res.statusCode, `${method} ${url}`).toBeLessThan(300);
    }
    const info = await c.call("ana", "GET", `/api/chats/${CHAT_A}/info`);
    expect(info.json()).toEqual({ phone: "+900000000000" });
    const state = (await c.call("ana", "GET", `/api/state?chat=${CHAT_A}`)).json();
    expect(state.chats.map((x: { id: string }) => x.id)).toEqual([CHAT_A]);
    expect(state.messages).toHaveLength(1);
    expect((await c.call("ana", "POST", `/api/chats/${CHAT_A}/read`)).statusCode).toBe(200);
    expect(c.markRead).toHaveBeenCalledWith(CHAT_A);
    expect(c.listChats).toHaveBeenCalledWith(AGENT_A);
  });

  it("danışman doğrudan Not ve Yanıt yazar; mesaj audit'te danışmanın kimliğiyle yazılır", async () => {
    const c = setup();
    c.sender.setEnabled(true);
    const res = await reply(c, "ana", CHAT_A);
    expect(res.json()).toMatchObject({ result: "sent" });
    expect(c.waha.sendText).toHaveBeenCalledWith("hat-a", "sahte yanıt");
    expect(c.audit).toHaveBeenCalledWith(
      expect.objectContaining({ id: AGENT_A }),
      "message.send",
      CHAT_A,
    );
    c.clock.t += 4_000;
    const file = await c.app.inject({
      method: "POST",
      url: `/api/reply-file?chat=${CHAT_A}&name=a.pdf`,
      headers: {
        host: HOST,
        origin: `http://${HOST}`,
        cookie: "izgi=ana",
        "content-type": "application/pdf",
      },
      payload: Buffer.concat([Buffer.from("%PDF-1.7"), Buffer.alloc(32)]),
    });
    expect(file.json()).toMatchObject({ result: "sent" });
    expect(c.waha.sendMedia).toHaveBeenCalledOnce();
    expect(c.audit).toHaveBeenCalledWith(
      expect.objectContaining({ id: AGENT_A }),
      "message.send_file",
      CHAT_A,
    );
  });

  it("SSE danışmana açılır ve yalnız veri taşımayan sinyal satırları içerir", async () => {
    const c = setup();
    await c.app.listen({ host: "127.0.0.1", port: 0 });
    const { port } = c.app.server.address() as AddressInfo;
    const body = await new Promise<string>((resolve, reject) => {
      const request = get(
        { port, path: "/api/events", headers: { host: HOST, cookie: "izgi=ana" } },
        (res) => {
          expect(res.statusCode).toBe(200);
          let text = "";
          res.on("data", (chunk) => {
            text += String(chunk);
            if (text.includes("data:")) {
              request.destroy();
              resolve(text);
            } else c.changes.notify();
          });
        },
      );
      request.on("error", reject);
    });
    const lines = body.split("\n").filter(Boolean);
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).toMatch(/^(retry: 3000|data: change|: canli)$/);
    await c.app.close();
  });
});

describe("başka hattın sohbeti: sızıntı yok", () => {
  it("her açılan uç 404 verir, içerik okunmaz, gönderim çağrılmaz", async () => {
    const c = setup();
    c.sender.setEnabled(true);
    for (const [method, url, body] of chatCalls(CHAT_B, MEDIA_B)) {
      const res = await c.call("ana", method, url, body);
      expect(res.statusCode, `${method} ${url}`).toBe(404);
      expect(res.body).toBe("");
    }
    expect(c.waha.phoneOf).not.toHaveBeenCalled();
    expect(c.waha.avatar).not.toHaveBeenCalled();
    expect(c.noteRows).toHaveLength(0);
  });

  it("state?chat= başkasının mesajını ve satırını vermez; okundu sayacı değişmez", async () => {
    const c = setup();
    const res = await c.call("ana", "GET", `/api/state?chat=${CHAT_B}`);
    const state = res.json();
    expect(state.messages).toEqual([]);
    expect(state.chats.map((x: { id: string }) => x.id)).not.toContain(CHAT_B);
    expect(c.listMessages).not.toHaveBeenCalled();
    const read = await c.call("ana", "POST", `/api/chats/${CHAT_B}/read`);
    expect(read.statusCode).toBe(404);
    expect(read.body).toBe("");
    expect(c.markRead).not.toHaveBeenCalled();
    expect(res.body).not.toContain(CHAT_B);
  });

  it("reply ve reply-file no_target döner; gönderici ve WAHA çağrılmaz", async () => {
    const c = setup();
    c.sender.setEnabled(true);
    const send = vi.spyOn(c.sender, "send");
    const sendFile = vi.spyOn(c.sender, "sendFile");
    expect((await reply(c, "ana", CHAT_B)).json()).toMatchObject({ result: "no_target" });
    const file = await c.app.inject({
      method: "POST",
      url: `/api/reply-file?chat=${CHAT_B}&name=a.png`,
      headers: {
        host: HOST,
        origin: `http://${HOST}`,
        cookie: "izgi=ana",
        "content-type": "image/png",
      },
      payload: Buffer.from("png"),
    });
    expect(file.json()).toMatchObject({ result: "no_target" });
    expect(send).not.toHaveBeenCalled();
    expect(sendFile).not.toHaveBeenCalled();
    expect(c.waha.sendText).not.toHaveBeenCalled();
    expect(c.waha.sendMedia).not.toHaveBeenCalled();
    // Var olmayan sohbetle aynı yanıt: var/yok ayrımı verilmez.
    const missing = await reply(c, "ana", "00000000-0000-4000-8000-0000000000ff");
    expect(missing.json()).toEqual((await reply(c, "ana", CHAT_B)).json());
  });

  it("medya sohbet kimliği taşımıyorsa danışmana kapalıdır; yönetici açar", async () => {
    const c = setup({ mediaWithoutChat: true });
    expect((await c.call("ana", "GET", `/api/media/${MEDIA_A}`)).statusCode).toBe(404);
    expect((await c.call("yonetici", "GET", `/api/media/${MEDIA_A}`)).statusCode).toBe(200);
    expect(
      (await c.call("ana", "GET", "/api/media/00000000-0000-4000-8000-0000000000ff")).statusCode,
    ).toBe(404);
  });

  it("hattı olmayan sohbeti yalnız yönetici görür", async () => {
    const c = setup();
    for (const who of ["ana", "bana"]) {
      expect((await c.call(who, "GET", `/api/chats/${CHAT_FREE}/notes`)).statusCode).toBe(404);
      expect((await c.call(who, "GET", `/api/chats/${CHAT_FREE}/info`)).statusCode).toBe(404);
    }
    expect((await c.call("yonetici", "GET", `/api/chats/${CHAT_FREE}/notes`)).statusCode).toBe(200);
    expect((await c.call("yonetici", "GET", `/api/chats/${CHAT_FREE}/info`)).statusCode).toBe(200);
  });

  it("danışman yanıtlarında oturum adı, ham hata ve genel Zoho durumu yoktur", async () => {
    const c = setup();
    const state = await c.call("ana", "GET", `/api/state?chat=${CHAT_A}`);
    const text = state.body;
    for (const forbidden of [SECRET_SESSION, SYNC_ERROR, "Zoho genel durum", "dolgu notu"]) {
      expect(text).not.toContain(forbidden);
    }
    expect(state.json()).toMatchObject({ zohoNote: null, backfillNote: null, firstTransfer: null });
    expect(text).not.toMatch(/"(session|token|secret|refresh|hmac|authorization|apiKey)"/i);
    expect(state.json().chats[0].zohoError).not.toContain(SYNC_ERROR);
    const lines = state.json().lines as Record<string, unknown>[];
    expect(lines.map((l) => Object.keys(l).sort())).toEqual([["id", "name", "status", "userId"]]);
    // Yönetici ham metni görmeye devam eder.
    const admin = await c.call("yonetici", "GET", "/api/state");
    expect(admin.body).toContain(SYNC_ERROR);
  });
});

describe("yönetici değişmez; yönetici-yalnız uçlar danışmana 403", () => {
  it("yönetici her hattın sohbetini, medyasını ve yanıtını önceki gibi alır", async () => {
    const c = setup();
    c.sender.setEnabled(true);
    for (const chat of [CHAT_A, CHAT_B, CHAT_FREE]) {
      expect((await c.call("yonetici", "GET", `/api/chats/${chat}/info`)).statusCode).toBe(200);
      expect((await c.call("yonetici", "GET", `/api/chats/${chat}/history`)).statusCode).toBe(200);
    }
    expect((await c.call("yonetici", "GET", `/api/media/${MEDIA_B}`)).statusCode).toBe(200);
    const state = (await c.call("yonetici", "GET", `/api/state?chat=${CHAT_B}`)).json();
    expect(state.chats).toHaveLength(3);
    expect(state.messages).toHaveLength(1);
    expect(state.zohoNote).toBe("Zoho genel durum sahte");
    expect(c.listChats).toHaveBeenLastCalledWith(undefined);
    expect((await reply(c, "yonetici", CHAT_B)).json()).toMatchObject({ result: "sent" });
  });

  it("açılmayan yollar danışmana 403 verir ve işlem yapmaz", async () => {
    const c = setup();
    c.sender.setEnabled(true);
    const adminOnly = [
      ["GET", "/api/users"],
      ["GET", "/api/users/activity"],
      ["POST", "/api/users/update"],
      ["POST", "/api/users/suspend"],
      ["POST", "/api/users/enable"],
      ["POST", "/api/users/reset-password"],
      ["GET", "/api/ops"],
      ["POST", "/api/kill-switch"],
      ["POST", "/api/owner-sync"],
      ["GET", "/api/lines"],
      ["POST", "/api/lines"],
      ["POST", "/api/lines/connect"],
      ["POST", "/api/lines/disconnect"],
      ["GET", "/api/lines/hat-a/qr"],
      ["GET", "/api/lines/hat-a/gaps"],
      ["POST", "/api/sending"],
      ["GET", "/api/sending/limits"],
      ["GET", "/api/reports/volume?days=7"],
      ["GET", "/api/reports/first-response"],
      ["GET", "/api/zoho"],
      ["POST", "/api/zoho/connect"],
      ["POST", "/api/zoho/disconnect"],
    ] as const;
    for (const [method, url] of adminOnly) {
      const res = await c.call("ana", method, url, { enabled: false, id: "x" });
      expect([403, 404], `${method} ${url}`).toContain(res.statusCode);
      if (!url.startsWith("/api/zoho")) expect(res.statusCode, url).toBe(403);
    }
    expect(c.sender.enabled()).toBe(true);
    // Etiket tanımı ve ortak hazır yanıt yönetici işidir.
    expect((await c.call("ana", "POST", "/api/tags", { name: "x" })).statusCode).toBe(403);
    expect((await c.call("ana", "PATCH", `/api/tags/${TAG}`, { archived: true })).statusCode).toBe(
      403,
    );
    expect(
      (await c.call("ana", "POST", "/api/canned", { shared: true, title: "t", body: "b" }))
        .statusCode,
    ).toBe(403);
  });

  it("oturumsuz çağrı 401 alır", async () => {
    const c = setup();
    for (const url of [`/api/chats/${CHAT_A}/info`, `/api/media/${MEDIA_A}`, "/api/events"]) {
      expect((await c.app.inject({ url, headers: { host: HOST } })).statusCode).toBe(401);
    }
  });
});

describe("devir: sahip değişince erişim anında yeniden hesaplanır", () => {
  it("eski sahip her uçta 404; yeni sahip başkasının hattında da okur ve yazar", async () => {
    const c = setup();
    c.sender.setEnabled(true);
    await c.call("ana", "POST", `/api/chats/${CHAT_A}/notes`, { text: "eski sahip notu" });
    await c.call("yonetici", "POST", `/api/chats/${CHAT_A}/notes`, {
      text: "yönetici gizli",
      visibility: "admin",
    });
    c.owners.set(CHAT_A, AGENT_B); // Lead sahibi değişti: A -> B (B'nin hattı farklıdır)

    for (const [method, url, body] of chatCalls(CHAT_A, MEDIA_A)) {
      expect((await c.call("ana", method, url, body)).statusCode, `eski ${method} ${url}`).toBe(
        404,
      );
    }
    const old = await c.call("ana", "GET", `/api/state?chat=${CHAT_A}`);
    expect(old.json().messages).toEqual([]);
    expect((await reply(c, "ana", CHAT_A)).json()).toMatchObject({ result: "no_target" });

    const notes = (await c.call("bana", "GET", `/api/chats/${CHAT_A}/notes`)).json();
    expect(notes.notes.map((n: { text: string }) => n.text)).toEqual(["eski sahip notu"]);
    expect((await c.call("bana", "GET", `/api/chats/${CHAT_A}/info`)).statusCode).toBe(200);
    expect((await c.call("bana", "GET", `/api/chats/${CHAT_A}/history`)).statusCode).toBe(200);
    expect((await c.call("bana", "GET", `/api/media/${MEDIA_A}`)).statusCode).toBe(200);
    // Yeni sahip yazar: mesaj sohbetin hattının (A) numarasından gider, audit B'nin kimliğiyle.
    const sent = await reply(c, "bana", CHAT_A, "devir sonrası");
    expect(sent.json()).toMatchObject({ result: "sent" });
    expect(c.waha.sendText).toHaveBeenCalledWith("hat-a", "devir sonrası");
    expect(c.audit).toHaveBeenCalledWith(
      expect.objectContaining({ id: AGENT_B }),
      "message.send",
      CHAT_A,
    );
    // Eski notlar silinmez; admin notu danışmana kapalıdır.
    expect(c.noteRows.map((n) => n.text)).toEqual(["eski sahip notu", "yönetici gizli"]);
    expect(
      (
        await c.call("bana", "POST", `/api/chats/${CHAT_A}/notes`, {
          text: "g",
          visibility: "admin",
        })
      ).statusCode,
    ).toBe(403);
  });

  it("hat sahibi devirde 404 alır (eski 403 not_owner kalktı)", async () => {
    const c = setup();
    c.owners.set(CHAT_A, AGENT_B);
    const res = await c.call("ana", "POST", `/api/chats/${CHAT_A}/notes`, { text: "x" });
    expect(res.statusCode).toBe(404);
  });
});

describe("audit", () => {
  it("chat.open danışman için 10 dakikada bir yazılır", async () => {
    const c = setup();
    const opens = () => c.audit.mock.calls.filter((a) => (a as unknown[])[1] === "chat.open");
    await c.call("ana", "GET", `/api/state?chat=${CHAT_A}`);
    await c.call("ana", "GET", `/api/state?chat=${CHAT_A}`);
    expect(opens()).toHaveLength(1);
    expect(opens()[0]).toEqual([expect.objectContaining({ id: AGENT_A }), "chat.open", CHAT_A]);
    c.clock.t += 9 * 60_000;
    await c.call("ana", "GET", `/api/state?chat=${CHAT_A}`);
    expect(opens()).toHaveLength(1);
    c.clock.t += 2 * 60_000;
    await c.call("ana", "GET", `/api/state?chat=${CHAT_A}`);
    expect(opens()).toHaveLength(2);
  });

  it("B4 (K44): yönetici içerik açınca chat.open yazılır, sohbet+kullanıcı başına dakikada bir", async () => {
    const c = setup();
    const opens = () =>
      c.audit.mock.calls.filter(
        (a) =>
          (a as unknown[])[1] === "chat.open" && (a as unknown as [{ id: string }])[0].id === ADMIN,
      );
    await c.call("yonetici", "GET", `/api/state?chat=${CHAT_B}`);
    await c.call("yonetici", "GET", `/api/state?chat=${CHAT_B}`);
    expect(opens()).toEqual([[expect.objectContaining({ id: ADMIN }), "chat.open", CHAT_B]]);
    // Başka sohbet ayrı sayılır; sohbet seçilmeyen durum okuması yazılmaz.
    await c.call("yonetici", "GET", `/api/state?chat=${CHAT_A}`);
    await c.call("yonetici", "GET", "/api/state");
    expect(opens()).toHaveLength(2);
    c.clock.t += 61_000;
    await c.call("yonetici", "GET", `/api/state?chat=${CHAT_B}`);
    expect(opens()).toHaveLength(3);
    // Audit yalnız kimlik ve sohbet kimliği taşır; mesaj metni yok.
    expect(JSON.stringify(c.audit.mock.calls)).not.toContain("sahte mesaj");
  });

  it("B4: telefon döndüren info ucu chat.info yazar (dakikada bir); telefon audit'e girmez", async () => {
    const c = setup();
    const infos = () => c.audit.mock.calls.filter((a) => (a as unknown[])[1] === "chat.info");
    await c.call("yonetici", "GET", `/api/chats/${CHAT_B}/info`);
    await c.call("yonetici", "GET", `/api/chats/${CHAT_B}/info`);
    await c.call("ana", "GET", `/api/chats/${CHAT_A}/info`);
    expect(infos()).toEqual([
      [expect.objectContaining({ id: ADMIN }), "chat.info", CHAT_B],
      [expect.objectContaining({ id: AGENT_A }), "chat.info", CHAT_A],
    ]);
    c.clock.t += 61_000;
    await c.call("yonetici", "GET", `/api/chats/${CHAT_B}/info`);
    expect(infos()).toHaveLength(3);
    // Erişimsiz sohbette chat.info yazılmaz (yalnız access.denied).
    await c.call("ana", "GET", `/api/chats/${CHAT_B}/info`);
    expect(infos()).toHaveLength(3);
    expect(JSON.stringify(c.audit.mock.calls)).not.toContain("+900000000000");
  });

  it("access.denied kullanıcı başına dakikada bir yazılır; metin ve telefon taşımaz", async () => {
    const c = setup();
    const denied = () => c.audit.mock.calls.filter((a) => (a as unknown[])[1] === "access.denied");
    await c.call("ana", "GET", `/api/chats/${CHAT_B}/info`);
    await c.call("ana", "GET", `/api/chats/${CHAT_B}/notes`);
    expect(denied()).toHaveLength(1);
    expect(denied()[0]).toEqual([
      expect.objectContaining({ id: AGENT_A }),
      "access.denied",
      CHAT_B,
    ]);
    c.clock.t += 61_000;
    await c.call("ana", "GET", `/api/chats/${CHAT_B}/info`);
    expect(denied()).toHaveLength(2);
    // Var olmayan sohbet audit'e yazılmaz (sohbet kimliği bilinmiyor).
    await c.call("ana", "GET", "/api/chats/00000000-0000-4000-8000-0000000000ff/info");
    c.clock.t += 61_000;
    await c.call("ana", "GET", "/api/chats/00000000-0000-4000-8000-0000000000ff/info");
    expect(denied()).toHaveLength(2);
  });

  it("not ve etiket audit'i danışmanın kimliğiyle yazılır", async () => {
    const c = setup();
    await c.call("ana", "POST", `/api/chats/${CHAT_A}/notes`, { text: "n" });
    await c.call("ana", "PUT", `/api/chats/${CHAT_A}/tags/${TAG}`);
    expect(c.audit).toHaveBeenCalledWith(
      expect.objectContaining({ id: AGENT_A }),
      "note.create",
      CHAT_A,
    );
    expect(c.audit).toHaveBeenCalledWith(
      expect.objectContaining({ id: AGENT_A }),
      "chat.tag_add",
      CHAT_A,
    );
  });
});

describe("gönderim kapıları (K32/K16) kullanıcıdan bağımsızdır", () => {
  it("kapalı başlar: danışman kapalıyken gönderemez ve durumu salt okunur görür", async () => {
    const c = setup();
    expect((await reply(c, "ana", CHAT_A)).json()).toMatchObject({ result: "off" });
    expect((await c.call("ana", "GET", "/api/state")).json()).toMatchObject({ sending: false });
    expect((await c.call("ana", "POST", "/api/sending", { enabled: true })).statusCode).toBe(403);
    expect(c.waha.sendText).not.toHaveBeenCalled();
  });

  it("hat kovası ortaktır: yönetici saatlik sınırı doldurunca danışman da gönderemez", async () => {
    const c = setup();
    c.sender.setEnabled(true);
    for (let i = 0; i < LIMITS.perHour; i += 1) {
      c.clock.t += 4_000;
      expect((await reply(c, "yonetici", CHAT_A, `m${i}`)).json().result).toBe("sent");
    }
    c.clock.t += 4_000;
    expect((await reply(c, "ana", CHAT_A)).json()).toMatchObject({ result: "limit" });
    // Başka hattın kovası ayrıdır.
    expect((await reply(c, "bana", CHAT_B)).json()).toMatchObject({ result: "sent" });
  });
});

describe("açık SSE oturumu", () => {
  it("askıya alınan kullanıcının açık bağlantısı kalp atışında kapanır", async () => {
    const c = setup({ heartbeatMs: 10 });
    await c.app.listen({ host: "127.0.0.1", port: 0 });
    const { port } = c.app.server.address() as AddressInfo;
    const ended = new Promise<boolean>((resolve) => {
      const request = get(
        { port, path: "/api/events", headers: { host: HOST, cookie: "izgi=ana" } },
        (res) => {
          res.on("data", () => c.suspend());
          res.on("end", () => resolve(true));
          res.on("close", () => resolve(true));
        },
      );
      request.on("error", () => resolve(true));
      setTimeout(() => resolve(false), 2_000);
    });
    expect(await ended).toBe(true);
    await c.app.close();
  });
});

describe("okundu işareti POST ile (B13)", () => {
  it("GET /api/state durum değiştirmez: read=1 yok sayılır", async () => {
    const c = setup();
    await c.call("ana", "GET", `/api/state?chat=${CHAT_A}&read=1`);
    await c.call("yonetici", "GET", `/api/state?chat=${CHAT_FREE}&read=1`);
    expect(c.markRead).not.toHaveBeenCalled();
  });

  it("POST okundu yalnız sahibin sayacını sıfırlar; yönetici izlemesi sıfırlamaz", async () => {
    const c = setup();
    expect((await c.call("yonetici", "POST", `/api/chats/${CHAT_A}/read`)).statusCode).toBe(200);
    expect(c.markRead).not.toHaveBeenCalled();
    // Hattı olmayan sohbetin sayacı yöneticinindir.
    expect((await c.call("yonetici", "POST", `/api/chats/${CHAT_FREE}/read`)).statusCode).toBe(200);
    expect(c.markRead).toHaveBeenCalledWith(CHAT_FREE);
    expect((await c.call("ana", "POST", `/api/chats/${CHAT_A}/read`)).statusCode).toBe(200);
    expect(c.markRead).toHaveBeenLastCalledWith(CHAT_A);
    expect(c.markRead).toHaveBeenCalledTimes(2);
  });

  it("Origin'siz (siteler arası) POST okundu 403 alır", async () => {
    const c = setup();
    const res = await c.app.inject({
      method: "POST",
      url: `/api/chats/${CHAT_A}/read`,
      headers: { host: HOST, cookie: "izgi=ana" },
    });
    expect(res.statusCode).toBe(403);
    expect(c.markRead).not.toHaveBeenCalled();
  });
});

describe("SSE kullanıcı başına üst sınır (B14)", () => {
  it(`aynı kullanıcının ${SSE_PER_USER + 1}. bağlantısı en eskiyi kapatır; başka kullanıcı etkilenmez`, async () => {
    const c = setup();
    await c.app.listen({ host: "127.0.0.1", port: 0 });
    const { port } = c.app.server.address() as AddressInfo;
    const open = (cookie: string) =>
      new Promise<{ ended: Promise<void>; destroy: () => void }>((resolve, reject) => {
        const request = get(
          { port, path: "/api/events", headers: { host: HOST, cookie } },
          (res) => {
            const ended = new Promise<void>((done) => {
              res.on("end", done);
              res.on("close", done);
            });
            res.once("data", () => resolve({ ended, destroy: () => request.destroy() }));
          },
        );
        request.on("error", reject);
      });
    const other = await open("izgi=bana");
    const streams = [];
    for (let i = 0; i < SSE_PER_USER; i++) streams.push(await open("izgi=ana"));
    const state = new Map<number, boolean>();
    streams.forEach((s, i) => void s.ended.then(() => state.set(i, true)));
    let otherEnded = false;
    void other.ended.then(() => (otherEnded = true));
    const extra = await open("izgi=ana");
    await streams[0]!.ended;
    await new Promise((r) => setTimeout(r, 50));
    expect(state.get(0)).toBe(true);
    for (let i = 1; i < SSE_PER_USER; i++) expect(state.get(i), `bağlantı ${i}`).toBeUndefined();
    expect(otherEnded).toBe(false);
    for (const s of [...streams, extra, other]) s.destroy();
    await c.app.close();
  });
});

describe("rota sınıfları (B7): sınıfsız rota yok, varsayılan ret", () => {
  it("kayıtlı her rota açıkça sınıflandırılmıştır", async () => {
    const c = setup();
    await c.app.ready();
    const routes = registeredRoutes(c.app);
    // Bilinen uçların hepsi listede (liste boş dönüp testi geçirmesin).
    const urls = new Set(routes.map((r) => r.url));
    for (const url of [
      "/api/state",
      "/api/events",
      "/api/chats/:id/read",
      "/api/users",
      "/api/login",
      "/api/chats/:id/notes",
      "/api/reports/volume",
      "/ingest/waha",
    ]) {
      expect(urls.has(url), url).toBe(true);
    }
    expect(routes.filter((r) => r.class === null)).toEqual([]);
  });

  it("sınıflandırılmamış rota çalışma zamanında 403 alır, işleyici çalışmaz", async () => {
    const c = setup();
    const handler = vi.fn(async () => ({ gizli: true }));
    c.app.get("/api/sinifsiz-sahte", handler);
    c.app.post("/api/sinifsiz-sahte", handler);
    for (const who of ["yonetici", "ana", "oturumsuz"]) {
      for (const method of ["GET", "POST"] as const) {
        const res = await c.call(who, method, "/api/sinifsiz-sahte", {});
        expect(res.statusCode, `${who} ${method}`).toBe(403);
      }
    }
    expect(handler).not.toHaveBeenCalled();
    const routes = registeredRoutes(c.app).filter((r) => r.url === "/api/sinifsiz-sahte");
    expect(routes.length).toBeGreaterThan(0);
    expect(routes.every((r) => r.class === null)).toBe(true);
  });

  it("bilinmeyen yol önceki gibi oturum ister, sonra 404", async () => {
    const c = setup();
    expect((await c.call("oturumsuz", "GET", "/api/yok-sahte")).statusCode).toBe(401);
    expect((await c.call("ana", "GET", "/api/yok-sahte")).statusCode).toBe(404);
  });
});
