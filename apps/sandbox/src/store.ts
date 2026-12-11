import { randomBytes } from "node:crypto";

import { sql, type Kysely } from "kysely";

import { decryptContent, encryptContent } from "./crypto.js";
import type { FieldJobStore } from "./field-sync.js";
import type { TransferSource } from "./first-transfer.js";
import type { StoredMedia } from "./media.js";
import type { ChatMessage, Delivery } from "./waha-event.js";

/** Sandbox'ın tek kuruluşu ve tek hattı (scripts/setup.mjs oluşturur). Gövdeden alınmaz. */
export const ORG_ID = "00000000-0000-4000-8000-000000000001";
export const CHANNEL_ID = "00000000-0000-4000-8000-000000000002";

export interface Line {
  id: string;
  /** WAHA oturum adı. */
  session: string;
  /** Hattın danışmanı; ana hatta null olabilir. */
  userId: string | null;
  name: string;
}

/** Kaldırılmış (arşivlenmiş) hat (K45). Geçmiş sohbetler silinmez; yalnız yönetici görür. */
export interface ArchivedLine {
  id: string;
  /** Kaldırıldığı andaki ad (sahibin adı); sahip bağı kaldırmada çözülür. */
  name: string;
  archivedAt: Date;
  /** Hattaki sohbet sayısı. */
  chats: number;
}

/** Kaldırılan hattın channels.status değeri (0001: değer listesi yok, serbest metin). */
export const ARCHIVED_STATUS = "archived";

export interface ChatTarget {
  ref: string;
  session: string;
  userId: string | null;
}

export interface ChatSummary {
  id: string;
  lineId: string;
  ref: string;
  name: string | null;
  lastAt: Date;
  count: number;
  lead: string | null;
  leadId: string | null;
  unread: number;
  preview: string | null;
  lastDirection: "in" | "out";
  /** Son yanıttan sonraki ilk gelen mesaj; yanıt bekleyen yoksa null. */
  waitingSince: Date | null;
  /** Zoho Lead sahibinden gelen sohbet sahibi. */
  owner: string | null;
  /** Zoho alan yazımı bekliyorsa son hata kodu. */
  syncError: string | null;
}

export interface StoredMessage {
  id: string;
  /** İndirilmiş medyanın türü; metinde veya alınamayan medyada null. */
  mime: string | null;
  fileName: string | null;
  delivery: Delivery | null;
  direction: "in" | "out";
  type: string;
  text: string | null;
  sentAt: Date;
}

export interface OwnerPeriod {
  owner: string | null;
  from: Date | null;
  to: Date | null;
  inbound: number;
  outbound: number;
  lastOutboundAt: Date | null;
}

export interface SandboxStore extends FieldJobStore, TransferSource {
  /** Veritabanı saati: `created_at` ile karşılaştırılacak sınırlar buradan alınır (saat kayması). */
  dbNow(): Promise<Date>;
  /** Sahiplik dönemleri (yeniden eskiye) ve her dönemde sohbetteki mesajlar. */
  ownerHistory(chatId: string): Promise<OwnerPeriod[]>;
  /** Açılışta: yarım kalan işleri geri alır, işi olmayan bağlı sohbetlere iş açar. */
  recoverFieldJobs(): Promise<void>;
  /** true: yeni satır; false: tekrar gelen olay. */
  save(message: ChatMessage, media?: StoredMedia | null, channelId?: string): Promise<boolean>;
  lines(): Promise<Line[]>;
  /** Danışmana hat açar; kullanıcı yoksa veya hattı varsa false. */
  createLine(userId: string): Promise<boolean>;
  /**
   * Hattı kaldırır (K45): satır silinmez, `status = 'archived'` olur, sahip bağı (owner_user_id)
   * çözülür ve adı display_name'e yazılır; böylece kullanıcıya yeni hat açılabilir ve hattın
   * sohbetlerini yalnız yönetici görür (ADR-021). Mesaj ve sohbet satırlarına dokunulmaz.
   * Ana hat (CHANNEL_ID), bilinmeyen veya zaten kaldırılmış hat için null.
   */
  archiveLine(lineId: string): Promise<{ chats: number } | null>;
  /** Kaldırılmış ve en az bir sohbeti olan hatlar (yeniden eskiye); sohbetsiz olan listelenmez. */
  archivedLines(): Promise<ArchivedLine[]>;
  saveDelivery(messageId: string, status: Delivery): Promise<void>;
  /** Hattaki en eski kayıtlı mesajın zamanı; hiç yoksa null. */
  firstMessageAt(channelId?: string): Promise<Date | null>;
  /** Mesaj kayıtlıysa saklanan kimliği (sohbet kimliği @lid/@c.us farklı olsa da). */
  storedId(messageId: string, direction: "in" | "out", channelId?: string): Promise<string | null>;
  mediaOf(
    messageId: string,
  ): Promise<{ key: string; mime: string; fileName: string | null; chatId?: string } | null>;
  /**
   * userId verilirse yalnızca o danışmanın sohbetleri (ADR-021): hattı olan sohbetlerde mevcut
   * sahip (chat_owners, valid_to IS NULL, kullanıcı sahipli) esastır; sahip yoksa hat sahibi.
   * Hattı olmayan sohbet yalnız userId verilmeden (yönetici) gelir.
   */
  listChats(userId?: string): Promise<ChatSummary[]>;
  listMessages(chatId: string): Promise<StoredMessage[]>;
  /** Karşı tarafın başlattığı, henüz Lead'e bağlanmamış sohbetler. */
  unlinkedChats(): Promise<{ id: string; ref: string; name: string | null; session?: string }[]>;
  linkLead(chatId: string, lead: { id: string; name: string }): Promise<void>;
  /** Lead'e bağlı sohbetler: kimlik sırasıyla, verilen kimlikten sonraki bir sayfa (OWNER_PAGE). */
  linkedChats(after?: string): Promise<{ chatId: string; leadId: string }[]>;
  /** Sahip değiştiyse öncekini kapatıp yenisini yazar. */
  setOwner(chatId: string, owner: { id: string; name: string; email: string }): Promise<void>;
  markRead(chatId: string): Promise<void>;
  /** Yanıt verilebilecek hedef: yalnızca size yazmış ve hattı kaldırılmamış sohbet, yoksa null. */
  replyTarget(chatId: string): Promise<ChatTarget | null>;
  chatLine(chatId: string): Promise<ChatTarget | null>;
  /** Verilen kimliklerden o hatta sohbeti zaten olanı (öncelik sırasıyla); yoksa null. */
  knownRef(refs: string[], channelId?: string): Promise<string | null>;
}

/** Sahip eşitlemesinin tur başına sohbet sayısı. */
export const OWNER_PAGE = 50;

/** Durum sırası: yalnızca en ileri olan gösterilir; sırasız olay geri almaz. */
const RANKS: Delivery[] = ["failed", "sent", "delivered", "read", "played"];

/** Sohbet için bekleyen iş yoksa açar. Çalışan iş varken açılır: sonradan gelen mesaj kaçmaz. */
const ensureFieldJob = (chatId: string) => sql`
  INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status, next_attempt_at)
  SELECT ${ORG_ID}::uuid, ${chatId}::uuid, 'write_fields', 'pending', now()
  WHERE NOT EXISTS (SELECT 1 FROM zoho_sync_jobs
    WHERE chat_id = ${chatId} AND job_type = 'write_fields' AND status = 'pending')`;

const UNREADABLE = "[içerik çözülemedi: anahtar farklı]";
const readable = (text: string | null) => (text === UNREADABLE ? null : text);

export function createStore(db: Kysely<unknown>, contentKey: Buffer): SandboxStore {
  const open = (content: string | null): string | null => {
    if (content === null) return null;
    try {
      return decryptContent(content, contentKey);
    } catch {
      return UNREADABLE;
    }
  };

  return {
    async save(m, media = null, channelId = CHANNEL_ID) {
      return db.transaction().execute(async (tx) => {
        const contact = await sql<{ id: string }>`
          INSERT INTO contacts (organization_id, wa_id, wa_name)
          VALUES (${ORG_ID}, ${m.chatRef}, ${m.name})
          ON CONFLICT (organization_id, wa_id) WHERE wa_id IS NOT NULL
          DO UPDATE SET wa_name = COALESCE(EXCLUDED.wa_name, contacts.wa_name)
          RETURNING id`.execute(tx);
        const chat = await sql<{ id: string }>`
          INSERT INTO chats (organization_id, channel_id, contact_id)
          VALUES (${ORG_ID}, ${channelId}, ${contact.rows[0]!.id})
          ON CONFLICT (channel_id, contact_id) DO UPDATE SET status = chats.status
          RETURNING id`.execute(tx);
        const chatId = chat.rows[0]!.id;
        const content = m.text === null ? null : encryptContent(m.text, contentKey);
        const sentAt = m.sentAt.toISOString();
        // messages append-only: tekrar gelen olay güncellemez, atlanır.
        let mediaId: string | null = null;
        if (media) {
          const object = await sql<{ id: string }>`
            INSERT INTO media_objects (organization_id, storage_key, mime_type, size_bytes, sha256, encrypted)
            VALUES (${ORG_ID}, ${media.key}, ${media.mime}, ${media.size}, ${media.sha256}, true)
            ON CONFLICT (organization_id, storage_key)
            DO UPDATE SET storage_key = EXCLUDED.storage_key
            RETURNING id`.execute(tx);
          mediaId = object.rows[0]!.id;
        }
        // Dosya adı kişisel veri taşıyabilir: şifreli yazılır.
        const fileName = m.media?.filename ? encryptContent(m.media.filename, contentKey) : null;
        const sourceRef = fileName ? JSON.stringify({ file_name: fileName }) : null;
        const inserted = await sql<{ id: string }>`
          INSERT INTO messages (organization_id, chat_id, wa_message_id, direction, message_type, content, media_object_id, source_ref, sent_at)
          VALUES (${ORG_ID}, ${chatId}, ${m.messageId}, ${m.direction}, ${m.type}, ${content}, ${mediaId}::uuid, ${sourceRef}::jsonb, ${sentAt}::timestamptz)
          ON CONFLICT (wa_message_id) DO NOTHING
          RETURNING id`.execute(tx);
        if (inserted.rows.length === 0) return false;
        // GREATEST: sıra dışı gelen eski mesaj zamanı geri almaz.
        const column = sql.ref(m.direction === "in" ? "last_inbound_at" : "last_outbound_at");
        // Telefondan veya panelden yanıt verildiyse sohbet okunmuş sayılır. Sonradan tamamlanan
        // eski mesaj, daha yeni bir yanıtı veya okunmamış mesajı geçersiz kılmaz.
        const unread =
          m.direction === "in"
            ? sql`unread_count + CASE WHEN last_outbound_at > ${sentAt}::timestamptz THEN 0 ELSE 1 END`
            : sql`CASE WHEN last_inbound_at > ${sentAt}::timestamptz THEN unread_count ELSE 0 END`;
        await sql`UPDATE chats SET ${column} = GREATEST(${column}, ${sentAt}::timestamptz),
          unread_count = ${unread} WHERE id = ${chatId}`.execute(tx);
        await ensureFieldJob(chatId).execute(tx);
        return true;
      });
    },

    async lines() {
      const { rows } = await sql<Line>`
        SELECT h.id, h.session_name AS session, h.owner_user_id AS "userId",
               COALESCE(u.full_name, 'Ana hat') AS name
        FROM channels h LEFT JOIN users u ON u.id = h.owner_user_id
        WHERE h.organization_id = ${ORG_ID} AND h.type = 'qr_session'
          AND h.session_name IS NOT NULL AND h.status <> ${ARCHIVED_STATUS}
        ORDER BY h.created_at, h.id`.execute(db);
      return rows;
    },

    async archiveLine(lineId) {
      // SET ifadeleri satırın eski değerini okur: ad, sahip bağı çözülmeden önce alınır.
      const { rows } = await sql<{ chats: number }>`
        UPDATE channels h SET status = ${ARCHIVED_STATUS},
          display_name = COALESCE((SELECT u.full_name FROM users u WHERE u.id = h.owner_user_id),
                                  h.display_name, 'Hat'),
          owner_user_id = NULL, updated_at = now()
        WHERE h.id::text = ${lineId} AND h.organization_id = ${ORG_ID}
          AND h.type = 'qr_session' AND h.status <> ${ARCHIVED_STATUS}
          AND h.id <> ${CHANNEL_ID}::uuid
        RETURNING (SELECT count(*)::int FROM chats c WHERE c.channel_id = h.id) AS chats`.execute(
        db,
      );
      return rows[0] ?? null;
    },

    async archivedLines() {
      const { rows } = await sql<ArchivedLine>`
        SELECT * FROM (
          SELECT h.id, COALESCE(h.display_name, 'Hat') AS name, h.updated_at AS "archivedAt",
                 (SELECT count(*)::int FROM chats c WHERE c.channel_id = h.id) AS chats
          FROM channels h
          WHERE h.organization_id = ${ORG_ID} AND h.type = 'qr_session'
            AND h.status = ${ARCHIVED_STATUS}
        ) a WHERE a.chats > 0
        ORDER BY "archivedAt" DESC, id`.execute(db);
      return rows;
    },

    async createLine(userId) {
      const session = `h${randomBytes(8).toString("hex")}`;
      const { rows } = await sql`
        INSERT INTO channels (organization_id, type, owner_user_id, session_name, status)
        SELECT ${ORG_ID}::uuid, 'qr_session', u.id, ${session}, 'sandbox' FROM users u
        WHERE u.id::text = ${userId} AND u.organization_id = ${ORG_ID} AND u.status = 'active'
        ON CONFLICT DO NOTHING RETURNING id`.execute(db);
      return rows.length === 1;
    },

    async listChats(userId) {
      // En son hareketli 200 sohbet; yanıt bekleyenler eski olsa da düşmez.
      const { rows } = await sql<ChatSummary & { content: string | null; recency: string }>`
        SELECT * FROM (
        SELECT c.id, c.channel_id AS "lineId", k.wa_id AS ref, k.wa_name AS name,
               wait.since AS "waitingSince",
               row_number() OVER (ORDER BY last.sent_at DESC) AS recency,
               c.unread_count AS unread,
               last.sent_at AS "lastAt", last.direction AS "lastDirection", last.content,
               (SELECT count(*)::int FROM messages m WHERE m.chat_id = c.id) AS count,
               p.full_name AS lead, p.zoho_id AS "leadId",
               (SELECT u.full_name FROM chat_owners o JOIN users u ON u.id = o.owner_user_id
                WHERE o.chat_id = c.id AND o.valid_to IS NULL LIMIT 1) AS owner,
               (SELECT j.last_error FROM zoho_sync_jobs j
                WHERE j.chat_id = c.id AND j.job_type = 'write_fields' AND j.status <> 'done'
                  AND j.last_error IS NOT NULL
                ORDER BY j.updated_at DESC LIMIT 1) AS "syncError"
        FROM chats c
        JOIN contacts k ON k.id = c.contact_id
        JOIN LATERAL (
          SELECT sent_at, direction, content FROM messages m WHERE m.chat_id = c.id
          ORDER BY sent_at DESC, created_at DESC, id DESC LIMIT 1
        ) last ON true
        LEFT JOIN LATERAL (
          SELECT min(m.sent_at) AS since FROM messages m
          LEFT JOIN LATERAL (
            SELECT sent_at, created_at, id FROM messages
            WHERE chat_id = c.id AND direction = 'out'
            ORDER BY sent_at DESC, created_at DESC, id DESC LIMIT 1
          ) reply ON true
          WHERE m.chat_id = c.id AND m.direction = 'in' AND (reply.id IS NULL
            OR (m.sent_at, m.created_at, m.id) > (reply.sent_at, reply.created_at, reply.id))
        ) wait ON true
        LEFT JOIN chat_patient_links l ON l.chat_id = c.id AND l.valid_to IS NULL
        LEFT JOIN patients p ON p.id = l.patient_id
        WHERE c.organization_id = ${ORG_ID}
          AND (${userId ?? null}::uuid IS NULL OR EXISTS (SELECT 1 FROM channels h
            WHERE h.id = c.channel_id AND h.owner_user_id IS NOT NULL
              AND COALESCE((SELECT o.owner_user_id FROM chat_owners o
                  WHERE o.chat_id = c.id AND o.organization_id = ${ORG_ID}
                    AND o.valid_to IS NULL AND o.owner_user_id IS NOT NULL LIMIT 1),
                h.owner_user_id) = ${userId ?? null}::uuid))
        ) listed WHERE recency <= 200 OR "waitingSince" IS NOT NULL
        ORDER BY "lastAt" DESC`.execute(db);
      // recency yalnız sorgunun sınırı içindir; dışarı verilmez.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      return rows.map(({ content, recency, ...chat }) => ({
        ...chat,
        preview: open(content)?.slice(0, 80) ?? null,
      }));
    },

    async recoverFieldJobs() {
      await sql`UPDATE zoho_sync_jobs SET status = 'pending', next_attempt_at = now()
        WHERE job_type = 'write_fields' AND status = 'running'`.execute(db);
      const { rows } = await sql<{ id: string }>`
        SELECT c.id FROM chats c WHERE c.organization_id = ${ORG_ID}
          AND NOT EXISTS (SELECT 1 FROM zoho_sync_jobs j WHERE j.chat_id = c.id)`.execute(db);
      for (const { id } of rows) await ensureFieldJob(id).execute(db);
    },

    async claimFieldJobs() {
      const { rows } = await sql<{
        id: string;
        leadId: string;
        attempts: number;
        direction: "in" | "out";
        sentAt: Date;
      }>`
        UPDATE zoho_sync_jobs j SET status = 'running', updated_at = now()
        FROM chat_patient_links l, patients p, LATERAL (
          SELECT direction, sent_at FROM messages m WHERE m.chat_id = l.chat_id
          ORDER BY sent_at DESC, created_at DESC, id DESC LIMIT 1
        ) last
        WHERE j.job_type = 'write_fields' AND j.status = 'pending' AND j.next_attempt_at <= now()
          AND l.chat_id = j.chat_id AND l.valid_to IS NULL AND p.id = l.patient_id
        RETURNING j.id, p.zoho_id AS "leadId", j.attempts, last.direction,
                  last.sent_at AS "sentAt"`.execute(db);
      return rows;
    },

    async completeFieldJob(id) {
      await sql`UPDATE zoho_sync_jobs SET status = 'done', last_error = NULL,
        next_attempt_at = NULL, updated_at = now() WHERE id = ${id}`.execute(db);
    },

    async failFieldJob({ id, attempts, error, retryInSeconds }) {
      const status = retryInSeconds === null ? "dead" : "pending";
      await sql`UPDATE zoho_sync_jobs SET status = ${status}, attempts = ${attempts},
        last_error = ${error}, updated_at = now(),
        next_attempt_at = now() + make_interval(secs => ${retryInSeconds ?? 0})
        WHERE id = ${id}`.execute(db);
    },

    async markRead(chatId) {
      await sql`UPDATE chats SET unread_count = 0
        WHERE id = ${chatId} AND organization_id = ${ORG_ID} AND unread_count > 0`.execute(db);
    },

    async saveDelivery(messageId, status) {
      // message_delivery_events ham olay ister; yalnızca durum yazılır, yük saklanmaz.
      await sql`
        WITH fresh AS (
          SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM message_delivery_events
            WHERE wa_message_id = ${messageId} AND status = ${status})
        ), event AS (
          INSERT INTO webhook_events (source, payload, signature_valid, status, processed_at)
          SELECT 'waha', '{}'::jsonb, true, 'processed', now() FROM fresh
          RETURNING id
        )
        INSERT INTO message_delivery_events (wa_message_id, status, occurred_at, raw_event_id)
        SELECT ${messageId}, ${status}, now(), id FROM event`.execute(db);
    },

    async mediaOf(messageId) {
      const { rows } = await sql<{
        key: string;
        mime: string;
        fileName: string | null;
        chatId: string;
      }>`
        SELECT m.chat_id AS "chatId", o.storage_key AS key, o.mime_type AS mime, m.source_ref->>'file_name' AS "fileName"
        FROM messages m JOIN media_objects o ON o.id = m.media_object_id
        WHERE m.id = ${messageId} AND m.organization_id = ${ORG_ID}`.execute(db);
      const row = rows[0];
      return row ? { ...row, fileName: open(row.fileName) } : null;
    },

    async firstMessageAt(channelId = CHANNEL_ID) {
      const { rows } = await sql<{ at: Date | null }>`
        SELECT min(m.sent_at) AS at FROM messages m JOIN chats c ON c.id = m.chat_id
        WHERE c.channel_id = ${channelId}`.execute(db);
      return rows[0]?.at ?? null;
    },

    async storedId(messageId, direction, channelId = CHANNEL_ID) {
      // WAHA kimliği "<fromMe>_<sohbet>_<mesaj>": son parça sohbet biçiminden bağımsızdır.
      const key = messageId.split("_")[2] ?? null;
      const { rows } = await sql<{ id: string }>`
        SELECT m.wa_message_id AS id FROM messages m JOIN chats c ON c.id = m.chat_id
        WHERE c.channel_id = ${channelId} AND (m.wa_message_id = ${messageId}
          OR (m.direction = ${direction} AND split_part(m.wa_message_id, '_', 3) = ${key}))
        LIMIT 1`.execute(db);
      return rows[0]?.id ?? null;
    },

    async knownRef(refs, channelId = CHANNEL_ID) {
      const { rows } = await sql<{ ref: string }>`
        SELECT k.wa_id AS ref FROM contacts k
        JOIN chats c ON c.contact_id = k.id AND c.channel_id = ${channelId}
        WHERE k.organization_id = ${ORG_ID} AND k.wa_id = ANY(${refs}::text[])
        ORDER BY array_position(${refs}::text[], k.wa_id) LIMIT 1`.execute(db);
      return rows[0]?.ref ?? null;
    },

    async chatLine(chatId) {
      const { rows } = await sql<ChatTarget>`
        SELECT k.wa_id AS ref, h.session_name AS session, h.owner_user_id AS "userId"
        FROM chats c JOIN contacts k ON k.id = c.contact_id
        JOIN channels h ON h.id = c.channel_id
        WHERE c.id = ${chatId} AND c.organization_id = ${ORG_ID}`.execute(db);
      return rows[0] ?? null;
    },

    async replyTarget(chatId) {
      const { rows } = await sql<ChatTarget>`
        SELECT k.wa_id AS ref, h.session_name AS session, h.owner_user_id AS "userId"
        FROM chats c JOIN contacts k ON k.id = c.contact_id
        JOIN channels h ON h.id = c.channel_id
        WHERE c.id = ${chatId} AND c.organization_id = ${ORG_ID}
          AND h.status <> ${ARCHIVED_STATUS}
          AND EXISTS (SELECT 1 FROM messages m WHERE m.chat_id = c.id AND m.direction = 'in')`.execute(
        db,
      );
      return rows[0] ?? null;
    },

    async unlinkedChats() {
      const { rows } = await sql<{
        id: string;
        ref: string;
        name: string | null;
        session: string;
      }>`
        SELECT c.id, k.wa_id AS ref, k.wa_name AS name, h.session_name AS session
        FROM chats c JOIN contacts k ON k.id = c.contact_id
        JOIN channels h ON h.id = c.channel_id
        WHERE c.organization_id = ${ORG_ID}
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

    async linkedChats(after) {
      const { rows } = await sql<{ chatId: string; leadId: string }>`
        SELECT c.id AS "chatId", p.zoho_id AS "leadId" FROM chats c
        JOIN chat_patient_links l ON l.chat_id = c.id AND l.valid_to IS NULL
        JOIN patients p ON p.id = l.patient_id
        WHERE c.organization_id = ${ORG_ID}
          AND (${after ?? null}::uuid IS NULL OR c.id > ${after ?? null}::uuid)
        ORDER BY c.id
        LIMIT ${OWNER_PAGE}`.execute(db);
      return rows;
    },

    async setOwner(chatId, owner) {
      await db.transaction().execute(async (tx) => {
        // Panel kullanıcısı aynı e-postayla varsa Zoho kimliği ona bağlanır.
        const known = await sql<{ id: string; login: boolean }>`
          SELECT u.id, EXISTS (SELECT 1 FROM user_credentials c WHERE c.user_id = u.id) AS login
          FROM users u
          WHERE u.zoho_user_id = ${owner.id} OR lower(u.email) = lower(${owner.email})
          ORDER BY (u.zoho_user_id = ${owner.id}) DESC NULLS LAST LIMIT 1`.execute(tx);
        let userId = known.rows[0]?.id;
        if (!userId) {
          const inserted = await sql<{ id: string }>`
            INSERT INTO users (organization_id, email, full_name, zoho_user_id)
            VALUES (${ORG_ID}, ${owner.email}, ${owner.name}, ${owner.id})
            RETURNING id`.execute(tx);
          userId = inserted.rows[0]!.id;
        } else {
          // Panel kullanıcısının adı korunur.
          const name = known.rows[0]!.login ? sql`full_name` : sql`${owner.name}`;
          await sql`UPDATE users SET zoho_user_id = ${owner.id}, full_name = ${name}
            WHERE id = ${userId}`.execute(tx);
        }
        // Aynı sohbet için eşzamanlı iki yazım olmasın.
        await sql`SELECT 1 FROM chats WHERE id = ${chatId} FOR UPDATE`.execute(tx);
        const current = await sql<{ userId: string | null }>`
          SELECT owner_user_id AS "userId" FROM chat_owners
          WHERE chat_id = ${chatId} AND valid_to IS NULL`.execute(tx);
        if (current.rows[0]?.userId === userId) return;
        await sql`UPDATE chat_owners SET valid_to = now()
          WHERE chat_id = ${chatId} AND valid_to IS NULL`.execute(tx);
        await sql`INSERT INTO chat_owners (organization_id, chat_id, owner_user_id, reason)
          VALUES (${ORG_ID}, ${chatId}, ${userId}, 'auto')`.execute(tx);
      });
    },

    async ownerHistory(chatId) {
      // Mesajı kimin yazdığı bilinmez (giriş yok): dönem, o sıradaki sahibi gösterir.
      const { rows } = await sql<OwnerPeriod>`
        WITH owned AS (
          SELECT u.full_name AS owner, o.valid_from AS f, o.valid_to AS t
          FROM chat_owners o JOIN users u ON u.id = o.owner_user_id
          WHERE o.organization_id = ${ORG_ID} AND o.chat_id = ${chatId}
        ), periods AS (
          SELECT owner, f, t FROM owned
          UNION ALL SELECT NULL, NULL, (SELECT min(f) FROM owned)
        )
        SELECT p.owner, p.f AS "from", p.t AS "to",
               count(m.id) FILTER (WHERE m.direction = 'in')::int AS inbound,
               count(m.id) FILTER (WHERE m.direction = 'out')::int AS outbound,
               max(m.sent_at) FILTER (WHERE m.direction = 'out') AS "lastOutboundAt"
        FROM periods p LEFT JOIN messages m ON m.chat_id = ${chatId}
          AND (p.f IS NULL OR m.sent_at >= p.f) AND (p.t IS NULL OR m.sent_at < p.t)
        GROUP BY p.owner, p.f, p.t
        HAVING p.owner IS NOT NULL OR count(m.id) > 0
        ORDER BY p.f DESC NULLS LAST`.execute(db);
      return rows;
    },

    async dbNow() {
      const { rows } = await sql<{ t: Date }>`SELECT clock_timestamp() AS t`.execute(db);
      return rows[0]!.t;
    },

    async firstInbound(chatId, until, limit) {
      // K40: yalnız gelen mesajlar ve until anına kadar kaydedilmiş olanlar.
      const { rows } = await sql<{
        id: string;
        sentAt: Date;
        content: string | null;
        key: string | null;
        mime: string | null;
        fileName: string | null;
        name: string | null;
      }>`
        SELECT m.id, m.sent_at AS "sentAt", m.content, o.storage_key AS key, o.mime_type AS mime,
               m.source_ref->>'file_name' AS "fileName", k.wa_name AS name
        FROM messages m
        JOIN chats c ON c.id = m.chat_id JOIN contacts k ON k.id = c.contact_id
        LEFT JOIN media_objects o ON o.id = m.media_object_id
        WHERE m.organization_id = ${ORG_ID} AND m.chat_id = ${chatId} AND m.direction = 'in'
          AND m.created_at <= ${until.toISOString()}::timestamptz
        ORDER BY m.sent_at, m.created_at, m.id
        LIMIT ${limit}`.execute(db);
      let name = rows[0]?.name ?? null;
      if (!rows[0]) {
        const chat = await sql<{ name: string | null }>`
          SELECT k.wa_name AS name FROM chats c JOIN contacts k ON k.id = c.contact_id
          WHERE c.id = ${chatId} AND c.organization_id = ${ORG_ID}`.execute(db);
        name = chat.rows[0]?.name ?? null;
      }
      return {
        name,
        messages: rows.map((r) => ({
          id: r.id,
          sentAt: r.sentAt,
          // Çözülemeyen içerik Zoho'ya yer tutucu olarak gitmez.
          text: readable(open(r.content)),
          media: r.key && r.mime ? { key: r.key, mime: r.mime, fileName: open(r.fileName) } : null,
        })),
      };
    },

    async listMessages(chatId) {
      const { rows } = await sql<{
        id: string;
        direction: "in" | "out";
        type: string;
        content: string | null;
        sentAt: Date;
        mime: string | null;
        fileName: string | null;
        statuses: string[] | null;
      }>`
        SELECT * FROM (
          SELECT m.id, m.direction, m.message_type AS type, m.content, m.sent_at AS "sentAt",
                 m.created_at, o.mime_type AS mime, m.source_ref->>'file_name' AS "fileName",
                 (SELECT array_agg(d.status) FROM message_delivery_events d
                  WHERE d.wa_message_id = m.wa_message_id) AS statuses
          FROM messages m LEFT JOIN media_objects o ON o.id = m.media_object_id
          WHERE m.organization_id = ${ORG_ID} AND m.chat_id = ${chatId}
          ORDER BY m.sent_at DESC, m.created_at DESC, m.id DESC
          LIMIT 200
        ) latest ORDER BY "sentAt", created_at, id`.execute(db);
      return rows.map((r) => ({
        id: r.id,
        direction: r.direction,
        type: r.type,
        text: open(r.content),
        sentAt: r.sentAt,
        mime: r.mime,
        fileName: open(r.fileName),
        delivery:
          RANKS[Math.max(-1, ...(r.statuses ?? []).map((s) => RANKS.indexOf(s as Delivery)))] ??
          null,
      }));
    },
  };
}
