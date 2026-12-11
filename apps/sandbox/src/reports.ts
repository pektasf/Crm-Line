/*
 * Rapor uçları (ADR-020, K42): yalnız sayım. Hesap veritabanında (GROUP BY, percentile_cont);
 * mesaj satırı uygulamaya çekilmez, mesaj metni/numara/chat_id okunmaz ve dönmez. Yalnız okunur.
 */
import { sql, type Kysely } from "kysely";

import type { FirstResponseReportView, VolumeDayView, VolumeReportView } from "./api-types.js";
import { FIRST_RESPONSE_PERIODS } from "./first-response-sql.js";
import { ORG_ID } from "./store.js";
import { CRITICAL_MINUTES, WARN_MINUTES } from "./wait-levels.js";

export type FirstResponseBucket = "under15m" | "from15to60m" | "over60m";

export interface FirstResponseRow {
  under15m: number;
  from15to60m: number;
  over60m: number;
  medianSec: number | null;
}

export interface ReportsStore {
  /** Europe/Istanbul takvim günü başına gelen/giden; boş günler dahil. */
  volume(days: 7 | 30): Promise<{ days: VolumeDayView[]; since: string | null }>;
  /** Son 7 gün ilk yanıt dağılımı (ADR-016 §3 tanımı). */
  firstResponse(): Promise<FirstResponseRow>;
}

/** Yalnız 7 veya 30; başka her değer null (400). */
export function parseDays(value: unknown): 7 | 30 | null {
  return value === "7" ? 7 : value === "30" ? 30 : null;
}

/** Eşikler wait-levels tek kaynağından; sınır değeri üst kovaya düşer (waitLevel ile aynı). */
export function bucketOfSeconds(secs: number): FirstResponseBucket {
  const minutes = secs / 60;
  return minutes >= CRITICAL_MINUTES
    ? "over60m"
    : minutes >= WARN_MINUTES
      ? "from15to60m"
      : "under15m";
}

export function buildVolume(days: VolumeDayView[], since: string | null): VolumeReportView {
  return { days, since };
}

export function buildFirstResponse(row: FirstResponseRow): FirstResponseReportView {
  return {
    windowDays: 7,
    buckets: { under15m: row.under15m, from15to60m: row.from15to60m, over60m: row.over60m },
    total: row.under15m + row.from15to60m + row.over60m,
    medianSec: row.medianSec === null ? null : Math.round(row.medianSec),
  };
}

const TZ = sql`'Europe/Istanbul'`;

export function createReportsStore(db: Kysely<unknown>): ReportsStore {
  return {
    async volume(days) {
      // Gün sınırı DB'de Europe/Istanbul ile hesaplanır; sunucu saat diliminden bağımsız.
      const { rows } = await sql<{ date: string; received: number; sent: number }>`
        WITH series AS (
          SELECT d::date AS day FROM generate_series(
            (now() AT TIME ZONE ${TZ})::date - (${days}::int - 1),
            (now() AT TIME ZONE ${TZ})::date, interval '1 day') d
        ), counts AS (
          SELECT (m.sent_at AT TIME ZONE ${TZ})::date AS day,
                 (count(*) FILTER (WHERE m.direction = 'in'))::int AS received,
                 (count(*) FILTER (WHERE m.direction = 'out'))::int AS sent
          FROM messages m JOIN chats c ON c.id = m.chat_id
          WHERE c.organization_id = ${ORG_ID}
            AND m.sent_at >= (((now() AT TIME ZONE ${TZ})::date - (${days}::int - 1))::timestamp AT TIME ZONE ${TZ})
          GROUP BY 1
        )
        SELECT to_char(s.day, 'YYYY-MM-DD') AS date,
               COALESCE(k.received, 0)::int AS received, COALESCE(k.sent, 0)::int AS sent
        FROM series s LEFT JOIN counts k ON k.day = s.day
        ORDER BY s.day`.execute(db);
      const first = await sql<{ since: string | null }>`
        SELECT to_char((min(m.sent_at) AT TIME ZONE ${TZ})::date, 'YYYY-MM-DD') AS since
        FROM messages m JOIN chats c ON c.id = m.chat_id
        WHERE c.organization_id = ${ORG_ID}`.execute(db);
      return { days: rows, since: first.rows[0]?.since ?? null };
    },

    async firstResponse() {
      const warn = WARN_MINUTES * 60;
      const critical = CRITICAL_MINUTES * 60;
      const { rows } = await sql<FirstResponseRow>`
        SELECT (count(*) FILTER (WHERE t.secs < ${warn}))::int AS "under15m",
               (count(*) FILTER (WHERE t.secs >= ${warn} AND t.secs < ${critical}))::int AS "from15to60m",
               (count(*) FILTER (WHERE t.secs >= ${critical}))::int AS "over60m",
               (percentile_cont(0.5) WITHIN GROUP (ORDER BY t.secs))::float8 AS "medianSec"
        FROM (${FIRST_RESPONSE_PERIODS}) t`.execute(db);
      return rows[0] ?? { under15m: 0, from15to60m: 0, over60m: 0, medianSec: null };
    },
  };
}
