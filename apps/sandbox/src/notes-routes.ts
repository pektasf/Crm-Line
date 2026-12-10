/*
 * İç not, etiket ve hazır yanıt uçları (ADR-015). Oturum denetimi app.ts'teki onRequest'tedir;
 * burada sohbetin mevcut sahibi (yoksa hat danışmanı) ve görünürlük denetlenir. Erişimi olmayana
 * 404 döner (sohbetin varlığı sızmaz). Audit kaydına metin yazılmaz.
 */
import type { FastifyInstance, FastifyRequest } from "fastify";

import type { CannedView, NotesView, TagView } from "./api-types.js";
import type { User } from "./auth-store.js";
import type { Auth } from "./auth.js";
import type { Changes } from "./changes.js";
import {
  CANNED_BODY_MAX,
  CANNED_TITLE_MAX,
  NOTE_MAX,
  TAG_COLORS,
  TAG_NAME_MAX,
  type NotesStore,
  type TagColor,
} from "./notes-store.js";
import type { ChatTarget } from "./store.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface NotesRouteDeps {
  notes: NotesStore;
  chatLine: (chatId: string) => Promise<ChatTarget | null>;
  audit: Auth["audit"];
  body: (raw: unknown) => Record<string, unknown>;
  userOf: (request: FastifyRequest) => User;
  changes?: Changes | undefined;
}

const uuid = (v: unknown) => (typeof v === "string" && UUID.test(v) ? v : null);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export function registerNotesRoutes(app: FastifyInstance, deps: NotesRouteDeps): void {
  const { notes } = deps;
  const changed = () => deps.changes?.notify();
  const params = (request: FastifyRequest) => request.params as Record<string, unknown>;

  /**
   * Erişim, sohbetin MEVCUT sahibine (chat_owners, valid_to IS NULL) bağlıdır; sahip yoksa
   * hattın danışmanı yedektir. Eski sahip erişemez. Yönetici her sohbete erişir.
   * read: sohbeti ve notlarını görür. line: hattın danışmanı (sahip değilse yazma 403, okuma 404).
   */
  const access = async (user: User, chatId: string | null) => {
    if (!chatId) return null;
    const target = await deps.chatLine(chatId);
    if (!target) return null;
    if (user.role === "admin") return { read: true, line: true };
    const owner = await notes.currentOwnerId(chatId);
    const line = target.userId === user.id;
    return { read: owner ? owner === user.id : line, line };
  };
  const reach = async (user: User, chatId: string | null) => !!(await access(user, chatId))?.read;

  // ---- İç not -----------------------------------------------------------------------------
  app.get("/api/chats/:id/notes", async (request, reply): Promise<NotesView | undefined> => {
    const user = deps.userOf(request);
    const chatId = uuid(params(request).id);
    if (!(await reach(user, chatId))) return reply.code(404).send();
    const rows = await notes.listNotes(chatId!, user.role === "admin");
    return {
      // Yazma yetkisi okumayla aynıdır (sahip, sahipsizse hat danışmanı, yönetici).
      canWrite: true,
      notes: rows.map((n) => ({
        id: n.id,
        author: n.author,
        mine: n.authorId === user.id,
        visibility: n.visibility,
        text: n.text,
        createdAt: n.createdAt.toISOString(),
      })),
    };
  });

  app.post("/api/chats/:id/notes", async (request, reply) => {
    const user = deps.userOf(request);
    const chatId = uuid(params(request).id);
    const granted = await access(user, chatId);
    // Hattı kendisinin olup sahibi başkası olan danışman sohbeti bilir: 403. Diğerleri: 404.
    if (!granted || (!granted.read && !granted.line)) return reply.code(404).send();
    if (!granted.read) {
      return reply.code(403).send({
        code: "not_owner",
        message: "Notu yalnız sohbetin sahibi veya yönetici yazar.",
      });
    }
    const input = deps.body(request.body);
    const visibility = input.visibility === "admin" ? "admin" : "team";
    // Danışman yalnız ekip notu yazar.
    if (visibility === "admin" && user.role !== "admin") {
      return reply.code(403).send({ code: "forbidden" });
    }
    const text = str(input.text);
    if (!text || text.length > NOTE_MAX) {
      return reply
        .code(400)
        .send({ code: "invalid_note", message: `Not 1-${NOTE_MAX} karakter olmalı.` });
    }
    const id = await notes.addNote({ chatId: chatId!, authorId: user.id, visibility, text });
    await deps.audit(user, "note.create", chatId!);
    changed();
    return reply.code(201).send({ id });
  });

  // Not silme ucu yoktur: notlar silinmez (ürün sahibi kararı 2026-12-10, ADR-015).

  // ---- Etiket -----------------------------------------------------------------------------
  app.get("/api/tags", async (): Promise<TagView[]> => notes.listTags());

  app.post("/api/tags", async (request, reply) => {
    const user = deps.userOf(request);
    if (user.role !== "admin") return reply.code(403).send({ code: "forbidden" });
    const input = deps.body(request.body);
    const name = str(input.name);
    const color = (input.color ?? "green") as TagColor;
    if (!name || name.length > TAG_NAME_MAX || !TAG_COLORS.includes(color)) {
      return reply.code(400).send({
        code: "invalid_tag",
        message: `Ad 1-${TAG_NAME_MAX} karakter, renk geçerli olmalı.`,
      });
    }
    const id = await notes.createTag({ name, color, userId: user.id });
    if (!id) return reply.code(409).send({ code: "tag_exists", message: "Bu adlı etiket var." });
    await deps.audit(user, "tag.create");
    changed();
    return reply.code(201).send({ id });
  });

  app.patch("/api/tags/:id", async (request, reply) => {
    const user = deps.userOf(request);
    if (user.role !== "admin") return reply.code(403).send({ code: "forbidden" });
    const id = uuid(params(request).id);
    if (deps.body(request.body).archived !== true) return reply.code(400).send({ code: "invalid" });
    if (!id || !(await notes.archiveTag(id))) return reply.code(404).send();
    await deps.audit(user, "tag.archive");
    changed();
    return {};
  });

  app.put("/api/chats/:id/tags/:tagId", async (request, reply) => {
    const user = deps.userOf(request);
    const chatId = uuid(params(request).id);
    const tagId = uuid(params(request).tagId);
    if (!(await reach(user, chatId)) || !tagId) return reply.code(404).send();
    if (!(await notes.addChatTag(chatId!, tagId, user.id))) return reply.code(404).send();
    await deps.audit(user, "chat.tag_add", chatId!);
    changed();
    return {};
  });

  app.delete("/api/chats/:id/tags/:tagId", async (request, reply) => {
    const user = deps.userOf(request);
    const chatId = uuid(params(request).id);
    const tagId = uuid(params(request).tagId);
    if (!(await reach(user, chatId)) || !tagId) return reply.code(404).send();
    await notes.removeChatTag(chatId!, tagId);
    await deps.audit(user, "chat.tag_remove", chatId!);
    changed();
    return reply.code(204).send();
  });

  // ---- Hazır yanıt (yalnız kutuya konur; gönderim her zaman elle, K16) -------------------
  app.get("/api/canned", async (request): Promise<CannedView[]> => {
    const user = deps.userOf(request);
    return (await notes.listCanned(user.id)).map(({ id, ownerId, title, body }) => ({
      id,
      shared: ownerId === null,
      title,
      body,
    }));
  });

  app.post("/api/canned", async (request, reply) => {
    const user = deps.userOf(request);
    const input = deps.body(request.body);
    const shared = input.shared === true;
    // Ortak yanıtı yalnız yönetici oluşturur.
    if (shared && user.role !== "admin") return reply.code(403).send({ code: "forbidden" });
    const title = str(input.title);
    const body = str(input.body);
    if (!title || title.length > CANNED_TITLE_MAX || !body || body.length > CANNED_BODY_MAX) {
      return reply.code(400).send({
        code: "invalid_canned",
        message: `Başlık 1-${CANNED_TITLE_MAX}, metin 1-${CANNED_BODY_MAX} karakter olmalı.`,
      });
    }
    const id = await notes.createCanned({ ownerId: shared ? null : user.id, title, body });
    await deps.audit(user, "canned.create");
    changed();
    return reply.code(201).send({ id });
  });

  app.delete("/api/canned/:id", async (request, reply) => {
    const user = deps.userOf(request);
    const id = uuid(params(request).id);
    const found = id ? await notes.cannedContext(id) : null;
    // Ortak: yönetici. Kişisel: yalnız sahibi (yönetici de başkasınınkini görmez).
    const allowed =
      found && (found.ownerId === null ? user.role === "admin" : found.ownerId === user.id);
    if (!allowed) return reply.code(404).send();
    if (await notes.archiveCanned(id!)) {
      await deps.audit(user, "canned.archive");
      changed();
    }
    return reply.code(204).send();
  });
}
