import { createHash } from "node:crypto";

import { sql, type Kysely, type Transaction } from "kysely";

import type { Role, User } from "./api-types.js";
import { ORG_ID } from "./store.js";

export type { Role, User };

export type AdminOutcome = "ok" | "unchanged" | "not_found" | "last_admin";

export interface AuditEntry {
  userId: string;
  action: string;
  chatId?: string | undefined;
  targetId?: string | undefined;
}

export interface AuthStore {
  hasCredentials(): Promise<boolean>;
  /** E-posta zaten parolalıysa null. Zoho'dan gelmiş parolasız kullanıcıya parola eklenir. */
  createUser(user: {
    email: string;
    name: string;
    role: Role;
    passwordHash: string;
  }): Promise<string | null>;
  credentials(email: string): Promise<{ userId: string; passwordHash: string } | null>;
  createSession(tokenHash: string, userId: string, seconds: number): Promise<void>;
  sessionUser(tokenHash: string): Promise<User | null>;
  revokeSession(tokenHash: string): Promise<void>;
  listUsers(): Promise<User[]>;
  /** Ad ve/veya rol; son yöneticiyi düşürmez. */
  updateUser(userId: string, patch: { name?: string; role?: Role }): Promise<AdminOutcome>;
  /** false: askıya alır ve oturumlarını kapatır (son aktif yönetici alınmaz); true: yeniden etkinleştirir. */
  setActive(userId: string, active: boolean): Promise<AdminOutcome>;
  /** Parolayı değiştirir ve kullanıcının tüm oturumlarını kapatır; kullanıcının e-postası, yoksa null. */
  setPassword(userId: string, passwordHash: string): Promise<string | null>;
  passwordHash(userId: string): Promise<string | null>;
  audit(entry: AuditEntry): Promise<void>;
}

export const ROLE = sql`CASE WHEN EXISTS (SELECT 1 FROM role_assignments a JOIN roles r ON r.id = a.role_id
  WHERE a.user_id = u.id AND a.valid_to IS NULL AND r.code = 'super_admin')
  THEN 'admin' ELSE 'agent' END AS role`;

type Tx = Transaction<unknown>;

/**
 * Aktif yöneticileri kilitler: aynı anda iki kişi son yöneticiyi düşüremez (O1).
 * FOR UPDATE tek başına yetmez: bekleyen işlem satırı kilitler ama sayımı eski anlık görüntüden
 * yapar. Bu yüzden önce işlem kapsamlı danışma kilidiyle tüm yönetici değişiklikleri serileştirilir;
 * kilit alındıktan sonraki her sorgu (READ COMMITTED) öncekinin sonucunu görür. Yönetici sayısını
 * değiştiren her yol (rol düşürme, askıya alma) bu işlevi İLK iş olarak çağırmalıdır.
 */
async function lockAdmins(tx: Tx): Promise<string[]> {
  await sql`SELECT pg_advisory_xact_lock(hashtext('izgi_admins'))`.execute(tx);
  const { rows } = await sql<{ id: string }>`
    SELECT u.id FROM users u
    WHERE u.organization_id = ${ORG_ID} AND u.status = 'active'
      AND EXISTS (SELECT 1 FROM user_credentials c WHERE c.user_id = u.id)
      AND EXISTS (SELECT 1 FROM role_assignments a JOIN roles r ON r.id = a.role_id
        WHERE a.user_id = u.id AND a.valid_to IS NULL AND r.code = 'super_admin')
    ORDER BY u.id FOR UPDATE OF u`.execute(tx);
  return rows.map((r) => r.id);
}

async function targetOf(tx: Tx, userId: string) {
  const { rows } = await sql<{
    id: string;
    name: string;
    email: string;
    status: string;
    role: Role;
  }>`
    SELECT u.id, u.full_name AS name, u.email, u.status, ${ROLE}
    FROM users u JOIN user_credentials c ON c.user_id = u.id
    WHERE u.id::text = ${userId} AND u.organization_id = ${ORG_ID}`.execute(tx);
  return rows[0] ?? null;
}

export function createAuthStore(db: Kysely<unknown>): AuthStore {
  return {
    async hasCredentials() {
      const { rows } = await sql`SELECT 1 FROM user_credentials LIMIT 1`.execute(db);
      return rows.length > 0;
    },

    async createUser(user) {
      return db.transaction().execute(async (tx) => {
        const existing = await sql<{ id: string; has: boolean }>`
          SELECT u.id, EXISTS (SELECT 1 FROM user_credentials c WHERE c.user_id = u.id) AS has
          FROM users u WHERE lower(u.email) = ${user.email} FOR UPDATE`.execute(tx);
        if (existing.rows[0]?.has) return null;
        let id = existing.rows[0]?.id;
        if (id) {
          await sql`UPDATE users SET full_name = ${user.name}, status = 'active'
            WHERE id = ${id}`.execute(tx);
        } else {
          const inserted = await sql<{ id: string }>`
            INSERT INTO users (organization_id, email, full_name)
            VALUES (${ORG_ID}, ${user.email}, ${user.name}) RETURNING id`.execute(tx);
          id = inserted.rows[0]!.id;
        }
        await sql`INSERT INTO user_credentials (user_id, password_hash)
          VALUES (${id}, ${user.passwordHash})`.execute(tx);
        await sql`INSERT INTO role_assignments (organization_id, user_id, role_id, scope_type)
          SELECT ${ORG_ID}::uuid, ${id}::uuid, r.id, 'org' FROM roles r
          WHERE r.code = ${user.role === "admin" ? "super_admin" : "agent"}`.execute(tx);
        return id;
      });
    },

    async credentials(email) {
      const { rows } = await sql<{ userId: string; passwordHash: string }>`
        SELECT u.id AS "userId", c.password_hash AS "passwordHash"
        FROM users u JOIN user_credentials c ON c.user_id = u.id
        WHERE lower(u.email) = ${email} AND u.status = 'active'`.execute(db);
      return rows[0] ?? null;
    },

    async createSession(tokenHash, userId, seconds) {
      await sql`INSERT INTO user_sessions (token_hash, user_id, expires_at)
        VALUES (${tokenHash}, ${userId}, now() + make_interval(secs => ${seconds}))`.execute(db);
    },

    async sessionUser(tokenHash) {
      const { rows } = await sql<User>`
        SELECT u.id, u.email, u.full_name AS name, ${ROLE}
        FROM user_sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ${tokenHash} AND s.revoked_at IS NULL AND s.expires_at > now()
          AND u.status = 'active'`.execute(db);
      return rows[0] ?? null;
    },

    async revokeSession(tokenHash) {
      await sql`UPDATE user_sessions SET revoked_at = now()
        WHERE token_hash = ${tokenHash}`.execute(db);
    },

    async listUsers() {
      const { rows } = await sql<User>`
        SELECT u.id, u.email, u.full_name AS name, ${ROLE}
        FROM users u JOIN user_credentials c ON c.user_id = u.id
        WHERE u.organization_id = ${ORG_ID} AND u.status = 'active'
        ORDER BY u.created_at`.execute(db);
      return rows;
    },

    async updateUser(userId, patch) {
      return db.transaction().execute(async (tx) => {
        const admins = await lockAdmins(tx);
        const target = await targetOf(tx, userId);
        if (!target) return "not_found";
        let changed = false;
        if (patch.role && patch.role !== target.role) {
          if (target.role === "admin" && target.status === "active" && admins.length <= 1) {
            return "last_admin";
          }
          await sql`UPDATE role_assignments SET valid_to = now()
            WHERE user_id = ${target.id} AND valid_to IS NULL
              AND role_id IN (SELECT id FROM roles WHERE code IN ('super_admin', 'agent'))`.execute(
            tx,
          );
          await sql`INSERT INTO role_assignments (organization_id, user_id, role_id, scope_type)
            SELECT ${ORG_ID}::uuid, ${target.id}::uuid, r.id, 'org' FROM roles r
            WHERE r.code = ${patch.role === "admin" ? "super_admin" : "agent"}`.execute(tx);
          changed = true;
        }
        if (patch.name !== undefined && patch.name !== target.name) {
          await sql`UPDATE users SET full_name = ${patch.name} WHERE id = ${target.id}`.execute(tx);
          changed = true;
        }
        return changed ? "ok" : "unchanged";
      });
    },

    async setActive(userId, active) {
      return db.transaction().execute(async (tx) => {
        const admins = await lockAdmins(tx);
        const target = await targetOf(tx, userId);
        if (!target || target.status === "left") return "not_found";
        if ((target.status === "active") === active) return "unchanged";
        if (!active && target.role === "admin" && admins.length <= 1) return "last_admin";
        await sql`UPDATE users SET status = ${active ? "active" : "suspended"}
          WHERE id = ${target.id}`.execute(tx);
        // Askıya alınan kullanıcının oturumları hemen kapanır.
        if (!active) {
          await sql`UPDATE user_sessions SET revoked_at = now()
            WHERE user_id = ${target.id} AND revoked_at IS NULL`.execute(tx);
        }
        return "ok";
      });
    },

    async setPassword(userId, passwordHash) {
      return db.transaction().execute(async (tx) => {
        const target = await targetOf(tx, userId);
        if (!target || target.status === "left") return null;
        await sql`UPDATE user_credentials SET password_hash = ${passwordHash}, updated_at = now()
          WHERE user_id = ${target.id}`.execute(tx);
        await sql`UPDATE user_sessions SET revoked_at = now()
          WHERE user_id = ${target.id} AND revoked_at IS NULL`.execute(tx);
        return target.email;
      });
    },

    async passwordHash(userId) {
      const { rows } = await sql<{ hash: string }>`
        SELECT password_hash AS hash FROM user_credentials
        WHERE user_id::text = ${userId}`.execute(db);
      return rows[0]?.hash ?? null;
    },

    async audit({ userId, action, chatId, targetId }) {
      await db.transaction().execute(async (tx) => {
        // Zincir tek sırada uzar.
        await sql`SELECT pg_advisory_xact_lock(hashtext('audit_logs'))`.execute(tx);
        const last = await sql<{ hash: string }>`
          SELECT row_hash AS hash FROM audit_logs ORDER BY id DESC LIMIT 1`.execute(tx);
        const prev = last.rows[0]?.hash ?? null;
        const at = new Date().toISOString();
        const hash = createHash("sha256")
          .update(JSON.stringify([prev, userId, action, chatId ?? null, targetId ?? null, at]))
          .digest("hex");
        await sql`INSERT INTO audit_logs
          (user_id, chat_id, action, target_id, occurred_at, prev_hash, row_hash)
          VALUES (${userId}, ${chatId ?? null}, ${action}, ${targetId ?? null}, ${at}, ${prev},
                  ${hash})`.execute(tx);
      });
    },
  };
}
