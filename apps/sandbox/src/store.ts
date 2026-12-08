import { sql, type Kysely } from "kysely";

import { decryptContent, encryptContent } from "./crypto.js";
import type { ChatMessage } from "./waha-event.js";

/** Sandbox'ın tek kuruluşu ve tek hattı (scripts/setup.mjs oluşturur). Gövdeden alınmaz. */
export const ORG_ID = "00000000-0000-4000-8000-000000000001";
export const CHANNEL_ID = "00000000-0000-4000-8000-000000000002";

export interface ChatSummary {
  id: string;
  ref: string;
  name: string | null;
  lastAt: Date;
  count: number;
  lead: string | null;
  leadId: string | null;
  unread: number;
  preview: string | null;
  lastDirection: "in" | "out";
}

export interface StoredMessage {
  direction: "in" | "out";
  type: string;
  text: string | null;
  sentAt: Date;
}

export interface SandboxStore {
  /** true: yeni satır; false: tekrar gelen olay. */
  save(message: ChatMessage): Promise<boolean>;
  listChats(): Promise<ChatSummary[]>;
  listMessages(chatId: string): Promise<StoredMessage[]>;
  /** Karşı tarafın başlattığı, henüz Lead'e bağlanmamış sohbetler. */
  unlinkedChats(): Promise<{ id: string; ref: string; name: string | null }[]>;
  linkLead(chatId: string, lead: { id: string; name: string }): Promise<void>;
  markRead(chatId: string): Promise<void>;
  /** Yanıt verilebilecek kimlik: yalnızca size yazmış sohbet, yoksa null. */
  replyTarget(chatId: string): Promise<string | null>;
}

export function createStore(db: Kysely<unknown>, contentKey: Buffer): SandboxStore {
  const open = (content: string | null): string | null => {
    if (content === null) return null;
    try {
      return decryptContent(content, contentKey);
    } catch {
      return "[içerik çözülemedi: anahtar farklı]";
    }
  };

  return {
    async save(m) {
      return db.transaction().execute(async (tx) => {
        const contact = await sql<{ id: string }>`
          INSERT INTO contacts (organization_id, wa_id, wa_name)
          VALUES (${ORG_ID}, ${m.chatRef}, ${m.name})
          ON CONFLICT (organization_id, wa_id) WHERE wa_id IS NOT NULL
          DO UPDATE SET wa_name = COALESCE(EXCLUDED.wa_name, contacts.wa_name)
          RETURNING id`.execute(tx);
        const chat = await sql<{ id: string }>`
          INSERT INTO chats (organization_id, channel_id, contact_id)
          VALUES (${ORG_ID}, ${CHANNEL_ID}, ${contact.rows[0]!.id})
          ON CONFLICT (channel_id, contact_id) DO UPDATE SET status = chats.status
          RETURNING id`.execute(tx);
        const chatId = chat.rows[0]!.id;
        const content = m.text === null ? null : encryptContent(m.text, contentKey);
        const sentAt = m.sentAt.toISOString();
        // messages append-only: tekrar gelen olay güncellemez, atlanır.
        const inserted = await sql<{ id: string }>`
          INSERT INTO messages (organization_id, chat_id, wa_message_id, direction, message_type, content, sent_at)
          VALUES (${ORG_ID}, ${chatId}, ${m.messageId}, ${m.direction}, ${m.type}, ${content}, ${sentAt}::timestamptz)
          ON CONFLICT (wa_message_id) DO NOTHING
          RETURNING id`.execute(tx);
        if (inserted.rows.length === 0) return false;
        // GREATEST: sıra dışı gelen eski mesaj zamanı geri almaz.
        const column = sql.ref(m.direction === "in" ? "last_inbound_at" : "last_outbound_at");
        // Telefondan veya panelden yanıt verildiyse sohbet okunmuş sayılır.
        const unread = m.direction === "in" ? sql`unread_count + 1` : sql`0`;
        await sql`UPDATE chats SET ${column} = GREATEST(${column}, ${sentAt}::timestamptz),
          unread_count = ${unread} WHERE id = ${chatId}`.execute(tx);
        return true;
      });
    },

    async listChats() {
      const { rows } = await sql<ChatSummary & { content: string | null }>`
        SELECT c.id, k.wa_id AS ref, k.wa_name AS name, c.unread_count AS unread,
               last.sent_at AS "lastAt", last.direction AS "lastDirection", last.content,
               (SELECT count(*)::int FROM messages m WHERE m.chat_id = c.id) AS count,
               p.full_name AS lead, p.zoho_id AS "leadId"
        FROM chats c
        JOIN contacts k ON k.id = c.contact_id
        JOIN LATERAL (
          SELECT sent_at, direction, content FROM messages m WHERE m.chat_id = c.id
          ORDER BY sent_at DESC, created_at DESC, id DESC LIMIT 1
        ) last ON true
        LEFT JOIN chat_patient_links l ON l.chat_id = c.id AND l.valid_to IS NULL
        LEFT JOIN patients p ON p.id = l.patient_id
        WHERE c.channel_id = ${CHANNEL_ID}
        ORDER BY last.sent_at DESC
        LIMIT 200`.execute(db);
      return rows.map(({ content, ...chat }) => ({
        ...chat,
        preview: open(content)?.slice(0, 80) ?? null,
      }));
    },

    async markRead(chatId) {
      await sql`UPDATE chats SET unread_count = 0
        WHERE id = ${chatId} AND channel_id = ${CHANNEL_ID} AND unread_count > 0`.execute(db);
    },

    async replyTarget(chatId) {
      const { rows } = await sql<{ ref: string }>`
        SELECT k.wa_id AS ref FROM chats c JOIN contacts k ON k.id = c.contact_id
        WHERE c.id = ${chatId} AND c.channel_id = ${CHANNEL_ID}
          AND EXISTS (SELECT 1 FROM messages m WHERE m.chat_id = c.id AND m.direction = 'in')`.execute(
        db,
      );
      return rows[0]?.ref ?? null;
    },

    async unlinkedChats() {
      const { rows } = await sql<{ id: string; ref: string; name: string | null }>`
        SELECT c.id, k.wa_id AS ref, k.wa_name AS name
        FROM chats c JOIN contacts k ON k.id = c.contact_id
        WHERE c.channel_id = ${CHANNEL_ID}
          AND NOT EXISTS (SELECT 1 FROM chat_patient_links l
                          WHERE l.chat_id = c.id AND l.valid_to IS NULL)
          AND (SELECT m.direction FROM messages m WHERE m.chat_id = c.id
               ORDER BY m.sent_at, m.created_at LIMIT 1) = 'in'
        ORDER BY c.created_at DESC LIMIT 50`.execute(db);
      return rows;
    },

    async linkLead(chatId, lead) {
      await db.transaction().execute(async (tx) => {
        const patient = await sql<{ id: string }>`
          INSERT INTO patients (organization_id, zoho_module, zoho_id, full_name)
          VALUES (${ORG_ID}, 'Leads', ${lead.id}, ${lead.name})
          ON CONFLICT (organization_id, zoho_module, zoho_id)
          DO UPDATE SET full_name = EXCLUDED.full_name
          RETURNING id`.execute(tx);
        await sql`
          INSERT INTO chat_patient_links (organization_id, chat_id, patient_id, link_reason)
          VALUES (${ORG_ID}, ${chatId}, ${patient.rows[0]!.id}, 'phone_match')
          ON CONFLICT (chat_id) WHERE valid_to IS NULL DO NOTHING`.execute(tx);
      });
    },

    async listMessages(chatId) {
      const { rows } = await sql<StoredMessage & { content: string | null }>`
        SELECT * FROM (
          SELECT direction, message_type AS type, content, sent_at AS "sentAt", created_at, id
          FROM messages WHERE organization_id = ${ORG_ID} AND chat_id = ${chatId}
          ORDER BY sent_at DESC, created_at DESC, id DESC
          LIMIT 200
        ) latest ORDER BY "sentAt", created_at, id`.execute(db);
      return rows.map((r) => ({
        direction: r.direction,
        type: r.type,
        text: open(r.content),
        sentAt: r.sentAt,
      }));
    },
  };
}
