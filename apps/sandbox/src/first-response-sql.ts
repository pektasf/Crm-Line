/*
 * İlk yanıt dönemi tanımı (ADR-016 §3, ADR-020): tek yerde durur; kullanıcı takibi (ortalama) ve
 * raporlar (dağılım) aynı parçayı kullanır. Bekleme dönemini başlatan gelen mesaj: ondan önceki son
 * giden mesajdan sonra, aynı sohbette başka gelen mesaj yok. Yanıt: ondan sonraki ilk giden mesaj
 * (telefondan yazılan dahil). Son 7 gün. Mesaj metni okunmaz.
 */
import { sql } from "kysely";

import { ORG_ID } from "./store.js";

export const FIRST_RESPONSE_PERIODS = sql`
  SELECT c.channel_id AS line_id,
         extract(epoch FROM (r.at - m.sent_at))::float8 AS secs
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
          '-infinity'::timestamptz))`;
