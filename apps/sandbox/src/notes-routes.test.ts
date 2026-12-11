import type { ActivityStore } from "./activity.js";
import type { ReportsStore } from "./reports.js";
import { randomUUID } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import { buildApp } from "./app.js";
import type { Auth } from "./auth.js";
import { createChanges } from "./changes.js";
import type { NoteRow, NotesStore, TagRow } from "./notes-store.js";
import type { SandboxStore } from "./store.js";

const PORT = 3101;
const HOST = `127.0.0.1:${PORT}`;
const ADMIN = "00000000-0000-4000-8000-0000000000a1";
const AGENT = "00000000-0000-4000-8000-0000000000b1";
const OTHER = "00000000-0000-4000-8000-0000000000b2";
const OWN_CHAT = "00000000-0000-4000-8000-0000000000c1";
const FOREIGN_CHAT = "00000000-0000-4000-8000-0000000000c2";
const MISSING = "00000000-0000-4000-8000-0000000000ff";
const cookieOf = (id: string) =>
  `izgi=${id === ADMIN ? "yonetici" : id === AGENT ? "danisman" : "danisman2"}`;

/** Sohbetin mevcut sahibi (chat_owners, valid_to IS NULL); yoksa sahipsiz. */
const owners = new Map<string, string>();

function memoryNotes(): NotesStore {
  const notes: NoteRow[] = [];
  const tags: (TagRow & { archived: boolean })[] = [];
  const links = new Set<string>();
  const canned: {
    id: string;
    ownerId: string | null;
    title: string;
    body: string;
    off: boolean;
  }[] = [];
  return {
    listNotes: async (chatId, admin) =>
      notes.filter((n) => n.chatId === chatId && (admin || n.visibility === "team")),
    addNote: async (n) => {
      const id = randomUUID();
      notes.push({ ...n, id, author: "Sahte", createdAt: new Date() });
      return id;
    },
    currentOwnerId: async (chat) => owners.get(chat) ?? null,
    listTags: async () =>
      tags.filter((t) => !t.archived).map(({ id, name, color }) => ({ id, name, color })),
    createTag: async ({ name, color }) => {
      if (tags.some((t) => !t.archived && t.name.toLowerCase() === name.toLowerCase())) return null;
      const id = randomUUID();
      tags.push({ id, name, color, archived: false });
      return id;
    },
    archiveTag: async (id) => {
      const t = tags.find((x) => x.id === id && !x.archived);
      if (t) t.archived = true;
      return !!t;
    },
    tagIdsByChat: async () => {
      const map = new Map<string, string[]>();
      for (const key of links) {
        const [chat, tag] = key.split("|") as [string, string];
        map.set(chat, [...(map.get(chat) ?? []), tag]);
      }
      return map;
    },
    addChatTag: async (chat, tag) => {
      if (!tags.some((t) => t.id === tag && !t.archived)) return false;
      links.add(`${chat}|${tag}`);
      return true;
    },
    removeChatTag: async (chat, tag) => void links.delete(`${chat}|${tag}`),
    listCanned: async (user) =>
      canned.filter((c) => !c.off && (c.ownerId === null || c.ownerId === user)),
    createCanned: async (c) => {
      const id = randomUUID();
      canned.push({ ...c, id, off: false });
      return id;
    },
    cannedContext: async (id) => canned.find((c) => c.id === id && !c.off) ?? null,
    archiveCanned: async (id) => {
      const c = canned.find((x) => x.id === id && !x.off);
      if (c) c.off = true;
      return !!c;
    },
  };
}

function setup() {
  owners.clear();
  const notes = memoryNotes();
  const audit = vi.fn(async () => {});
  const changes = createChanges(0);
  const notify = vi.spyOn(changes, "notify");
  const store = {
    chatLine: async (id: string) =>
      id === OWN_CHAT
        ? { ref: "1@lid", session: "a", userId: AGENT }
        : id === FOREIGN_CHAT
          ? { ref: "2@lid", session: "b", userId: OTHER }
          : null,
    lines: async () => [],
    listChats: async () => [],
    listMessages: async () => [],
  } as unknown as SandboxStore;
  const byToken: Record<string, [string, "admin" | "agent"]> = {
    yonetici: [ADMIN, "admin"],
    danisman: [AGENT, "agent"],
    danisman2: [OTHER, "agent"],
  };
  const auth = {
    user: async (token: string | null) => {
      const found = token ? byToken[token] : undefined;
      return found
        ? { id: found[0], email: "a@example.invalid", name: "Sahte", role: found[1] }
        : null;
    },
    audit,
  } as unknown as Auth;
  const app = buildApp({
    media: { fetch: async () => null, read: async () => Buffer.alloc(0) },
    assets: new Map(),
    hmacKey: "k",
    activity: {} as unknown as ActivityStore,
    reports: {} as unknown as ReportsStore,
    panelPassword: "p",
    auth,
    changes,
    notes,
    port: PORT,
    store,
    waha: () => {
      throw new Error("kullanılmaz");
    },
    logError: () => {},
    zohoNote: () => null,
    leadUrl: () => null,
    sender: { enabled: () => false, setEnabled: () => {} } as never,
  });
  const call = (as: string, method: string, url: string, payload?: object, origin = HOST) =>
    app.inject({
      method: method as "GET",
      url,
      ...(payload ? { payload: JSON.stringify(payload) } : {}),
      headers: {
        host: HOST,
        origin: `http://${origin}`,
        cookie: cookieOf(as),
        ...(payload ? { "content-type": "application/json" } : {}),
      },
    });
  return { app, call, audit, notify, notes };
}

const texts = (rows: { text: string }[]) => rows.map((n) => n.text);
const notesOf = async (res: Promise<{ json: () => unknown }>) =>
  (await res).json() as { canWrite: boolean; notes: { text: string; mine: boolean }[] };

describe("iç not yetkisi ve görünürlüğü", () => {
  it("sahipsiz sohbette hat danışmanı ekip notu yazar ve görür; yönetici notunu yazamaz", async () => {
    const { call } = setup();
    const ok = await call(AGENT, "POST", `/api/chats/${OWN_CHAT}/notes`, { text: " merhaba " });
    expect(ok.statusCode).toBe(201);
    const adminOnly = await call(AGENT, "POST", `/api/chats/${OWN_CHAT}/notes`, {
      text: "gizli",
      visibility: "admin",
    });
    expect(adminOnly.statusCode).toBe(403);
    await call(ADMIN, "POST", `/api/chats/${OWN_CHAT}/notes`, {
      text: "yalnız yönetici",
      visibility: "admin",
    });

    const agentView = await notesOf(call(AGENT, "GET", `/api/chats/${OWN_CHAT}/notes`));
    expect(texts(agentView.notes)).toEqual(["merhaba"]);
    expect(agentView.notes[0]!.mine).toBe(true);
    expect(agentView.canWrite).toBe(true);
    const adminView = await notesOf(call(ADMIN, "GET", `/api/chats/${OWN_CHAT}/notes`));
    expect(texts(adminView.notes)).toEqual(["merhaba", "yalnız yönetici"]);
  });

  it("yetki matrisi: mevcut sahip, eski sahip, hat danışmanı, başka hat, yönetici", async () => {
    const { call, notes } = setup();
    // OWN_CHAT hattı AGENT'ındır; mevcut sahip OTHER'dır (AGENT'tan devredilmiş).
    owners.set(OWN_CHAT, OTHER);
    // Mevcut sahip başka hattın danışmanı olsa da yazar ve görür.
    expect(
      (await call(OTHER, "POST", `/api/chats/${OWN_CHAT}/notes`, { text: "sahip notu" }))
        .statusCode,
    ).toBe(201);
    // Hattı kendisinin olup sahibi başkası olan danışman yazamaz (403) ve göremez (404).
    const denied = await call(AGENT, "POST", `/api/chats/${OWN_CHAT}/notes`, { text: "x" });
    expect(denied.statusCode).toBe(403);
    expect(denied.json().message).toContain("yalnız sohbetin sahibi veya yönetici");
    expect((await call(AGENT, "GET", `/api/chats/${OWN_CHAT}/notes`)).statusCode).toBe(404);
    // Yönetici her zaman yazar ve görür.
    expect(
      (await call(ADMIN, "POST", `/api/chats/${OWN_CHAT}/notes`, { text: "yönetici" })).statusCode,
    ).toBe(201);
    expect(
      texts((await notesOf(call(OTHER, "GET", `/api/chats/${OWN_CHAT}/notes`))).notes),
    ).toEqual(["sahip notu", "yönetici"]);

    // Sahip değişti: yeni sahip (AGENT) önceki notları da görür; eski sahip (OTHER) 404.
    owners.set(OWN_CHAT, AGENT);
    expect(
      texts((await notesOf(call(AGENT, "GET", `/api/chats/${OWN_CHAT}/notes`))).notes),
    ).toEqual(["sahip notu", "yönetici"]);
    expect((await call(OTHER, "GET", `/api/chats/${OWN_CHAT}/notes`)).statusCode).toBe(404);
    expect(
      (await call(OTHER, "POST", `/api/chats/${OWN_CHAT}/notes`, { text: "x" })).statusCode,
    ).toBe(404);
    expect((await notes.listNotes(OWN_CHAT, true)).length).toBe(2);

    // Başka hattın sohbeti, sahipsizse: hattın danışmanı değil -> 404.
    expect((await call(AGENT, "GET", `/api/chats/${FOREIGN_CHAT}/notes`)).statusCode).toBe(404);
    expect(
      (await call(AGENT, "POST", `/api/chats/${FOREIGN_CHAT}/notes`, { text: "x" })).statusCode,
    ).toBe(404);
  });

  it("danışman başka hattın sohbetinde okuyamaz, yazamaz, etiketleyemez (404)", async () => {
    const { call, notes } = setup();
    await notes.addNote({
      chatId: FOREIGN_CHAT,
      authorId: OTHER,
      visibility: "team",
      text: "başkasının",
    });
    expect((await call(AGENT, "GET", `/api/chats/${FOREIGN_CHAT}/notes`)).statusCode).toBe(404);
    expect(
      (await call(AGENT, "POST", `/api/chats/${FOREIGN_CHAT}/notes`, { text: "x" })).statusCode,
    ).toBe(404);
    const tag = (await call(ADMIN, "POST", "/api/tags", { name: "VIP" })).json().id;
    expect((await call(AGENT, "PUT", `/api/chats/${FOREIGN_CHAT}/tags/${tag}`)).statusCode).toBe(
      404,
    );
    expect((await call(AGENT, "DELETE", `/api/chats/${FOREIGN_CHAT}/tags/${tag}`)).statusCode).toBe(
      404,
    );
    // Olmayan sohbet ve bozuk kimlik aynı yanıtı verir.
    expect((await call(AGENT, "GET", `/api/chats/${MISSING}/notes`)).statusCode).toBe(404);
    expect((await call(AGENT, "GET", "/api/chats/x/notes")).statusCode).toBe(404);
    expect((await notes.listNotes(FOREIGN_CHAT, true)).length).toBe(1);
  });

  it("not silme ucu yoktur: hiçbir rol için DELETE /api/notes/:id çalışmaz", async () => {
    const { call, app, notes } = setup();
    const id = (
      await call(AGENT, "POST", `/api/chats/${OWN_CHAT}/notes`, { text: "kalıcı" })
    ).json().id;
    for (const as of [AGENT, ADMIN]) {
      expect([404, 405]).toContain((await call(as, "DELETE", `/api/notes/${id}`)).statusCode);
    }
    expect(app.printRoutes()).not.toContain("notes/:id");
    expect(await notes.listNotes(OWN_CHAT, true)).toHaveLength(1);
  });

  it("metin sınırı: boş ve 2000 karakter üstü reddedilir", async () => {
    const { call } = setup();
    const url = `/api/chats/${OWN_CHAT}/notes`;
    expect((await call(AGENT, "POST", url, { text: "   " })).statusCode).toBe(400);
    expect((await call(AGENT, "POST", url, { text: "a".repeat(2001) })).statusCode).toBe(400);
    expect((await call(AGENT, "POST", url, { text: "a".repeat(2000) })).statusCode).toBe(201);
    expect((await call(AGENT, "POST", url, { text: 5 })).statusCode).toBe(400);
  });

  it("not metni audit kaydına girmez; yazma audit ve sinyal üretir", async () => {
    const { call, audit, notify } = setup();
    await call(AGENT, "POST", `/api/chats/${OWN_CHAT}/notes`, { text: "SIR-METIN" });
    const actions = audit.mock.calls.map((c) => c.slice(1));
    expect(actions).toEqual([["note.create", OWN_CHAT]]);
    expect(JSON.stringify(audit.mock.calls)).not.toContain("SIR-METIN");
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("XSS: betik içeren not düz JSON metni olarak döner, CSP korunur", async () => {
    const { call } = setup();
    const evil = "<img src=x onerror=alert(1)><script>alert(1)</script>";
    await call(AGENT, "POST", `/api/chats/${OWN_CHAT}/notes`, { text: evil });
    const res = await call(AGENT, "GET", `/api/chats/${OWN_CHAT}/notes`);
    expect(res.headers["content-type"]).toContain("application/json");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(String(res.headers["content-security-policy"])).toContain("script-src 'self'");
    expect(res.json().notes[0].text).toBe(evil);
  });

  it("siteler arası PUT/DELETE/PATCH Origin ile reddedilir", async () => {
    const { call } = setup();
    const tag = (await call(ADMIN, "POST", "/api/tags", { name: "A" })).json().id;
    for (const [method, url, body] of [
      ["PUT", `/api/chats/${OWN_CHAT}/tags/${tag}`, undefined],
      ["DELETE", `/api/chats/${OWN_CHAT}/tags/${tag}`, undefined],
      ["PATCH", `/api/tags/${tag}`, { archived: true }],
    ] as const) {
      expect((await call(ADMIN, method, url, body, "kotu.example")).statusCode).toBe(403);
    }
  });

  it("oturumsuz erişim 401", async () => {
    const { app } = setup();
    const res = await app.inject({
      url: `/api/chats/${OWN_CHAT}/notes`,
      headers: { host: HOST, cookie: "izgi=sahte-yok" },
    });
    expect(res.statusCode).toBe(401);
  });
});

describe("etiket", () => {
  it("yalnız yönetici oluşturur ve arşivler; doğrulama ve yineleme", async () => {
    const { call } = setup();
    expect((await call(AGENT, "POST", "/api/tags", { name: "VIP" })).statusCode).toBe(403);
    expect((await call(ADMIN, "POST", "/api/tags", { name: "x".repeat(33) })).statusCode).toBe(400);
    expect(
      (await call(ADMIN, "POST", "/api/tags", { name: "VIP", color: "pembe" })).statusCode,
    ).toBe(400);
    const created = await call(ADMIN, "POST", "/api/tags", { name: "VIP", color: "red" });
    expect(created.statusCode).toBe(201);
    expect((await call(ADMIN, "POST", "/api/tags", { name: "vip" })).statusCode).toBe(409);
    expect(
      (await call(AGENT, "PATCH", `/api/tags/${created.json().id}`, { archived: true })).statusCode,
    ).toBe(403);
    expect((await call(AGENT, "GET", "/api/tags")).json()).toHaveLength(1);
    expect(
      (await call(ADMIN, "PATCH", `/api/tags/${created.json().id}`, { archived: true })).statusCode,
    ).toBe(200);
    expect((await call(AGENT, "GET", "/api/tags")).json()).toEqual([]);
  });

  it("hat sahibi ve yönetici ekler/çıkarır; arşivli etiket eklenmez", async () => {
    const { call } = setup();
    const tag = (await call(ADMIN, "POST", "/api/tags", { name: "Sıcak" })).json().id;
    expect((await call(AGENT, "PUT", `/api/chats/${OWN_CHAT}/tags/${tag}`)).statusCode).toBe(200);
    expect((await call(ADMIN, "PUT", `/api/chats/${FOREIGN_CHAT}/tags/${tag}`)).statusCode).toBe(
      200,
    );
    expect((await call(AGENT, "DELETE", `/api/chats/${OWN_CHAT}/tags/${tag}`)).statusCode).toBe(
      204,
    );
    await call(ADMIN, "PATCH", `/api/tags/${tag}`, { archived: true });
    expect((await call(ADMIN, "PUT", `/api/chats/${OWN_CHAT}/tags/${tag}`)).statusCode).toBe(404);
  });

  it("durum etiket kimliklerini ve etiket listesini taşır", async () => {
    const { call } = setup();
    const tag = (await call(ADMIN, "POST", "/api/tags", { name: "Yeni" })).json().id;
    const state = (await call(ADMIN, "GET", "/api/state")).json();
    expect(state.tags).toEqual([{ id: tag, name: "Yeni", color: "green" }]);
  });
});

describe("hazır yanıt", () => {
  it("ortak yanıtı yalnız yönetici açar; kişisel olan başkasına görünmez", async () => {
    const { call } = setup();
    expect(
      (await call(AGENT, "POST", "/api/canned", { title: "T", body: "B", shared: true }))
        .statusCode,
    ).toBe(403);
    await call(ADMIN, "POST", "/api/canned", { title: "Karşılama", body: "Merhaba", shared: true });
    const mine = (
      await call(AGENT, "POST", "/api/canned", { title: "Benim", body: "Selam" })
    ).json().id;
    const list = (await call(AGENT, "GET", "/api/canned")).json();
    expect(list.map((c: { title: string; shared: boolean }) => [c.title, c.shared])).toEqual([
      ["Karşılama", true],
      ["Benim", false],
    ]);
    expect((await call(OTHER, "GET", "/api/canned")).json()).toHaveLength(1);
    expect((await call(ADMIN, "DELETE", `/api/canned/${mine}`)).statusCode).toBe(404);
    expect((await call(AGENT, "DELETE", `/api/canned/${mine}`)).statusCode).toBe(204);
  });

  it("başlık 60, metin 1000 sınırı; ortak yanıtı danışman arşivleyemez", async () => {
    const { call } = setup();
    expect(
      (await call(AGENT, "POST", "/api/canned", { title: "x".repeat(61), body: "b" })).statusCode,
    ).toBe(400);
    expect(
      (await call(AGENT, "POST", "/api/canned", { title: "t", body: "b".repeat(1001) })).statusCode,
    ).toBe(400);
    expect(
      (await call(AGENT, "POST", "/api/canned", { title: "t", body: "b".repeat(1000) })).statusCode,
    ).toBe(201);
    const shared = (
      await call(ADMIN, "POST", "/api/canned", { title: "O", body: "b", shared: true })
    ).json().id;
    expect((await call(AGENT, "DELETE", `/api/canned/${shared}`)).statusCode).toBe(404);
    expect((await call(ADMIN, "DELETE", `/api/canned/${shared}`)).statusCode).toBe(204);
  });
});
