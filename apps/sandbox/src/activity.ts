/*
 * Kullanıcı takibi (K38): kişi başına giriş, hat durumu, bekleyen sohbet, bugünkü mesaj sayıları
 * ve ilk yanıt süresi. Yalnız mevcut tablolardan sayılır; mesaj metni okunmaz, yeni tablo yoktur.
 * "Kullanıcının mesajı" = kullanıcının hattındaki mesajlar (kimin yazdığı kaydedilmez, ADR-011).
 */
import { sql, type Kysely } from "kysely";

import type { UserActivityView } from "./activity-types.js";
import type { Role } from "./api-types.js";
import { ROLE } from "./auth-store.js";
import { ORG_ID } from "./store.js";

export interface Person {
  id: string;
  name: string;
  email: string;
  role: Role;
  suspended: boolean;
  lastLoginAt: Date | null;
  lastActionAt: Date | null;
}

export interface LineCounts {
  sent: number;
  received: number;
}

export interface ActivityStore {
  people(): Promise<Person[]>;
  /** Hat kimliği → bugünkü (Türkiye saati) gönderilen/alınan. */
  today(): Promise<Map<string, LineCounts>>;
  /** Hat kimliği → açık sohbet sayısı. */
  openChats(): Promise<Map<string, number>>;
  /** Hat kimliği → son 7 günde ortalama ilk yanıt süresi (sn). */
  firstResponse(): Promise<Map<string, number>>;
}

/** Bellekte son istek zamanı; kalıcı değildir (yeniden başlatınca kayıtlı son işleme düşülür). */
export interface Presence {
  touch(userId: string): void;
  seenAt(userId: string): Date | null;
}

export function createPresence(now: () => Date = () => new Date()): Presence {
  const seen = new Map<string, Date>();
  return {
    touch: (userId) => void seen.set(userId, now()),
    seenAt: (userId) => seen.get(userId) ?? null,
  };
}

const iso = (d: Date | null) => d?.toISOString() ?? null;
const latest = (...dates: (Date | null)[]): Date | null =>
  dates.reduce<Date | null>((a, b) => (b && (!a || b > a) ? b : a), null);

/** Saf birleştirme: testlenebilir; sorgular ve WAHA çağrıları dışarıdadır. */
export function buildActivity(input: {
  people: Person[];
  lines: { id: string; userId: string | null }[];
  statuses: Map<string, string>;
  /** Hat başına bekleyen sohbetlerin bekleme başlangıçları. */
  waiting: Map<string, Date[]>;
  open: Map<string, number>;
  today: Map<string, LineCounts>;
  response: Map<string, number>;
  presence?: Presence | undefined;
}): UserActivityView[] {
  return input.people.map((p) => {
    const line = input.lines.find((l) => l.userId === p.id) ?? null;
    const id = line?.id ?? null;
    const waiting = (id ? input.waiting.get(id) : null) ?? [];
    const oldest = waiting.reduce<Date | null>((a, b) => (!a || b < a ? b : a), null);
    const counts = (id ? input.today.get(id) : null) ?? { sent: 0, received: 0 };
    const avg = id ? input.response.get(id) : undefined;
    return {
      id: p.id,
      name: p.name,
      email: p.email,
      role: p.role,
      suspended: p.suspended,
      lineId: id,
      lineStatus: id ? (input.statuses.get(id) ?? null) : null,
      lastLoginAt: iso(p.lastLoginAt),
      lastSeenAt: iso(latest(p.lastLoginAt, p.lastActionAt, input.presence?.seenAt(p.id) ?? null)),
      openChats: (id ? input.open.get(id) : 0) ?? 0,
      waitingChats: waiting.length,
      longestWaitingSince: iso(oldest),
      sentToday: counts.sent,
      receivedToday: counts.received,
      avgFirstResponseSec: avg === undefined ? null : Math.round(avg),
    };
  });
}

/** Türkiye saatine göre bugünün başlangıcı (sunucu saat dilimine bağlı değil). */
const DAY_START = sql`(date_trunc('day', now() AT TIME ZONE 'Europe/Istanbul') AT TIME ZONE 'Europe/Istanbul')`;

export function createActivityStore(db: Kysely<unknown>): ActivityStore {
  return {
    async people() {
      const { rows } = await sql<Person>`
        SELECT u.id, u.full_name AS name, u.email, ${ROLE}, (u.status <> 'active') AS suspended,
               (SELECT max(s.created_at) FROM user_sessions s WHERE s.user_id = u.id) AS "lastLoginAt",
               (SELECT max(a.occurred_at) FROM audit_logs a WHERE a.user_id = u.id) AS "lastActionAt"
        FROM users u JOIN user_credentials c ON c.user_id = u.id
        WHERE u.organization_id = ${ORG_ID}
        ORDER BY u.created_at, u.id`.execute(db);
      return rows;
    },

    async today() {
      const { rows } = await sql<{ lineId: string; sent: number; received: number }>`
        SELECT c.channel_id AS "lineId",
               (count(*) FILTER (WHERE m.direction = 'out'))::int AS sent,
               (count(*) FILTER (WHERE m.direction = 'in'))::int AS received
        FROM messages m JOIN chats c ON c.id = m.chat_id
        WHERE c.organization_id = ${ORG_ID} AND m.sent_at >= ${DAY_START}
        GROUP BY c.channel_id`.execute(db);
      return new Map(rows.map((r) => [r.lineId, { sent: r.sent, received: r.received }]));
    },

    async openChats() {
      const { rows } = await sql<{ lineId: string; n: number }>`
        SELECT c.channel_id AS "lineId", count(*)::int AS n FROM chats c
        WHERE c.organization_id = ${ORG_ID} AND c.status = 'open'
          AND EXISTS (SELECT 1 FROM messages m WHERE m.chat_id = c.id)
        GROUP BY c.channel_id`.execute(db);
      return new Map(rows.map((r) => [r.lineId, r.n]));
    },

    async firstResponse() {
      // Bekleme dönemini başlatan gelen mesaj: ondan önceki son giden mesajdan sonra,
      // aynı sohbette başka gelen mesaj yok. Yanıt: ondan sonraki ilk giden mesaj.
      const { rows } = await sql<{ lineId: string; secs: number }>`
        SELECT c.channel_id AS "lineId",
               avg(extract(epoch FROM (r.at - m.sent_at)))::float8 AS secs
        FROM messages m JOIN chats c ON c.id = m.chat_id
        CROSS JOIN LATERAL (
          SELECT min(o.sent_at) AS at FROM messages o
          WHERE o.chat_id = m.chat_id AND o.direction = 'out' AND o.sent_at > m.sent_at
        ) r
        WHERE c.organization_id = ${ORG_ID} AND m.direction = 'in'
          AND m.sent_at > now() - interval '7 days' AND r.at IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM messages p
            WHERE p.chat_id = m.chat_id AND p.direction = 'in' AND p.sent_at < m.sent_at
              AND p.sent_at > COALESCE((SELECT max(q.sent_at) FROM messages q
                WHERE q.chat_id = m.chat_id AND q.direction = 'out' AND q.sent_at < m.sent_at),
                '-infinity'::timestamptz))
        GROUP BY c.channel_id`.execute(db);
      return new Map(rows.map((r) => [r.lineId, r.secs]));
    },
  };
}
