-- 0003 (lease_version) ve 0004 (upsert_note -> write_fields) migration testleri (TASLAK)
--
-- YALNIZCA atılabilir, yerel, boş bir test veritabanında çalıştırılır.
-- Tüm veri sahtedir. Migration 0004 kendi COMMIT'ini içerdiğinden bu betik
-- tek bir işlemle sarılmaz; sonunda kendi sahte verisini siler.
--
-- Ön koşul (insan çalıştırır, ajan çalıştırmaz):
--   1) CREATE ROLE izgi_app NOLOGIN;  -- bkz. ADR-002
--   2) 0001_core.sql ve 0002_media_objects_storage_key_uq.sql uygulanmış olmalı
--   3) psql -v ON_ERROR_STOP=1 -f 0003_0004_zoho_jobs.constraints.sql
--      (betik migration dosyalarını \i ile ../migrations/ altından okur;
--       psql'i tests/ klasöründen çalıştırın)
--
-- Beklenen: yalnızca "GEÇTİ" bildirimleri, son satırda "TÜM TESTLER GEÇTİ".

CREATE FUNCTION pg_temp.expect_count(p_sql text, p_expected integer, p_label text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v integer;
BEGIN
  EXECUTE p_sql INTO v;
  IF v IS DISTINCT FROM p_expected THEN
    RAISE EXCEPTION 'KALDI: % (beklenen %, gelen %)', p_label, p_expected, v;
  END IF;
  RAISE NOTICE 'GEÇTİ: %', p_label;
END $$;

-- Sahte kimlikler: org ...0F01 | kanal ...0F41 | kontak ...0F51,0F52 | chat ...0F71,0F72
INSERT INTO organizations (id, name) VALUES ('00000000-0000-0000-0000-000000000f01', 'Test Org Zoho');
INSERT INTO channels (id, organization_id, type, phone_e164, display_name, status) VALUES
  ('00000000-0000-0000-0000-000000000f41', '00000000-0000-0000-0000-000000000f01', 'cloud_api', '+15555550190', 'Kanal Z', 'test');
INSERT INTO contacts (id, organization_id, wa_id, phone_e164) VALUES
  ('00000000-0000-0000-0000-000000000f51', '00000000-0000-0000-0000-000000000f01', '15555550191', '+15555550191'),
  ('00000000-0000-0000-0000-000000000f52', '00000000-0000-0000-0000-000000000f01', '15555550192', '+15555550192');
INSERT INTO chats (id, organization_id, channel_id, contact_id) VALUES
  ('00000000-0000-0000-0000-000000000f71', '00000000-0000-0000-0000-000000000f01',
   '00000000-0000-0000-0000-000000000f41', '00000000-0000-0000-0000-000000000f51'),
  ('00000000-0000-0000-0000-000000000f72', '00000000-0000-0000-0000-000000000f01',
   '00000000-0000-0000-0000-000000000f41', '00000000-0000-0000-0000-000000000f52');

-- ---------------------------------------------------------------- 0003
\i ../migrations/0003_zoho_sync_jobs_lease_version.sql
\i ../migrations/0003_zoho_sync_jobs_lease_version.sql

SELECT pg_temp.expect_count(
  $q$SELECT count(*)::int FROM information_schema.columns
     WHERE table_name = 'zoho_sync_jobs' AND column_name = 'lease_version'$q$,
  1, '0003: lease_version sütunu var; ikinci çalıştırma hata vermedi (idempotent)');

INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status) VALUES
  ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000f71', 'attach_media', 'test');
SELECT pg_temp.expect_count(
  $q$SELECT lease_version FROM zoho_sync_jobs WHERE job_type = 'attach_media'$q$,
  0, '0003: mevcut/yeni satırların lease_version değeri varsayılan 0');

DO $$
BEGIN
  BEGIN
    UPDATE zoho_sync_jobs SET lease_version = -1 WHERE job_type = 'attach_media';
  EXCEPTION WHEN check_violation THEN
    RAISE NOTICE 'GEÇTİ: 0003: negatif lease_version reddedilir';
    RETURN;
  END;
  RAISE EXCEPTION 'KALDI: negatif lease_version kabul edildi';
END $$;
DELETE FROM zoho_sync_jobs WHERE job_type = 'attach_media';

-- ---------------------------------------------------------------- 0004
-- Başlangıç: pending, canlı running (eski worker), done, dead upsert_note.
INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status, attempts, last_error, zoho_ref) VALUES
  ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000f71', 'upsert_note', 'pending', 3, 'http_503', NULL),
  ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000f72', 'upsert_note', 'running', 1, NULL, NULL),
  ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000f71', 'upsert_note', 'done', 1, NULL, 'NOT-1'),
  ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000f72', 'upsert_note', 'dead', 8, 'zoho_INVALID_DATA', NULL);

-- Canlı running varken migration HATA verir ve hiçbir şeyi değiştirmez.
\set ON_ERROR_STOP off
\i ../migrations/0004_zoho_upsert_note_to_write_fields.sql
ROLLBACK;
\set ON_ERROR_STOP on

SELECT pg_temp.expect_count(
  $q$SELECT count(*)::int FROM zoho_sync_jobs WHERE job_type = 'write_fields'$q$,
  0, '0004: canlı running varken hata verdi, hiçbir iş taşınmadı');
SELECT pg_temp.expect_count(
  $q$SELECT count(*)::int FROM zoho_sync_jobs WHERE job_type = 'upsert_note'$q$,
  4, '0004: canlı running varken hiçbir kayıt silinmedi/değişmedi');

-- Eski worker öldü: running satırı 2 saatlik. Şimdi taşıma çalışır.
UPDATE zoho_sync_jobs SET updated_at = now() - interval '2 hours'
WHERE job_type = 'upsert_note' AND status = 'running';
\i ../migrations/0004_zoho_upsert_note_to_write_fields.sql

SELECT pg_temp.expect_count(
  $q$SELECT count(*)::int FROM zoho_sync_jobs
     WHERE job_type = 'write_fields' AND status = 'pending' AND attempts = 0
       AND last_error = 'migrated_upsert_note' AND next_attempt_at IS NOT NULL$q$,
  2, '0004: pending ve ölmüş running işleri write_fields/pending (attempts=0) oldu');
SELECT pg_temp.expect_count(
  $q$SELECT count(*)::int FROM zoho_sync_jobs
     WHERE job_type = 'upsert_note' AND status = 'done' AND zoho_ref = 'NOT-1' AND attempts = 1$q$,
  1, '0004: done upsert_note kaydı dokunulmadan kaldı');
SELECT pg_temp.expect_count(
  $q$SELECT count(*)::int FROM zoho_sync_jobs
     WHERE job_type = 'upsert_note' AND status = 'dead' AND last_error = 'zoho_INVALID_DATA' AND attempts = 8$q$,
  1, '0004: dead upsert_note kaydı dokunulmadan kaldı');
SELECT pg_temp.expect_count(
  $q$SELECT count(*)::int FROM zoho_sync_jobs$q$,
  4, '0004: toplam kayıt sayısı değişmedi (silme yok)');

-- Tekrar çalıştırma: taşınacak iş yok, hata yok, durum aynı.
\i ../migrations/0004_zoho_upsert_note_to_write_fields.sql
SELECT pg_temp.expect_count(
  $q$SELECT count(*)::int FROM zoho_sync_jobs WHERE job_type = 'write_fields'$q$,
  2, '0004: ikinci çalıştırma idempotent');

-- Beklenmeyen status: migration hata verir, veri değişmez.
INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status) VALUES
  ('00000000-0000-0000-0000-000000000f01', '00000000-0000-0000-0000-000000000f71', 'upsert_note', 'beklenmeyen');
\set ON_ERROR_STOP off
\i ../migrations/0004_zoho_upsert_note_to_write_fields.sql
ROLLBACK;
\set ON_ERROR_STOP on
SELECT pg_temp.expect_count(
  $q$SELECT count(*)::int FROM zoho_sync_jobs WHERE job_type = 'upsert_note' AND status = 'beklenmeyen'$q$,
  1, '0004: beklenmeyen status için hata verdi, kayıt olduğu gibi kaldı');

-- Temizlik (yalnızca bu betiğin sahte verisi).
DELETE FROM zoho_sync_jobs WHERE organization_id = '00000000-0000-0000-0000-000000000f01';
DELETE FROM chats WHERE organization_id = '00000000-0000-0000-0000-000000000f01';
DELETE FROM contacts WHERE organization_id = '00000000-0000-0000-0000-000000000f01';
DELETE FROM channels WHERE organization_id = '00000000-0000-0000-0000-000000000f01';
DELETE FROM organizations WHERE id = '00000000-0000-0000-0000-000000000f01';

DO $$ BEGIN RAISE NOTICE 'TÜM TESTLER GEÇTİ'; END $$;
