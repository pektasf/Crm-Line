-- 0003 lease çitleme (fencing) veritabanı davranış testi (TASLAK)
--
-- YALNIZCA atılabilir, yerel, boş bir test veritabanında çalıştırılır.
-- Tüm veri sahtedir. Her şey tek işlem içinde çalışır, sonunda ROLLBACK edilir.
--
-- Ön koşul (insan çalıştırır, ajan çalıştırmaz):
--   1) CREATE ROLE izgi_app NOLOGIN;  -- bkz. ADR-002
--   2) 0001_core.sql ... 0003_zoho_sync_jobs_lease_version.sql uygulanmış olmalı
--   3) psql -v ON_ERROR_STOP=1 -f 0003_zoho_lease_fencing.constraints.sql
--
-- UYARI (sapma riski): Aşağıdaki claim / yenileme / done / pending / dead
-- sorguları apps/worker/src/sql.ts içindeki sorguların kopyasıdır (parametreler
-- sabit değerlerle değiştirildi). sql.ts değişirse bu dosya da güncellenmelidir.
-- KAPSAM: sıralı (tek oturum) devralma senaryosu. İki oturumlu gerçek eşzamanlı
-- yarış burada sınanmaz; Postgres kurulu ortamda ayrı entegrasyon testi gerekir.
--
-- Beklenen: yalnızca "GEÇTİ" bildirimleri, son satırda "TÜM TESTLER GEÇTİ".

BEGIN;

CREATE FUNCTION pg_temp.expect_eq(p_actual text, p_expected text, p_label text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_actual IS DISTINCT FROM p_expected THEN
    RAISE EXCEPTION 'KALDI: % (beklenen %, gelen %)', p_label, p_expected, p_actual;
  END IF;
  RAISE NOTICE 'GEÇTİ: %', p_label;
END $$;

INSERT INTO organizations (id, name) VALUES ('00000000-0000-0000-0000-000000000f01', 'Test Org Fence');
INSERT INTO channels (id, organization_id, type, phone_e164, display_name, status) VALUES
  ('00000000-0000-0000-0000-000000000f41', '00000000-0000-0000-0000-000000000f01', 'cloud_api', '+15555550190', 'Kanal F', 'test');
INSERT INTO contacts (id, organization_id, wa_id, phone_e164) VALUES
  ('00000000-0000-0000-0000-000000000f51', '00000000-0000-0000-0000-000000000f01', '15555550191', '+15555550191'),
  ('00000000-0000-0000-0000-000000000f52', '00000000-0000-0000-0000-000000000f01', '15555550192', '+15555550192');
INSERT INTO chats (id, organization_id, channel_id, contact_id) VALUES
  ('00000000-0000-0000-0000-000000000f71', '00000000-0000-0000-0000-000000000f01',
   '00000000-0000-0000-0000-000000000f41', '00000000-0000-0000-0000-000000000f51'),
  ('00000000-0000-0000-0000-000000000f72', '00000000-0000-0000-0000-000000000f01',
   '00000000-0000-0000-0000-000000000f41', '00000000-0000-0000-0000-000000000f52');

-- Claim (sql.ts claimDueFieldSyncJobsQuery, lease 600 sn, limit 20).
CREATE FUNCTION pg_temp.claim() RETURNS TABLE (id uuid, chat_id uuid, lease_version integer)
LANGUAGE sql AS $$
  UPDATE zoho_sync_jobs SET status = 'running', lease_version = lease_version + 1, updated_at = now()
  WHERE zoho_sync_jobs.id IN (
    SELECT j.id FROM zoho_sync_jobs j WHERE j.job_type = 'write_fields' AND (
      (j.status = 'pending' AND COALESCE(j.next_attempt_at, j.created_at + make_interval(mins => 30)) <= now())
      OR (j.status = 'running' AND j.updated_at < now() - make_interval(secs => 600)))
    AND NOT EXISTS (
      SELECT 1 FROM zoho_sync_jobs o
      WHERE o.chat_id = j.chat_id AND o.job_type = 'write_fields' AND o.id <> j.id AND (
        (o.status = 'running' AND o.updated_at >= now() - make_interval(secs => 600))
        OR (o.status IN ('pending', 'running') AND (o.created_at, o.id) < (j.created_at, j.id))))
    ORDER BY COALESCE(j.next_attempt_at, j.created_at)
    LIMIT 20
    FOR UPDATE OF j SKIP LOCKED)
  RETURNING zoho_sync_jobs.id, zoho_sync_jobs.chat_id, zoho_sync_jobs.lease_version
$$;

-- Çitlenmiş yazmalar (sql.ts renew/complete/reschedule/kill). Dönen satır sayısı sonucu bildirir.
CREATE FUNCTION pg_temp.renew(p_id uuid, p_v integer) RETURNS integer LANGUAGE sql AS $$
  WITH r AS (UPDATE zoho_sync_jobs SET updated_at = now()
             WHERE id = p_id AND status = 'running' AND lease_version = p_v RETURNING id)
  SELECT count(*)::int FROM r $$;
CREATE FUNCTION pg_temp.complete(p_id uuid, p_v integer, p_ref text) RETURNS integer LANGUAGE sql AS $$
  WITH r AS (UPDATE zoho_sync_jobs SET status = 'done', zoho_ref = p_ref, last_error = NULL,
                    next_attempt_at = NULL, updated_at = now()
             WHERE id = p_id AND status = 'running' AND lease_version = p_v RETURNING id)
  SELECT count(*)::int FROM r $$;
CREATE FUNCTION pg_temp.reschedule(p_id uuid, p_v integer) RETURNS integer LANGUAGE sql AS $$
  WITH r AS (UPDATE zoho_sync_jobs SET status = 'pending', attempts = 1, next_attempt_at = now(),
                    last_error = 'http_503', updated_at = now()
             WHERE id = p_id AND status = 'running' AND lease_version = p_v RETURNING id)
  SELECT count(*)::int FROM r $$;
CREATE FUNCTION pg_temp.kill(p_id uuid, p_v integer) RETURNS integer LANGUAGE sql AS $$
  WITH r AS (UPDATE zoho_sync_jobs SET status = 'dead', attempts = 5, next_attempt_at = NULL,
                    last_error = 'network', updated_at = now()
             WHERE id = p_id AND status = 'running' AND lease_version = p_v RETURNING id)
  SELECT count(*)::int FROM r $$;

-- Senaryo 1: A claim eder (sürüm 1), lease dolar, B devralır (sürüm 2).
INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status, next_attempt_at) VALUES
  ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000f71', 'write_fields', 'pending', now() - interval '1 minute');

CREATE TEMP TABLE a AS SELECT * FROM pg_temp.claim();
SELECT pg_temp.expect_eq((SELECT lease_version::text FROM a), '1', 'claim: ilk sürüm 1');
SELECT pg_temp.expect_eq(pg_temp.renew((SELECT id FROM a), 1)::text, '1', 'A lease yeniler');

UPDATE zoho_sync_jobs SET updated_at = now() - interval '1 hour';   -- A'nın lease'i doldu
CREATE TEMP TABLE b AS SELECT * FROM pg_temp.claim();
SELECT pg_temp.expect_eq((SELECT lease_version::text FROM b), '2', 'devralma: B sürüm 2 alır');

SELECT pg_temp.expect_eq(pg_temp.renew((SELECT id FROM a), 1)::text, '0', 'A eski sürümle yenileyemez');
-- B hâlâ 'running' iken (status kontrolü tek başına koruyamaz; yalnızca sürüm korur):
SELECT pg_temp.expect_eq(pg_temp.complete((SELECT id FROM a), 1, 'A-REF')::text, '0', 'B çalışırken A done yazamaz (sürüm)');
SELECT pg_temp.expect_eq(pg_temp.reschedule((SELECT id FROM a), 1)::text, '0', 'B çalışırken A pending yazamaz (sürüm)');
SELECT pg_temp.expect_eq(pg_temp.kill((SELECT id FROM a), 1)::text, '0', 'B çalışırken A dead yazamaz (sürüm)');
SELECT pg_temp.expect_eq((SELECT status FROM zoho_sync_jobs), 'running', 'B çalışırken durum running kaldı');
SELECT pg_temp.expect_eq(pg_temp.complete((SELECT id FROM b), 2, 'B-REF')::text, '1', 'B sonucunu yazar');
SELECT pg_temp.expect_eq(pg_temp.complete((SELECT id FROM a), 1, 'A-REF')::text, '0', 'A done yazamaz');
SELECT pg_temp.expect_eq(pg_temp.reschedule((SELECT id FROM a), 1)::text, '0', 'A pending yazamaz');
SELECT pg_temp.expect_eq(pg_temp.kill((SELECT id FROM a), 1)::text, '0', 'A dead yazamaz');
SELECT pg_temp.expect_eq((SELECT status || '/' || zoho_ref FROM zoho_sync_jobs), 'done/B-REF',
  'son durum B''nin sonucu: eski sahip ezemedi');
SELECT pg_temp.expect_eq(pg_temp.renew((SELECT id FROM b), 2)::text, '0', 'bitmiş işte (done) yenileme yok');

-- Senaryo 2: aynı sohbetin sıralı işleri; canlı lease varken sonraki iş alınmaz, başka sohbet engellenmez.
DELETE FROM zoho_sync_jobs;
INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status, next_attempt_at, created_at) VALUES
  ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000f71', 'write_fields', 'pending', now() - interval '2 minute', now() - interval '3 minute'),
  ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000f71', 'write_fields', 'pending', now() - interval '1 minute', now() - interval '2 minute'),
  ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000f72', 'write_fields', 'pending', now() - interval '1 minute', now() - interval '2 minute');
SELECT pg_temp.expect_eq((SELECT count(*)::text FROM pg_temp.claim()), '2',
  'aynı sohbetin yalnızca en eski işi + başka sohbetin işi alınır');
SELECT pg_temp.expect_eq((SELECT count(*)::text FROM pg_temp.claim()), '0',
  'canlı lease varken aynı sohbetin sonraki işi alınmaz');

ROLLBACK;
DO $$ BEGIN RAISE NOTICE 'TÜM TESTLER GEÇTİ'; END $$;
