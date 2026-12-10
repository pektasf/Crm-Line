/*
 * İç not, etiket ve hazır yanıt kayıtları (ADR-015, K38). Not metni AES-256-GCM ile şifreli
 * saklanır; notlar WhatsApp'a ve Zoho'ya hiçbir yoldan gitmez.
 */
import { sql, type Kysely } from "kysely";

import { decryptContent, encryptContent } from "./crypto.js";
import { ORG_ID } from "./store.js";

export const NOTE_MAX = 2000;
export const TAG_NAME_MAX = 32;
export const CANNED_TITLE_MAX = 60;
export const CANNED_BODY_MAX = 1000;
export const TAG_COLORS = ["green", "blue", "amber", "red", "violet", "gray"] as const;
export type TagColor = (typeof TAG_COLORS)[number];
export type NoteVisibility = "team" | "admin";

export interface NoteRow {
  id: string;
  chatId: string;
  authorId: string;
  author: string;
  visibility: NoteVisibility;
  text: string;
  createdAt: Date;
}

export interface TagRow {
  id: string;
  name: string;
  color: TagColor;
}

export interface CannedRow {
  id: string;
  /** null: ortak. */
  ownerId: string | null;
  title: string;
  body: string;
}

export interface NotesStore {
  /** includeAdminNotes=false: yalnız 'team' notları. Silinenler gelmez. Eskiden yeniye. */
  listNotes(chatId: string, includeAdminNotes: boolean): Promise<NoteRow[]>;
  addNote(note: {
    chatId: string;
    authorId: string;
    visibility: NoteVisibility;
    text: string;
  }): Promise<string>;
  /** Silinmemiş notun bağlamı; yoksa null. */
  noteContext(
    noteId: string,
  ): Promise<{ chatId: string; authorId: string; visibility: NoteVisibility } | null>;
  /** Yumuşak silme; true: bu çağrı sildi. */
  deleteNote(noteId: string): Promise<boolean>;

  listTags(): Promise<TagRow[]>;
  /** null: aynı adlı etiket var. */
  createTag(input: { name: string; color: TagColor; userId: string }): Promise<string | null>;
  archiveTag(tagId: string): Promise<boolean>;
  /** Arşivli olmayan etiketlerin sohbetlere dağılımı. */
  tagIdsByChat(): Promise<Map<string, string[]>>;
  /** false: etiket yok veya arşivli. Zaten ekliyse de true. */
  addChatTag(chatId: string, tagId: string, userId: string): Promise<boolean>;
  removeChatTag(chatId: string, tagId: string): Promise<void>;

  /** Ortak olanlar ile kullanıcının kendi yanıtları. */
  listCanned(userId: string): Promise<CannedRow[]>;
  createCanned(input: { ownerId: string | null; title: string; body: string }): Promise<string>;
  cannedContext(id: string): Promise<{ ownerId: string | null } | null>;
  archiveCanned(id: string): Promise<boolean>;
}

export function createNotesStore(db: Kysely<unknown>, key: Buffer): NotesStore {
  const open = (stored: string): string => {
    try {
      return decryptContent(stored, key);
    } catch {
      return "[içerik çözülemedi: anahtar farklı]";
    }
  };

  return {
    async listNotes(chatId, includeAdminNotes) {
      const { rows } = await sql<{
        id: string;
        chatId: string;
        authorId: string;
        author: string;
        visibility: NoteVisibility;
        body: string;
        createdAt: Date;
      }>`
        SELECT n.id, n.chat_id AS "chatId", n.author_user_id AS "authorId",
               u.full_name AS author, n.visibility, n.body_enc AS body, n.created_at AS "createdAt"
        FROM chat_notes n JOIN users u ON u.id = n.author_user_id
        WHERE n.chat_id = ${chatId} AND n.deleted_at IS NULL
          AND (n.visibility = 'team' OR ${includeAdminNotes}::boolean)
        ORDER BY n.created_at, n.id`.execute(db);
      return rows.map(({ body, ...n }) => ({ ...n, text: open(body) }));
    },

    async addNote({ chatId, authorId, visibility, text }) {
      const { rows } = await sql<{ id: string }>`
        INSERT INTO chat_notes (organization_id, chat_id, author_user_id, body_enc, visibility)
        VALUES (${ORG_ID}, ${chatId}, ${authorId}, ${encryptContent(text, key)}, ${visibility})
        RETURNING id`.execute(db);
      return rows[0]!.id;
    },

    async noteContext(noteId) {
      const { rows } = await sql<{
        chatId: string;
        authorId: string;
        visibility: NoteVisibility;
      }>`
        SELECT chat_id AS "chatId", author_user_id AS "authorId", visibility
        FROM chat_notes WHERE id = ${noteId} AND deleted_at IS NULL`.execute(db);
      return rows[0] ?? null;
    },

    async deleteNote(noteId) {
      const { rows } = await sql`
        UPDATE chat_notes SET deleted_at = now()
        WHERE id = ${noteId} AND deleted_at IS NULL RETURNING id`.execute(db);
      return rows.length > 0;
    },

    async listTags() {
      const { rows } = await sql<TagRow>`
        SELECT id, name, color FROM tags
        WHERE organization_id = ${ORG_ID} AND archived_at IS NULL
        ORDER BY lower(name), id`.execute(db);
      return rows;
    },

    async createTag({ name, color, userId }) {
      const { rows } = await sql<{ id: string }>`
        INSERT INTO tags (organization_id, name, color, created_by)
        VALUES (${ORG_ID}, ${name}, ${color}, ${userId})
        ON CONFLICT (organization_id, lower(name)) WHERE archived_at IS NULL DO NOTHING
        RETURNING id`.execute(db);
      return rows[0]?.id ?? null;
    },

    async archiveTag(tagId) {
      const { rows } = await sql`
        UPDATE tags SET archived_at = now()
        WHERE id = ${tagId} AND organization_id = ${ORG_ID} AND archived_at IS NULL
        RETURNING id`.execute(db);
      return rows.length > 0;
    },

    async tagIdsByChat() {
      const { rows } = await sql<{ chatId: string; tagIds: string[] }>`
        SELECT ct.chat_id AS "chatId", array_agg(ct.tag_id ORDER BY lower(t.name), t.id) AS "tagIds"
        FROM chat_tags ct JOIN tags t ON t.id = ct.tag_id
        WHERE t.archived_at IS NULL AND t.organization_id = ${ORG_ID}
        GROUP BY ct.chat_id`.execute(db);
      return new Map(rows.map((r) => [r.chatId, r.tagIds]));
    },

    async addChatTag(chatId, tagId, userId) {
      const { rows } = await sql`
        INSERT INTO chat_tags (chat_id, tag_id, added_by)
        SELECT ${chatId}::uuid, t.id, ${userId}::uuid FROM tags t
        WHERE t.id = ${tagId} AND t.organization_id = ${ORG_ID} AND t.archived_at IS NULL
        ON CONFLICT (chat_id, tag_id) DO NOTHING RETURNING tag_id`.execute(db);
      if (rows.length > 0) return true;
      const exists = await sql`
        SELECT 1 FROM chat_tags ct JOIN tags t ON t.id = ct.tag_id
        WHERE ct.chat_id = ${chatId} AND ct.tag_id = ${tagId} AND t.archived_at IS NULL`.execute(
        db,
      );
      return exists.rows.length > 0;
    },

    async removeChatTag(chatId, tagId) {
      await sql`DELETE FROM chat_tags WHERE chat_id = ${chatId} AND tag_id = ${tagId}`.execute(db);
    },

    async listCanned(userId) {
      const { rows } = await sql<CannedRow>`
        SELECT id, owner_user_id AS "ownerId", title, body FROM canned_replies
        WHERE organization_id = ${ORG_ID} AND archived_at IS NULL
          AND (owner_user_id IS NULL OR owner_user_id = ${userId})
        ORDER BY (owner_user_id IS NOT NULL), lower(title), id`.execute(db);
      return rows;
    },

    async createCanned({ ownerId, title, body }) {
      const { rows } = await sql<{ id: string }>`
        INSERT INTO canned_replies (organization_id, owner_user_id, title, body)
        VALUES (${ORG_ID}, ${ownerId}, ${title}, ${body}) RETURNING id`.execute(db);
      return rows[0]!.id;
    },

    async cannedContext(id) {
      const { rows } = await sql<{ ownerId: string | null }>`
        SELECT owner_user_id AS "ownerId" FROM canned_replies
        WHERE id = ${id} AND organization_id = ${ORG_ID} AND archived_at IS NULL`.execute(db);
      return rows[0] ?? null;
    },

    async archiveCanned(id) {
      const { rows } = await sql`
        UPDATE canned_replies SET archived_at = now()
        WHERE id = ${id} AND archived_at IS NULL RETURNING id`.execute(db);
      return rows.length > 0;
    },
  };
}
