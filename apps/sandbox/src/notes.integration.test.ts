import type { ActivityStore } from "./activity.js";
import type { ReportsStore } from "./reports.js";
import { randomBytes } from "node:crypto";

import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { buildApp } from "./app.js";
import { createAuthStore } from "./auth-store.js";
import type { Auth } from "./auth.js";
import { createNotesStore } from "./notes-store.js";
import { createStore, ORG_ID } from "./store.js";

/*
 * Atılabilir yerel DB (0001-0007 uygulanmış), uygulama rolüyle (izgi_app) bağlanılır:
 * 0006/0007'deki yetkiler de sınanır. Yalnız IZGI_SANDBOX_TEST_DATABASE_URL verilirse koşar.
 */
const url = process.env.IZGI_SANDBOX_TEST_DATABASE_URL;
const safe = /^postgres:\/\/[^?#\s]+@127\.0\.0\.1:\d+\/izgi_sandbox_test$/;
const PORT = 3102;
const HOST = `127.0.0.1:${PORT}`;

describe.skipIf(!url)("iç not, etiket, hazır yanıt (gerçek PostgreSQL)", () => {
  let db: Kysely<unknown>;
  const key = randomBytes(32);
  const run = Date.now();
  const ids = {} as Record<"admin" | "agentA" | "agentB", string>;
  const chats = {} as Record<"a" | "b", string>;

  const user = async (label: string) =>
    (
      await sql<{ id: string }>`
        INSERT INTO users (organization_id, email, full_name)
        VALUES (${ORG_ID}, ${`${label}${run}@example.invalid`}, ${`Sahte ${label}`}) RETURNING id`.execute(
        db,
      )
    ).rows[0]!.id;

  beforeAll(async () => {
    if (!safe.test(url!)) throw new Error("Yalnızca yerel izgi_sandbox_test veritabanı.");
    db = new Kysely({
      dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url }) }),
    });
    await sql`INSERT INTO organizations (id, name) VALUES (${ORG_ID}, 'Sandbox') ON CONFLICT DO NOTHING`.execute(
      db,
    );
    ids.admin = await user("yonetici");
    ids.agentA = await user("danismana");
    ids.agentB = await user("danismanb");
    const store = createStore(db, key);
    for (const [label, userId] of [
      ["a", ids.agentA],
      ["b", ids.agentB],
    ] as const) {
      await store.createLine(userId);
      const line = (await store.lines()).find((l) => l.userId === userId)!;
      const ref = `${run}${label}@lid`;
      await store.save(
        {
          messageId: `waha:${ref}:1`,
          chatRef: ref,
          altRef: null,
          name: "Sahte Kişi",
          direction: "in",
          type: "text",
          text: "sahte",
          sentAt: new Date(),
          media: null,
        },
        null,
        line.id,
      );
      chats[label] = (await store.listChats(userId))[0]!.id;
    }
  });
  afterAll(() => db?.destroy());

  function build() {
    const byToken: Record<string, [string, "admin" | "agent"]> = {
      yonetici: [ids.admin, "admin"],
      a: [ids.agentA, "agent"],
      b: [ids.agentB, "agent"],
    };
    const audits = createAuthStore(db);
    const auth = {
      user: async (token: string | null) => {
        const found = token ? byToken[token] : undefined;
        return found
          ? { id: found[0], email: "x@example.invalid", name: "Sahte", role: found[1] }
          : null;
      },
      audit: (u: { id: string }, action: string, chatId?: string) =>
        audits.audit({ userId: u.id, action, chatId }),
    } as unknown as Auth;
    const app = buildApp({
      media: { fetch: async () => null, read: async () => Buffer.alloc(0) },
      assets: new Map(),
      hmacKey: "k",
      activity: {} as unknown as ActivityStore,
      reports: {} as unknown as ReportsStore,
      panelPassword: "p",
      auth,
      notes: createNotesStore(db, key),
      port: PORT,
      store: createStore(db, key),
      waha: () => ({ status: async () => "STOPPED" }) as never,
      logError: () => {},
      zohoNote: () => null,
      leadUrl: () => null,
      sender: { enabled: () => false, setEnabled: () => {} } as never,
    });
    return (as: string, method: string, path: string, payload?: object) =>
      app.inject({
        method: method as "GET",
        url: path,
        ...(payload ? { payload: JSON.stringify(payload) } : {}),
        headers: {
          host: HOST,
          origin: `http://${HOST}`,
          cookie: `izgi=${as}`,
          ...(payload ? { "content-type": "application/json" } : {}),
        },
      });
  }

  it("not şifreli saklanır; görünürlük ve hat yetkisi gerçek veride işler", async () => {
    const call = build();
    const secret = `<script>alert(1)</script> sahte-not-${run}`;
    expect(
      (await call("a", "POST", `/api/chats/${chats.a}/notes`, { text: secret })).statusCode,
    ).toBe(201);
    await call("yonetici", "POST", `/api/chats/${chats.a}/notes`, {
      text: "yönetici notu",
      visibility: "admin",
    });
    expect(
      (await call("a", "POST", `/api/chats/${chats.a}/notes`, { text: "x", visibility: "admin" }))
        .statusCode,
    ).toBe(403);

    const stored = await sql<{ body: string }>`
      SELECT body_enc AS body FROM chat_notes WHERE chat_id = ${chats.a}`.execute(db);
    expect(stored.rows).toHaveLength(2);
    for (const row of stored.rows) {
      expect(row.body.startsWith("v1:")).toBe(true);
      expect(row.body).not.toContain("sahte-not");
    }

    const own = (await call("a", "GET", `/api/chats/${chats.a}/notes`)).json();
    expect(own.canWrite).toBe(true);
    expect(own.notes.map((n: { text: string }) => n.text)).toEqual([secret]);
    expect(own.notes[0]).toMatchObject({
      author: "Sahte danismana",
      mine: true,
      visibility: "team",
    });
    expect(Number.isNaN(Date.parse(own.notes[0].createdAt))).toBe(false);
    const all = (await call("yonetici", "GET", `/api/chats/${chats.a}/notes`)).json();
    expect(all.notes).toHaveLength(2);

    // Başka hat (sahipsiz sohbet): okuma ve yazma kapalı.
    expect((await call("b", "GET", `/api/chats/${chats.a}/notes`)).statusCode).toBe(404);
    expect((await call("b", "POST", `/api/chats/${chats.a}/notes`, { text: "x" })).statusCode).toBe(
      404,
    );
    expect((await call("a", "GET", `/api/chats/${chats.b}/notes`)).statusCode).toBe(404);

    // Silme ucu yok; satır kalır.
    for (const as of ["a", "yonetici"]) {
      expect([404, 405]).toContain(
        (await call(as, "DELETE", `/api/notes/${own.notes[0].id}`)).statusCode,
      );
    }
    expect((await call("a", "GET", `/api/chats/${chats.a}/notes`)).json().notes).toHaveLength(1);

    const audit = await sql<{ action: string }>`
      SELECT action FROM audit_logs WHERE chat_id = ${chats.a} ORDER BY id`.execute(db);
    expect(audit.rows.map((r) => r.action)).toContain("note.create");
    expect(audit.rows.map((r) => r.action)).not.toContain("note.delete");
  });

  it("0007: uygulama rolü notu güncelleyemez veya silemez (veritabanı reddeder)", async () => {
    const id = (
      await sql<{ id: string }>`
        SELECT id FROM chat_notes WHERE chat_id = ${chats.a} LIMIT 1`.execute(db)
    ).rows[0]!.id;
    await expect(
      sql`UPDATE chat_notes SET deleted_at = now() WHERE id = ${id}`.execute(db),
    ).rejects.toThrow(/permission denied/);
    await expect(sql`DELETE FROM chat_notes WHERE id = ${id}`.execute(db)).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      sql`UPDATE chat_notes SET body_enc = 'x' WHERE id = ${id}`.execute(db),
    ).rejects.toThrow(/permission denied/);
  });

  it("sahip değişimi: yeni sahip eski notları görür, eski sahip (hat sahibi) 404", async () => {
    const call = build();
    const store = createStore(db, key);
    const note = `devir-notu-${run}`;
    // a hattının sohbeti B'ye devredilir (Zoho sahibi, e-posta eşlemesiyle panel kullanıcısına bağlanır).
    await store.setOwner(chats.a, {
      id: `zoho-b-${run}`,
      name: "Sahte danismanb",
      email: `danismanb${run}@example.invalid`,
    });
    // Hattın danışmanı (a) artık sahip değildir: okuma ve yazma 404 (ADR-021; 403 not_owner kalktı).
    expect((await call("a", "GET", `/api/chats/${chats.a}/notes`)).statusCode).toBe(404);
    const denied = await call("a", "POST", `/api/chats/${chats.a}/notes`, { text: "x" });
    expect(denied.statusCode).toBe(404);
    // Yeni sahip (b) önceki notları da görür ve yazar.
    expect(
      (await call("b", "POST", `/api/chats/${chats.a}/notes`, { text: note })).statusCode,
    ).toBe(201);
    const seenByB = (await call("b", "GET", `/api/chats/${chats.a}/notes`)).json();
    expect(seenByB.notes.map((n: { text: string }) => n.text)).toHaveLength(2);
    expect(seenByB.notes.map((n: { text: string }) => n.text)).toContain(note);

    // Sahip yeniden a olur: b eski sahip olur, 404; a tüm notları görür.
    await store.setOwner(chats.a, {
      id: `zoho-a-${run}`,
      name: "Sahte danismana",
      email: `danismana${run}@example.invalid`,
    });
    expect((await call("b", "GET", `/api/chats/${chats.a}/notes`)).statusCode).toBe(404);
    expect((await call("b", "POST", `/api/chats/${chats.a}/notes`, { text: "x" })).statusCode).toBe(
      404,
    );
    const seenByA = (await call("a", "GET", `/api/chats/${chats.a}/notes`)).json();
    expect(seenByA.notes.map((n: { text: string }) => n.text)).toContain(note);
    expect(seenByA.notes.length).toBe(2);
    // Yönetici etkilenmez.
    expect((await call("yonetici", "GET", `/api/chats/${chats.a}/notes`)).json().notes.length).toBe(
      3,
    );
  });

  it("etiket: oluştur, yinelenen ad, ekle/çıkar, durumda tagIds, arşiv", async () => {
    const call = build();
    const name = `VIP${run}`;
    expect((await call("a", "POST", "/api/tags", { name })).statusCode).toBe(403);
    const created = await call("yonetici", "POST", "/api/tags", { name, color: "red" });
    expect(created.statusCode).toBe(201);
    const tag = created.json().id as string;
    expect(
      (await call("yonetici", "POST", "/api/tags", { name: name.toLowerCase() })).statusCode,
    ).toBe(409);

    expect((await call("a", "PUT", `/api/chats/${chats.a}/tags/${tag}`)).statusCode).toBe(200);
    expect((await call("a", "PUT", `/api/chats/${chats.a}/tags/${tag}`)).statusCode).toBe(200);
    expect((await call("a", "PUT", `/api/chats/${chats.b}/tags/${tag}`)).statusCode).toBe(404);
    expect((await call("yonetici", "PUT", `/api/chats/${chats.b}/tags/${tag}`)).statusCode).toBe(
      200,
    );

    const state = (await call("yonetici", "GET", "/api/state")).json();
    expect(state.tags).toContainEqual({ id: tag, name, color: "red" });
    expect(state.chats.find((c: { id: string }) => c.id === chats.a).tagIds).toEqual([tag]);

    expect((await call("b", "DELETE", `/api/chats/${chats.a}/tags/${tag}`)).statusCode).toBe(404);
    expect((await call("a", "DELETE", `/api/chats/${chats.a}/tags/${tag}`)).statusCode).toBe(204);
    expect(
      (await call("yonetici", "GET", "/api/state"))
        .json()
        .chats.find((c: { id: string }) => c.id === chats.a).tagIds,
    ).toEqual([]);

    expect((await call("a", "PATCH", `/api/tags/${tag}`, { archived: true })).statusCode).toBe(403);
    expect(
      (await call("yonetici", "PATCH", `/api/tags/${tag}`, { archived: true })).statusCode,
    ).toBe(200);
    // Arşivli etiket eklenmez, listeden ve sohbetlerden düşer; ad yeniden kullanılabilir.
    expect((await call("yonetici", "PUT", `/api/chats/${chats.a}/tags/${tag}`)).statusCode).toBe(
      404,
    );
    const after = (await call("yonetici", "GET", "/api/state")).json();
    expect(after.tags.some((t: { id: string }) => t.id === tag)).toBe(false);
    expect(after.chats.find((c: { id: string }) => c.id === chats.b).tagIds).toEqual([]);
    expect((await call("yonetici", "POST", "/api/tags", { name })).statusCode).toBe(201);
  });

  it("hazır yanıt: ortak yalnız yönetici, kişisel yalnız sahibine görünür", async () => {
    const call = build();
    const title = `Karşılama${run}`;
    expect(
      (await call("a", "POST", "/api/canned", { title, body: "Merhaba", shared: true })).statusCode,
    ).toBe(403);
    const shared = (
      await call("yonetici", "POST", "/api/canned", { title, body: "Merhaba", shared: true })
    ).json().id;
    const mine = (
      await call("a", "POST", "/api/canned", { title: `Kişisel${run}`, body: "Selam" })
    ).json().id;
    const listA = (await call("a", "GET", "/api/canned")).json() as { id: string }[];
    expect(listA.map((c) => c.id)).toEqual(expect.arrayContaining([shared, mine]));
    const listB = (await call("b", "GET", "/api/canned")).json() as { id: string }[];
    expect(listB.map((c) => c.id)).toContain(shared);
    expect(listB.map((c) => c.id)).not.toContain(mine);
    expect((await call("b", "DELETE", `/api/canned/${mine}`)).statusCode).toBe(404);
    expect((await call("a", "DELETE", `/api/canned/${mine}`)).statusCode).toBe(204);
    expect(
      (await call("a", "POST", "/api/canned", { title: "t", body: "b".repeat(1001) })).statusCode,
    ).toBe(400);
  });

  it("not, etiket ve hazır yanıt hiçbir giden mesaj veya Zoho işi üretmez", async () => {
    const before = await sql<{ m: number; j: number }>`
      SELECT (SELECT count(*) FROM messages WHERE chat_id IN (${chats.a}, ${chats.b}))::int AS m,
             (SELECT count(*) FROM zoho_sync_jobs WHERE chat_id IN (${chats.a}, ${chats.b}))::int AS j`.execute(
      db,
    );
    const call = build();
    await call("a", "POST", `/api/chats/${chats.a}/notes`, { text: "yalnız iç" });
    await call("a", "POST", "/api/canned", { title: "t", body: "b" });
    const after = await sql<{ m: number; j: number }>`
      SELECT (SELECT count(*) FROM messages WHERE chat_id IN (${chats.a}, ${chats.b}))::int AS m,
             (SELECT count(*) FROM zoho_sync_jobs WHERE chat_id IN (${chats.a}, ${chats.b}))::int AS j`.execute(
      db,
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
});
