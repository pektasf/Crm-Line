import { randomBytes } from "node:crypto";

import { Kysely, PostgresDialect, sql } from "kysely";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createActivityStore } from "./activity.js";
import { createAuthStore } from "./auth-store.js";
import { createAuth, hashPassword } from "./auth.js";
import { CHANNEL_ID, createStore, ORG_ID } from "./store.js";
import type { ChatMessage } from "./waha-event.js";

/*
 * Atılabilir yerel DB (0001-0004 uygulanmış). Worker testleriyle paylaşılmaz: ayrı değişken.
 */
const url = process.env.IZGI_SANDBOX_TEST_DATABASE_URL;
const safe = /^postgres:\/\/[^?#\s]+@127\.0\.0\.1:\d+\/izgi_sandbox_test$/;

describe.skipIf(!url)("sandbox store (gerçek PostgreSQL)", () => {
  let db: Kysely<unknown>;
  const ref = `${Date.now()}@lid`;
  const message = (id: string, minute: number): ChatMessage => ({
    messageId: `waha:${ref}:${id}`,
    chatRef: ref,
    altRef: null,
    name: "Sahte Kişi",
    direction: "in",
    type: "text",
    text: `sahte ${id}`,
    sentAt: new Date(Date.UTC(2026, 0, 1, 10, minute)),
    media: null,
  });

  beforeAll(async () => {
    if (!safe.test(url!)) throw new Error("Yalnızca yerel izgi_sandbox_test veritabanı.");
    db = new Kysely({
      dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: url }) }),
    });
    await sql`INSERT INTO organizations (id, name) VALUES (${ORG_ID}, 'Sandbox') ON CONFLICT DO NOTHING`.execute(
      db,
    );
    await sql`INSERT INTO channels (id, organization_id, type, phone_e164, status)
      VALUES (${CHANNEL_ID}, ${ORG_ID}, 'qr_session', '+10000000000', 'sandbox') ON CONFLICT DO NOTHING`.execute(
      db,
    );
  });
  afterAll(() => db?.destroy());

  it("tekrar ve sırasız olaylarda tek satır, doğru sıra, ileri giden zaman", async () => {
    const store = createStore(db, randomBytes(32));
    const results = await Promise.all([store.save(message("b", 5)), store.save(message("b", 5))]);
    expect(results.sort()).toEqual([false, true]);
    expect(await store.save(message("a", 1))).toBe(true);

    const chat = (await store.listChats()).find((c) => c.ref === ref)!;
    expect(chat.count).toBe(2);
    expect((await store.listMessages(chat.id)).map((m) => m.text)).toEqual(["sahte a", "sahte b"]);
    const row = await sql<{
      at: Date;
    }>`SELECT last_inbound_at AS at FROM chats WHERE id = ${chat.id}`.execute(db);
    expect(row.rows[0]!.at).toEqual(message("b", 5).sentAt);
  });

  it("Lead bağı bir kez yazılır ve sohbet beklemeden çıkar", async () => {
    const store = createStore(db, randomBytes(32));
    await store.save(message("c", 6));
    const chat = (await store.unlinkedChats()).find((c) => c.ref === ref)!;
    await store.linkLead(chat.id, { id: `lead-${ref}`, name: "Sahte Lead" });
    await store.linkLead(chat.id, { id: `lead-${ref}`, name: "Sahte Lead" });
    expect((await store.unlinkedChats()).some((c) => c.ref === ref)).toBe(false);
    expect((await store.listChats()).find((c) => c.ref === ref)!.lead).toBe("Sahte Lead");
  });

  it("okunmamışı sayar, sıfırlar ve yalnızca yazan sohbete yanıt hedefi verir", async () => {
    const store = createStore(db, randomBytes(32));
    const mine = async () => (await store.listChats()).find((c) => c.ref === ref)!;
    await store.save(message("d", 7));
    expect((await mine()).unread).toBeGreaterThan(0);
    expect((await mine()).preview).toBeTruthy();
    await store.markRead((await mine()).id);
    expect((await mine()).unread).toBe(0);
    expect(await store.replyTarget((await mine()).id)).toMatchObject({ ref });

    const other = `9${ref}`;
    await store.save({ ...message("e", 8), chatRef: other, direction: "out" });
    const chat = (await store.listChats()).find((c) => c.ref === other)!;
    expect(await store.replyTarget(chat.id)).toBeNull();
  });

  it("alan işi bağlı sohbetin son mesajını taşır, yeni mesajda yeniden açılır", async () => {
    const store = createStore(db, randomBytes(32));
    const mine = async () =>
      (await store.claimFieldJobs()).filter((j) => j.leadId === `lead-${ref}`);
    await store.save(message("f", 9));
    const [job] = await mine();
    expect(job).toMatchObject({ direction: "in", sentAt: message("f", 9).sentAt });
    expect(await mine()).toHaveLength(0);
    await store.save({ ...message("g", 10), direction: "out" });
    await store.completeFieldJob(job!.id);
    const [next] = await mine();
    expect(next).toMatchObject({ direction: "out" });
    await store.failFieldJob({
      id: next!.id,
      attempts: 1,
      error: "INVALID_DATA",
      retryInSeconds: 600,
    });
    expect((await store.listChats()).find((c) => c.ref === ref)!.syncError).toBe("INVALID_DATA");
  });

  it("medyayı bağlar; teslim durumu yalnız ileri gider", async () => {
    const store = createStore(db, randomBytes(32));
    const sent = {
      ...message("h", 11),
      direction: "out" as const,
      type: "media" as const,
      media: { url: null, mimetype: "application/pdf", filename: "sahte.pdf" },
    };
    const file = { key: "a".repeat(64), mime: "application/pdf", size: 3, sha256: "b" };
    await store.saveDelivery(sent.messageId, "read");
    expect(await store.save(sent, file)).toBe(true);
    expect(await store.save(sent, file)).toBe(false);
    await store.saveDelivery(sent.messageId, "sent");
    await store.saveDelivery(sent.messageId, "sent");
    const chat = (await store.listChats()).find((c) => c.ref === ref)!;
    const last = (await store.listMessages(chat.id)).at(-1)!;
    expect(last).toMatchObject({ delivery: "read", fileName: "sahte.pdf", mime: file.mime });
    expect(await store.mediaOf(last.id)).toMatchObject({ key: file.key, fileName: "sahte.pdf" });
  });

  it("sonradan tamamlanan eski mesaj okunmamışı bozmaz; kimlik biçimi farklı olsa da bulunur", async () => {
    const store = createStore(db, randomBytes(32));
    const late = `8${ref}`;
    const of = (id: string, minute: number, direction: "in" | "out") => ({
      ...message(id, minute),
      messageId: `waha:false_${late}_${ref}${id}`,
      chatRef: late,
      direction,
    });
    const unread = async () => (await store.listChats()).find((c) => c.ref === late)!.unread;
    await store.save(of("n", 30, "in"));
    await store.save(of("o", 20, "out"));
    expect(await unread()).toBe(1);
    await store.save(of("p", 40, "out"));
    await store.save(of("r", 35, "in"));
    expect(await unread()).toBe(0);
    expect(await store.storedId(`waha:false_1@c.us_${ref}n`, "in")).toBe(
      of("n", 30, "in").messageId,
    );
    expect(await store.storedId(`waha:false_1@c.us_yok`, "in")).toBeNull();
    expect(await store.firstMessageAt()).toBeInstanceOf(Date);
  });

  it("Lead sahibi sohbet sahibi olur; değişince geçmiş kalır", async () => {
    const store = createStore(db, randomBytes(32));
    const chat = (await store.listChats()).find((c) => c.ref === ref)!;
    const linked = await store.linkedChats();
    expect(linked.some((c) => c.chatId === chat.id)).toBe(true);
    // İmleçten sonrası: verilen sohbet ve öncekiler gelmez.
    const rest = await store.linkedChats(linked[0]!.chatId);
    expect(rest.map((c) => c.chatId)).toEqual(linked.slice(1).map((c) => c.chatId));
    const owner = (n: string) => ({
      id: `${n}${ref}`,
      name: `Sahte ${n}`,
      email: `${n}${Date.now()}@example.invalid`,
    });
    const first = owner("a");
    await store.setOwner(chat.id, first);
    await store.setOwner(chat.id, first);
    await store.setOwner(chat.id, owner("b"));
    expect((await store.listChats()).find((c) => c.ref === ref)!.owner).toBe("Sahte b");
    const rows = await sql<{ open: boolean }>`SELECT valid_to IS NULL AS open FROM chat_owners
      WHERE chat_id = ${chat.id} ORDER BY valid_from`.execute(db);
    expect(rows.rows.map((r) => r.open)).toEqual([false, true]);

    // Eski tarihli mesajlar sahip kaydından öncedir; yeni yanıt güncel sahibe sayılır.
    await store.save({ ...message("z", 0), direction: "out", sentAt: new Date(Date.now() + 1000) });
    const history = await store.ownerHistory(chat.id);
    expect(history.map((p) => p.owner)).toEqual(["Sahte b", "Sahte a", null]);
    expect(history[0]).toMatchObject({ outbound: 1, inbound: 0, to: null });
    expect(history[1]).toMatchObject({ outbound: 0, lastOutboundAt: null });
    expect(history[2]!.inbound).toBeGreaterThan(0);
  });

  it("giriş, oturum, askı, zincirli işlem kaydı; Zoho sahibi e-postayla eşleşir", async () => {
    const authStore = createAuthStore(db);
    const auth = createAuth(authStore);
    const email = `${Date.now()}@example.invalid`;
    const password = "sahte-parola";
    // auth.setup yalnız hiç kimlik bilgisi yokken çalışır; test tekrar çalıştırılabilir ve sıradan
    // bağımsız olsun diye yönetici doğrudan oluşturulur (setup akışı auth.test.ts'te sınanır).
    expect(
      await authStore.createUser({
        email,
        name: "Sahte Yönetici",
        role: "admin",
        passwordHash: await hashPassword(password),
      }),
    ).not.toBeNull();
    const me = (await auth.user((await auth.login(email, password))!))!;
    expect(me).toMatchObject({ email, role: "admin" });

    const other = { email: `d${email}`, name: "Sahte Danışman", password, role: "agent" as const };
    expect(await auth.createUser(me, other)).toBe("created");
    expect(await auth.createUser(me, other)).toBe("exists");
    const token = (await auth.login(other.email, password))!;
    const agent = (await auth.user(token))!;
    expect(agent.role).toBe("agent");
    expect(await auth.suspendUser(me, me.id)).toBe("self");
    expect(await auth.suspendUser(me, agent.id)).toBe("ok");
    expect(await auth.user(token)).toBeNull();

    const store = createStore(db, randomBytes(32));
    const chat = (await store.listChats()).find((c) => c.ref === ref)!;
    await store.setOwner(chat.id, { id: `z${ref}`, name: "Zoho Adı", email });
    expect((await store.listChats()).find((c) => c.ref === ref)!.owner).toBe("Sahte Yönetici");

    const log = await sql<{ prev: string | null; hash: string }>`
      SELECT prev_hash AS prev, row_hash AS hash FROM audit_logs ORDER BY id`.execute(db);
    log.rows.slice(1).forEach((row, i) => expect(row.prev).toBe(log.rows[i]!.hash));
  });

  it("aynı kişi iki hatta iki sohbet olur; danışman yalnız kendisininkini görür", async () => {
    // Kurulum betiğinin yaptığı gibi ana hattın oturum adı.
    await sql`UPDATE channels SET session_name = 'default'
      WHERE id = ${CHANNEL_ID} AND session_name IS NULL`.execute(db);
    const store = createStore(db, randomBytes(32));
    const user = await sql<{ id: string }>`
      INSERT INTO users (organization_id, email, full_name)
      VALUES (${ORG_ID}, ${`h${Date.now()}@example.invalid`}, 'Sahte Hatlı') RETURNING id`.execute(
      db,
    );
    const userId = user.rows[0]!.id;
    expect(await store.createLine(userId)).toBe(true);
    expect(await store.createLine(userId)).toBe(false);
    const line = (await store.lines()).find((l) => l.userId === userId)!;
    expect(line).toMatchObject({ name: "Sahte Hatlı" });

    await store.save({ ...message("hat", 50), messageId: `waha:hat:${ref}` }, null, line.id);
    const own = await store.listChats(userId);
    expect(own).toHaveLength(1);
    expect(own[0]).toMatchObject({ ref, lineId: line.id });
    expect((await store.listChats()).filter((c) => c.ref === ref).length).toBeGreaterThan(1);
    expect(await store.chatLine(own[0]!.id)).toMatchObject({ session: line.session, userId });
    expect(await store.knownRef([ref], line.id)).toBe(ref);

    // Devir (ADR-021): sahip başka kullanıcıya geçince hat sahibi sohbeti anında kaybeder,
    // yeni sahip başkasının hattındaki sohbeti görür; sahip kaydı yoksa hat sahibi esastır.
    const next = await sql<{ id: string }>`
      INSERT INTO users (organization_id, email, full_name)
      VALUES (${ORG_ID}, ${`d${Date.now()}@example.invalid`}, 'Sahte Devir') RETURNING id`.execute(
      db,
    );
    const nextId = next.rows[0]!.id;
    const chatId = own[0]!.id;
    await sql`INSERT INTO chat_owners (organization_id, chat_id, owner_user_id, reason)
      VALUES (${ORG_ID}, ${chatId}, ${nextId}, 'transfer')`.execute(db);
    expect((await store.listChats(userId)).some((c) => c.id === chatId)).toBe(false);
    expect((await store.listChats(nextId)).map((c) => c.id)).toEqual([chatId]);
    await sql`UPDATE chat_owners SET valid_to = now() WHERE chat_id = ${chatId} AND valid_to IS NULL`.execute(
      db,
    );
    expect((await store.listChats(userId)).some((c) => c.id === chatId)).toBe(true);
    expect((await store.listChats(nextId)).some((c) => c.id === chatId)).toBe(false);
    // Hattı olmayan sohbet danışmana görünmez, yöneticiye görünür.
    const free = (await store.listChats()).find((c) => c.lineId === CHANNEL_ID)!;
    expect((await store.listChats(nextId)).some((c) => c.id === free.id)).toBe(false);
  });

  it("hat kaldırma (K45): mesaj silinmez, sohbet yöneticide kalır, kullanıcıya yeni hat açılır", async () => {
    const store = createStore(db, randomBytes(32));
    const user = await sql<{ id: string }>`
      INSERT INTO users (organization_id, email, full_name)
      VALUES (${ORG_ID}, ${`k${Date.now()}@example.invalid`}, 'Uydurma Kişi 1') RETURNING id`.execute(
      db,
    );
    const userId = user.rows[0]!.id;
    expect(await store.createLine(userId)).toBe(true);
    const line = (await store.lines()).find((l) => l.userId === userId)!;
    const kref = `k${Date.now()}@lid`;
    await store.save(
      { ...message("kaldır", 60), chatRef: kref, messageId: `waha:k:${kref}` },
      null,
      line.id,
    );
    const chatId = (await store.listChats(userId))[0]!.id;
    const before = await sql<{ n: number }>`
      SELECT count(*)::int AS n FROM messages WHERE chat_id = ${chatId}`.execute(db);

    expect(await store.archiveLine(line.id)).toEqual({ chats: 1 });
    expect(await store.archiveLine(line.id)).toBeNull();
    expect(await store.archiveLine(CHANNEL_ID)).toBeNull();
    expect((await store.lines()).some((l) => l.id === line.id)).toBe(false);
    expect((await store.archivedLines()).find((l) => l.id === line.id)).toMatchObject({
      name: "Uydurma Kişi 1",
      chats: 1,
    });
    // Geçmiş korunur; sohbet yalnız yöneticide, hattan yanıt gidemez.
    const after = await sql<{ n: number }>`
      SELECT count(*)::int AS n FROM messages WHERE chat_id = ${chatId}`.execute(db);
    expect(after.rows[0]!.n).toBe(before.rows[0]!.n);
    expect((await store.listChats()).some((c) => c.id === chatId)).toBe(true);
    expect((await store.listChats(userId)).some((c) => c.id === chatId)).toBe(false);
    expect(await store.chatLine(chatId)).toMatchObject({ userId: null });
    expect(await store.replyTarget(chatId)).toBeNull();
    // Sahip bağı çözüldüğü için aynı kullanıcıya yeni hat açılır.
    expect(await store.createLine(userId)).toBe(true);
    // Sohbetsiz kaldırılan hat arşiv listesinde görünmez.
    const empty = (await store.lines()).find((l) => l.userId === userId)!;
    expect(await store.archiveLine(empty.id)).toEqual({ chats: 0 });
    expect((await store.archivedLines()).some((l) => l.id === empty.id)).toBe(false);
  });

  it("bekleme, son yanıttan sonraki ilk gelen mesajdan başlar", async () => {
    const store = createStore(db, randomBytes(32));
    const who = `7${ref}`;
    const of = (id: string, minute: number, direction: "in" | "out") => ({
      ...message(id, minute),
      messageId: `waha:${who}:${id}`,
      chatRef: who,
      direction,
    });
    const since = async () => (await store.listChats()).find((c) => c.ref === who)!.waitingSince;
    await store.save(of("1", 1, "in"));
    expect(await since()).toEqual(of("1", 1, "in").sentAt);
    await store.save(of("2", 2, "out"));
    expect(await since()).toBeNull();
    await store.save(of("4", 4, "in"));
    await store.save(of("3", 3, "in"));
    expect(await since()).toEqual(of("3", 3, "in").sentAt);
  });

  it("eski bekleyen sohbet 200 sınırı yüzünden listeden düşmez", async () => {
    const store = createStore(db, randomBytes(32));
    const at = (who: string, minute: number, direction: "in" | "out") => ({
      ...message(who, 0),
      messageId: `waha:sinir:${who}${ref}`,
      chatRef: `${who}${ref}`,
      direction,
      sentAt: new Date(Date.UTC(2024, 0, 1, 0, minute)),
    });
    await store.save(at("bekleyen", 0, "in"));
    await store.save(at("yanitli", 1, "out"));
    for (let i = 0; i < 200; i++) await store.save(at(`dolgu${i}-`, 10 + i, "out"));
    const refs = (await store.listChats()).map((c) => c.ref);
    expect(refs).toContain(`bekleyen${ref}`);
    expect(refs).not.toContain(`yanitli${ref}`);
  }, 30_000);

  it("kullanıcı yönetimi: ad, rol, askı, son yönetici, parola sıfırlama (gerçek DB)", async () => {
    const authStore = createAuthStore(db);
    const auth = createAuth(authStore);
    // Önceki testlerin yöneticileri "son yönetici" sınamasını bozmasın (atılabilir test DB'si).
    await sql`UPDATE users SET status = 'suspended' WHERE status = 'active' AND id IN (
      SELECT a.user_id FROM role_assignments a JOIN roles r ON r.id = a.role_id
      WHERE a.valid_to IS NULL AND r.code = 'super_admin')`.execute(db);
    const tag = `${Date.now()}`;
    const make = async (n: string, role: "admin" | "agent") => {
      const email = `${n}${tag}@example.invalid`;
      const id = (await authStore.createUser({
        email,
        name: `Sahte ${n}`,
        role,
        passwordHash: await hashPassword("sahte-parola"),
      }))!;
      return { id, email, name: `Sahte ${n}`, role };
    };
    const a1 = await make("y1", "admin");
    const worker = await make("d1", "agent");
    // İşlemi yapan: başka bir kişi (kendine uygulanamaz kuralı ayrı sınanır).
    const actor = await make("i1", "agent");
    const by = { ...actor, role: "admin" as const };

    expect(await auth.suspendUser(by, by.id)).toBe("self");
    expect(await auth.suspendUser(by, a1.id)).toBe("last_admin");
    expect(await auth.updateUser(by, a1.id, { role: "agent" })).toBe("last_admin");
    expect(await auth.updateUser(by, "00000000-0000-4000-8000-00000000dead", {})).toBe("not_found");

    // Ad ve rol: ikinci yönetici varsa ilki düşürülebilir; sonuncu yine düşürülemez.
    const a2 = await make("y2", "admin");
    expect(await auth.updateUser(by, a1.id, { name: "Yeni Ad" })).toBe("ok");
    expect(await auth.updateUser(by, a1.id, { name: "Yeni Ad" })).toBe("unchanged");
    expect(await auth.updateUser(by, a1.id, { role: "agent" })).toBe("ok");
    const login = async (email: string, password = "sahte-parola") => {
      const token = await auth.login(email, password);
      return token ? await auth.user(token) : null;
    };
    expect(await login(a1.email)).toMatchObject({ name: "Yeni Ad", role: "agent" });
    expect(await auth.suspendUser(by, a2.id)).toBe("last_admin");
    expect(await auth.updateUser(by, a2.id, { role: "agent" })).toBe("last_admin");
    // Tek rol satırı açık kalır (geçmiş kapatılır, silinmez).
    const open = await sql<{ n: number }>`SELECT count(*)::int AS n FROM role_assignments
      WHERE user_id = ${a1.id} AND valid_to IS NULL`.execute(db);
    expect(open.rows[0]!.n).toBe(1);

    // Askı: oturum kapanır, giriş reddedilir; yeniden etkinleştirince girer.
    const token = (await auth.login(worker.email, "sahte-parola"))!;
    expect(await auth.user(token)).not.toBeNull();
    expect(await auth.suspendUser(by, worker.id)).toBe("ok");
    expect(await auth.suspendUser(by, worker.id)).toBe("unchanged");
    expect(await auth.user(token)).toBeNull();
    expect(await login(worker.email)).toBeNull();
    expect(await auth.enableUser(by, worker.id)).toBe("ok");
    expect(await auth.enableUser(by, worker.id)).toBe("unchanged");
    expect(await login(worker.email)).toMatchObject({ id: worker.id });

    // Parola sıfırlama: eski parola geçmez, açık oturum kapanır, yenisi girer.
    const open2 = (await auth.login(a1.email, "sahte-parola"))!;
    const reset = await auth.resetPassword(by, a1.id);
    expect(reset.result).toBe("ok");
    expect(await auth.user(open2)).toBeNull();
    expect(await login(a1.email)).toBeNull();
    expect(await login(a1.email, reset.password)).toMatchObject({ id: a1.id });
    expect(await auth.resetPassword(by, "00000000-0000-4000-8000-00000000dead")).toEqual({
      result: "not_found",
    });

    // Her işlem hedefiyle audit'e yazıldı (zincir bozulmadan).
    const audit = await sql<{ action: string }>`SELECT action FROM audit_logs
      WHERE target_id = ${a1.id} ORDER BY id`.execute(db);
    expect(audit.rows.map((r) => r.action)).toEqual(
      expect.arrayContaining(["user.rename", "user.role_change", "user.password_reset"]),
    );
  });

  it("kullanıcı takibi: bugünkü sayılar, bekleme, ilk yanıt süresi mesaj metni okumadan", async () => {
    const store = createStore(db, randomBytes(32));
    const activity = createActivityStore(db);
    const email = `t${Date.now()}@example.invalid`;
    const id = (await createAuthStore(db).createUser({
      email,
      name: "Sahte Takip",
      role: "agent",
      passwordHash: await hashPassword("sahte-parola"),
    }))!;
    expect(await store.createLine(id)).toBe(true);
    const line = (await store.lines()).find((l) => l.userId === id)!;
    const who = `9${ref}`;
    // Mesajlar Türkiye gününün BAŞLANGICINDAN en az 10 dk sonraya sabitlenir: gece yarısından hemen
    // sonra koşan CI'da (UTC 21:00) -240 sn önceki güne düşüp sayıyı bozmasın. Alt sınırlı "bugün"
    // sorgusu için gelecekteki zaman sorun değildir.
    const dayStart = await sql<{ t: Date }>`
      SELECT (date_trunc('day', now() AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul') AS t`.execute(
      db,
    );
    const now = Math.max(Date.now(), dayStart.rows[0]!.t.getTime() + 600_000);
    const at = (n: string, direction: "in" | "out", secondsAgo: number): ChatMessage => ({
      ...message(n, 0),
      messageId: `waha:takip:${n}${ref}`,
      chatRef: who,
      direction,
      sentAt: new Date(now - secondsAgo * 1000),
    });
    // Gelen (-240 sn), yanıt (-180 sn): ilk yanıt 60 sn. Sonra iki gelen: tek bekleme dönemi.
    for (const m of [
      at("1", "in", 240),
      at("2", "out", 180),
      at("3", "in", 120),
      at("4", "in", 90),
    ]) {
      await store.save(m, null, line.id);
    }
    const mine = (await store.listChats(id)).filter((c) => c.ref === who);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.waitingSince).toEqual(at("3", "in", 120).sentAt);

    const people = await activity.people();
    expect(people.find((p) => p.id === id)).toMatchObject({ suspended: false, role: "agent" });
    const today = (await activity.today()).get(line.id);
    // Gece yarısını (Türkiye) tam bu saniyelerde aşan çalışma nadir bir sahte hata verir.
    expect(today).toEqual({ sent: 1, received: 3 });
    expect((await activity.openChats()).get(line.id)).toBe(1);
    expect(Math.round((await activity.firstResponse()).get(line.id)!)).toBe(60);
  });

  it("ilk aktarım (K40): yalnız gelen, eski → yeni, sınır anına kadar kaydedilenler", async () => {
    const store = createStore(db, randomBytes(32));
    const who = `${Date.now()}k40@lid`;
    const msg = (id: string, minute: number, direction: "in" | "out"): ChatMessage => ({
      ...message(id, minute),
      messageId: `waha:${who}:${id}`,
      chatRef: who,
      direction,
      text: `sahte ${id}`,
    });
    await store.save(msg("2", 2, "in"));
    await store.save(msg("1", 1, "in"));
    await store.save(msg("o", 3, "out"));
    const chat = (await store.listChats()).find((c) => c.ref === who)!;
    const now = await sql<{ t: Date }>`SELECT clock_timestamp() AS t`.execute(db);
    const cutoff = now.rows[0]!.t;
    await new Promise((r) => setTimeout(r, 20));
    await store.save(msg("3", 4, "in"));
    const { name, messages } = await store.firstInbound(chat.id, cutoff, 10);
    expect(name).toBe("Sahte Kişi");
    expect(messages.map((m) => m.text)).toEqual(["sahte 1", "sahte 2"]);
    expect(messages[0]!.media).toBeNull();
    // Sınır DB saatinden alınır: kayıtlar DB saatiyle yazılır, Docker VM saati ana makineden
    // saniyenin altında kayabilir (aralıklı kırılmanın nedeni).
    const after = await sql<{ t: Date }>`SELECT clock_timestamp() AS t`.execute(db);
    // Sonradan kaydedilen "3" de yeni sınırda içeri alınır (sınır dışında kalmaz).
    expect(
      (await store.firstInbound(chat.id, after.rows[0]!.t, 10)).messages.map((m) => m.text),
    ).toEqual(["sahte 1", "sahte 2", "sahte 3"]);
  });

  it("dbNow: DB saatiyle alınan sınır az önce kaydedilen mesajı dışarıda bırakmaz", async () => {
    const store = createStore(db, randomBytes(32));
    const who = `${Date.now()}dbnow@lid`;
    await store.save({
      ...message("db", 1),
      messageId: `waha:${who}:db`,
      chatRef: who,
      direction: "in",
    });
    const chat = (await store.listChats()).find((c) => c.ref === who)!;
    const at = await store.dbNow();
    expect((await store.firstInbound(chat.id, at, 10)).messages).toHaveLength(1);
    // Sınırdan sonra kaydedilen mesaj dışarıda kalır.
    await store.save({
      ...message("db2", 2),
      messageId: `waha:${who}:db2`,
      chatRef: who,
      direction: "in",
    });
    expect((await store.firstInbound(chat.id, at, 10)).messages).toHaveLength(1);
  });

  it("izgi_app mesajı güncelleyemez ve silemez", async () => {
    for (const statement of [sql`UPDATE messages SET content = 'x'`, sql`DELETE FROM messages`]) {
      await expect(
        db.transaction().execute(async (tx) => {
          await sql`SET LOCAL ROLE izgi_app`.execute(tx);
          await statement.execute(tx);
        }),
      ).rejects.toMatchObject({ code: "42501" });
    }
  });
});
