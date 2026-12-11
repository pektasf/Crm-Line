/*
 * ADR-014: Zoho bağlantısı ve OAuth durum değerleri (migration 0006: zoho_connection,
 * zoho_oauth_states). Belirteç buraya yalnız şifreli gelir; çözme servis katmanındadır.
 */
import { sql, type Kysely } from "kysely";

import { ORG_ID } from "./store.js";

/** Kişi başına açık (kullanılmamış) OAuth durum kaydı üst sınırı. */
export const MAX_OPEN_STATES = 10;

export interface ConnectionRow {
  refreshTokenEnc: string;
  accountsBase: string;
  apiBase: string;
  scopes: string;
  connectedBy: string | null;
  connectedByName: string | null;
  connectedAt: Date;
  lastError: string | null;
  lastErrorAt: Date | null;
}

export interface ZohoConnectionStore {
  get(): Promise<ConnectionRow | null>;
  /** Kuruluşun tek bağlantısını yazar (varsa değiştirir) ve son hatayı temizler. */
  save(row: {
    refreshTokenEnc: string;
    accountsBase: string;
    apiBase: string;
    scopes: string;
    connectedBy: string;
  }): Promise<void>;
  remove(): Promise<boolean>;
  setError(code: string): Promise<void>;
  /** Yalnız özet saklanır. */
  createState(stateHash: string, userId: string, ttlSeconds: number): Promise<void>;
  /** Tek kullanım: süresi dolmamış ve kullanılmamışsa tüketir, kullanıcı kimliğini döner. */
  consumeState(stateHash: string): Promise<string | null>;
  /** Etkin ve yönetici (super_admin) mi? */
  isAdmin(userId: string): Promise<boolean>;
}

export function createZohoConnectionStore(db: Kysely<unknown>): ZohoConnectionStore {
  return {
    async get() {
      const { rows } = await sql<ConnectionRow>`
        SELECT c.refresh_token_enc AS "refreshTokenEnc", c.accounts_base AS "accountsBase",
               c.api_base AS "apiBase", c.scopes, c.connected_by AS "connectedBy",
               u.full_name AS "connectedByName", c.connected_at AS "connectedAt",
               c.last_error AS "lastError", c.last_error_at AS "lastErrorAt"
        FROM zoho_connection c LEFT JOIN users u ON u.id = c.connected_by
        WHERE c.organization_id = ${ORG_ID}`.execute(db);
      return rows[0] ?? null;
    },

    async save(row) {
      await sql`
        INSERT INTO zoho_connection
          (organization_id, refresh_token_enc, accounts_base, api_base, scopes, connected_by)
        VALUES (${ORG_ID}, ${row.refreshTokenEnc}, ${row.accountsBase}, ${row.apiBase},
                ${row.scopes}, ${row.connectedBy})
        ON CONFLICT (organization_id) DO UPDATE SET
          refresh_token_enc = EXCLUDED.refresh_token_enc, accounts_base = EXCLUDED.accounts_base,
          api_base = EXCLUDED.api_base, scopes = EXCLUDED.scopes,
          connected_by = EXCLUDED.connected_by, connected_at = now(),
          last_error = NULL, last_error_at = NULL`.execute(db);
    },

    async remove() {
      const { rows } = await sql`DELETE FROM zoho_connection
        WHERE organization_id = ${ORG_ID} RETURNING 1`.execute(db);
      return rows.length > 0;
    },

    async setError(code) {
      await sql`UPDATE zoho_connection SET last_error = ${code}, last_error_at = now()
        WHERE organization_id = ${ORG_ID}`.execute(db);
    },

    async createState(stateHash, userId, ttlSeconds) {
      // Eski kayıtlar birikmesin.
      await sql`DELETE FROM zoho_oauth_states
        WHERE expires_at < now() - interval '1 day'`.execute(db);
      // Üst sınır: kişi başına en fazla MAX_OPEN_STATES açık (kullanılmamış) kayıt kalır;
      // yeni kayıttan sonra sınır aşılmasın diye en eskiler silinir (başlatılmış eski akış geçersiz olur).
      await sql`DELETE FROM zoho_oauth_states
        WHERE user_id = ${userId} AND state_hash IN (
          SELECT state_hash FROM zoho_oauth_states
          WHERE user_id = ${userId} AND used_at IS NULL
          ORDER BY created_at DESC, state_hash
          OFFSET ${MAX_OPEN_STATES - 1})`.execute(db);
      await sql`INSERT INTO zoho_oauth_states (state_hash, user_id, expires_at)
        VALUES (${stateHash}, ${userId}, now() + make_interval(secs => ${ttlSeconds}))`.execute(db);
    },

    async consumeState(stateHash) {
      const { rows } = await sql<{ userId: string }>`
        UPDATE zoho_oauth_states SET used_at = now()
        WHERE state_hash = ${stateHash} AND used_at IS NULL AND expires_at > now()
        RETURNING user_id AS "userId"`.execute(db);
      return rows[0]?.userId ?? null;
    },

    async isAdmin(userId) {
      const { rows } = await sql`
        SELECT 1 FROM users u
        WHERE u.id = ${userId} AND u.organization_id = ${ORG_ID} AND u.status = 'active'
          AND EXISTS (SELECT 1 FROM role_assignments a JOIN roles r ON r.id = a.role_id
                      WHERE a.user_id = u.id AND a.valid_to IS NULL AND r.code = 'super_admin')`.execute(
        db,
      );
      return rows.length > 0;
    },
  };
}
