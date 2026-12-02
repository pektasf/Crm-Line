-- 0001_core kısıt ve yetki testleri (TASLAK)
--
-- YALNIZCA atılabilir, yerel, boş bir test veritabanında çalıştırılır.
-- Tüm veri sahtedir (555-01xx kurgusal numaraları, example.test alan adı).
-- Her şey tek işlem içinde çalışır ve sonunda ROLLBACK edilir.
--
-- Ön koşul (insan çalıştırır, ajan çalıştırmaz):
--   1) CREATE ROLE izgi_app NOLOGIN;      -- bkz. ADR-002
--   2) 0001_core.sql tablo sahibi rolle uygulanmış olmalı
--   3) psql -v ON_ERROR_STOP=1 -f 0001_core.constraints.sql
--      (çalıştıran rol izgi_app'e SET ROLE yapabilmeli)
--
-- Beklenen: yalnızca "GEÇTİ" bildirimleri, son satırda "TÜM TESTLER GEÇTİ".
--
-- Sabit kimlikler:
--   Org A ...0001 | birim ...0011 | kullanıcı ...0021, ...0022 | ekip ...0031
--                 | kanal ...0041 | kontak ...0051, ...0053 | hasta ...0061
--                 | chat ...0071, ...0072 | mesaj ...0081 (chat 0071),
--                 | ...0082 (chat 0072) | medya ...0091
--   Org B ...0002 | birim ...0012 | kullanıcı ...0023 | ekip ...0032
--                 | kanal ...0042 | kontak ...0052 | hasta ...0062
--                 | chat ...0073 | mesaj ...0083 | medya ...0092

BEGIN;

CREATE FUNCTION pg_temp.expect_error(p_sql text, p_state text, p_label text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = p_state THEN
      RAISE NOTICE 'GEÇTİ: %', p_label;
      RETURN;
    END IF;
    RAISE EXCEPTION 'KALDI: % (beklenen %, gelen %: %)', p_label, p_state, SQLSTATE, SQLERRM;
  END;
  RAISE EXCEPTION 'KALDI: % (hata bekleniyordu, komut başarılı oldu)', p_label;
END $$;

CREATE FUNCTION pg_temp.expect_ok(p_sql text, p_label text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RAISE NOTICE 'GEÇTİ: %', p_label;
EXCEPTION WHEN OTHERS THEN
  RAISE EXCEPTION 'KALDI: % (%: %)', p_label, SQLSTATE, SQLERRM;
END $$;

-- ---------------------------------------------------------------
-- Sahte temel veri (tablo sahibi rolle)
-- ---------------------------------------------------------------
INSERT INTO organizations (id, name) VALUES
  ('00000000-0000-0000-0000-000000000001', 'Test Org A'),
  ('00000000-0000-0000-0000-000000000002', 'Test Org B');
INSERT INTO org_units (id, organization_id, name) VALUES
  ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000001', 'Birim A'),
  ('00000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-000000000002', 'Birim B');
INSERT INTO users (id, organization_id, email, full_name) VALUES
  ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000001', 'temsilci1@example.test', 'Temsilci Bir'),
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000001', 'temsilci2@example.test', 'Temsilci İki'),
  ('00000000-0000-0000-0000-000000000023', '00000000-0000-0000-0000-000000000002', 'temsilci3@example.test', 'Temsilci Üç');
INSERT INTO teams (id, organization_id, unit_id, name) VALUES
  ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000011', 'Ekip A'),
  ('00000000-0000-0000-0000-000000000032', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000012', 'Ekip B');
INSERT INTO channels (id, organization_id, type, phone_e164, display_name, status) VALUES
  ('00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000001', 'cloud_api', '+15555550100', 'Kanal A', 'test'),
  ('00000000-0000-0000-0000-000000000042', '00000000-0000-0000-0000-000000000002', 'cloud_api', '+15555550110', 'Kanal B', 'test');
INSERT INTO contacts (id, organization_id, wa_id, phone_e164) VALUES
  ('00000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-000000000001', '15555550101', '+15555550101'),
  ('00000000-0000-0000-0000-000000000053', '00000000-0000-0000-0000-000000000001', '15555550102', '+15555550102'),
  ('00000000-0000-0000-0000-000000000052', '00000000-0000-0000-0000-000000000002', '15555550111', '+15555550111');
INSERT INTO patients (id, organization_id, zoho_module, zoho_id, full_name) VALUES
  ('00000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-000000000001', 'TEST_MODUL', 'Z-TEST-1', 'Sahte Hasta A'),
  ('00000000-0000-0000-0000-000000000062', '00000000-0000-0000-0000-000000000002', 'TEST_MODUL', 'Z-TEST-9', 'Sahte Hasta B');
INSERT INTO chats (id, organization_id, channel_id, contact_id) VALUES
  ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000051'),
  ('00000000-0000-0000-0000-000000000072', '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000053'),
  ('00000000-0000-0000-0000-000000000073', '00000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-000000000042', '00000000-0000-0000-0000-000000000052');
INSERT INTO media_objects (id, organization_id, storage_key, encrypted) VALUES
  ('00000000-0000-0000-0000-000000000091', '00000000-0000-0000-0000-000000000001', 'test/a/1', true),
  ('00000000-0000-0000-0000-000000000092', '00000000-0000-0000-0000-000000000002', 'test/b/1', true);
INSERT INTO messages (id, organization_id, chat_id, wa_message_id, direction, message_type, content, sent_at) VALUES
  ('00000000-0000-0000-0000-000000000081', '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000071', 'wamid.TEST1', 'in', 'text', 'sahte içerik', now()),
  ('00000000-0000-0000-0000-000000000082', '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000072', 'wamid.TEST2', 'in', 'text', 'sahte içerik', now()),
  ('00000000-0000-0000-0000-000000000083', '00000000-0000-0000-0000-000000000002',
   '00000000-0000-0000-0000-000000000073', 'wamid.TEST3', 'in', 'text', 'sahte içerik', now());

-- ---------------------------------------------------------------
-- Organizasyonlar arası (cross-tenant) FK reddi: beklenen 23503
-- ---------------------------------------------------------------
SELECT pg_temp.expect_error(
  $q$INSERT INTO teams (organization_id, unit_id, name)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000012', 'Karışık Ekip')$q$,
  '23503', 'cross-tenant: teams başka organizasyonun birimine bağlanamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chats (organization_id, channel_id, contact_id)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000052')$q$,
  '23503', 'cross-tenant: chat başka organizasyonun kontağını kullanamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chats (organization_id, channel_id, contact_id)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000042', '00000000-0000-0000-0000-000000000051')$q$,
  '23503', 'cross-tenant: chat başka organizasyonun kanalını kullanamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_owners (organization_id, chat_id, owner_user_id, reason)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000023', 'manual')$q$,
  '23503', 'cross-tenant: chat owner başka organizasyonun kullanıcısı olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_owners (organization_id, chat_id, owner_team_id, reason)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000032', 'manual')$q$,
  '23503', 'cross-tenant: chat owner başka organizasyonun ekibi olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_owners (organization_id, chat_id, owner_user_id, reason)
     VALUES ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000023', 'manual')$q$,
  '23503', 'cross-tenant: satırın organization_id''si chat''inkinden farklı olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_patient_links (organization_id, chat_id, patient_id, link_reason)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000062', 'manual')$q$,
  '23503', 'cross-tenant: chat başka organizasyonun hastasına bağlanamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO patient_contacts (organization_id, patient_id, contact_id, relation)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-000000000052', 'self')$q$,
  '23503', 'cross-tenant: hasta başka organizasyonun kontağına bağlanamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_grants (organization_id, chat_id, user_id, scope, kind, purpose, expires_at, granted_by)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000023', 'read', 'special', 'test', now() + interval '1 day', '00000000-0000-0000-0000-000000000021')$q$,
  '23503', 'cross-tenant: başka organizasyonun kullanıcısına chat yetkisi verilemez');

SELECT pg_temp.expect_error(
  $q$INSERT INTO team_members (organization_id, team_id, user_id)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000023')$q$,
  '23503', 'cross-tenant: ekibe başka organizasyonun kullanıcısı eklenemez');

SELECT pg_temp.expect_error(
  $q$INSERT INTO role_assignments (organization_id, user_id, role_id, scope_type, team_id)
     SELECT '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000021', id, 'team', '00000000-0000-0000-0000-000000000032' FROM roles WHERE code = 'team_lead'$q$,
  '23503', 'cross-tenant: rol kapsamı başka organizasyonun ekibi olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO messages (organization_id, chat_id, direction, patient_id, message_type, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', 'in', '00000000-0000-0000-0000-000000000062', 'text', now())$q$,
  '23503', 'cross-tenant: mesaj başka organizasyonun hastasına işaret edemez');

SELECT pg_temp.expect_error(
  $q$INSERT INTO qr_allowlist (organization_id, channel_id, contact_phone_e164, added_by)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000041', '+15555550120', '00000000-0000-0000-0000-000000000023')$q$,
  '23503', 'cross-tenant: allowlist''e başka organizasyonun kullanıcısı ekleyemez');

-- media_objects / messages
SELECT pg_temp.expect_error(
  $q$INSERT INTO messages (organization_id, chat_id, direction, media_object_id, message_type, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', 'in', '00000000-0000-0000-0000-000000000092', 'image', now())$q$,
  '23503', 'cross-tenant: mesaj başka organizasyonun medyasına işaret edemez');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO messages (organization_id, chat_id, direction, media_object_id, message_type, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', 'in', '00000000-0000-0000-0000-000000000091', 'image', now())$q$,
  'messages: aynı organizasyonun medyası kabul edilir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO media_objects (storage_key, encrypted) VALUES ('test/x', true)$q$,
  '23502', 'media_objects: organization_id zorunlu');

-- message_revisions
SELECT pg_temp.expect_error(
  $q$INSERT INTO message_revisions (organization_id, message_id, action, reason, performed_by)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000083', 'redact', 'test', '00000000-0000-0000-0000-000000000021')$q$,
  '23503', 'cross-tenant: revizyon başka organizasyonun mesajına yazılamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO message_revisions (organization_id, message_id, action, reason, performed_by)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000081', 'redact', 'test', '00000000-0000-0000-0000-000000000023')$q$,
  '23503', 'cross-tenant: revizyonu başka organizasyonun kullanıcısı yapamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO message_revisions (organization_id, message_id, action, reason, performed_by, approved_by)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000081', 'legal_erase', 'test', '00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000023')$q$,
  '23503', 'cross-tenant: revizyonu başka organizasyonun kullanıcısı onaylayamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO message_revisions (organization_id, message_id, action, reason, performed_by)
     VALUES ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000081', 'redact', 'test', '00000000-0000-0000-0000-000000000023')$q$,
  '23503', 'cross-tenant: revizyonun organization_id''si mesajınkinden farklı olamaz');

-- zoho_sync_jobs
SELECT pg_temp.expect_error(
  $q$INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000073', 'upsert_note', 'test')$q$,
  '23503', 'cross-tenant: Zoho işi başka organizasyonun sohbetine bağlanamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO zoho_sync_jobs (organization_id, chat_id, message_id, job_type, status)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000082', 'attach_media', 'test')$q$,
  '23503', 'uyumsuzluk: Zoho işinin mesajı aynı organizasyonda ama başka sohbette olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO zoho_sync_jobs (organization_id, chat_id, message_id, job_type, status)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000083', 'attach_media', 'test')$q$,
  '23503', 'uyumsuzluk: Zoho işinin mesajı başka organizasyonun sohbetinde olamaz');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO zoho_sync_jobs (organization_id, chat_id, message_id, job_type, status)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000081', 'attach_media', 'test')$q$,
  'zoho_sync_jobs: aynı sohbetin mesajı kabul edilir');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', 'upsert_note', 'test')$q$,
  'zoho_sync_jobs: message_id olmadan sohbet düzeyi iş kabul edilir');

-- message_templates
SELECT pg_temp.expect_error(
  $q$INSERT INTO message_templates (organization_id, channel_id, name, language, status)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000042', 'sablon_test', 'tr', 'draft')$q$,
  '23503', 'cross-tenant: şablon başka organizasyonun kanalına bağlanamaz');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO message_templates (organization_id, channel_id, name, language, status)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000041', 'sablon_test', 'tr', 'draft')$q$,
  'message_templates: aynı organizasyonun kanalı kabul edilir');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO message_templates (id, organization_id, channel_id, name, language, status)
     VALUES ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000042', 'sablon_b', 'tr', 'approved')$q$,
  'message_templates: B organizasyonunun şablonu eklenir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO messages (organization_id, chat_id, client_message_id, direction, template_id, message_type, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', 'cli-TEST-TPL', 'out', '00000000-0000-0000-0000-0000000000a2', 'template', now())$q$,
  '23503', 'cross-tenant: mesaj başka organizasyonun şablonuna işaret edemez');

-- webhook_events
SELECT pg_temp.expect_error(
  $q$INSERT INTO webhook_events (organization_id, channel_id, source, payload, signature_valid)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000042', 'meta', '{}'::jsonb, true)$q$,
  '23503', 'cross-tenant: webhook olayı başka organizasyonun kanalıyla kaydedilemez');

SELECT pg_temp.expect_error(
  $q$INSERT INTO webhook_events (channel_id, source, payload, signature_valid)
     VALUES ('00000000-0000-0000-0000-000000000041', 'meta', '{}'::jsonb, true)$q$,
  '23514', 'webhook_events: kanal biliniyorsa organization_id zorunlu');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO webhook_events (source, payload, signature_valid)
     VALUES ('meta', '{}'::jsonb, true)$q$,
  'webhook_events: kanalı çözülemeyen ham olay kaydedilir');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO webhook_events (organization_id, channel_id, source, payload, signature_valid)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000041', 'meta', '{}'::jsonb, true)$q$,
  'webhook_events: aynı organizasyonun kanalı kabul edilir');

-- ---------------------------------------------------------------
-- CHECK kısıtları: beklenen 23514
-- ---------------------------------------------------------------
SELECT pg_temp.expect_error(
  $q$INSERT INTO contacts (organization_id) VALUES ('00000000-0000-0000-0000-000000000001')$q$,
  '23514', 'contacts: wa_id ve phone_e164 ikisi birden boş olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO contacts (organization_id, phone_e164) VALUES ('00000000-0000-0000-0000-000000000001', '05555550102')$q$,
  '23514', 'contacts: E.164 dışı numara reddedilir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO channels (organization_id, type, phone_e164, status) VALUES ('00000000-0000-0000-0000-000000000001', 'sms', '+15555550103', 'test')$q$,
  '23514', 'channels: tanımsız kanal tipi reddedilir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_owners (organization_id, chat_id, owner_user_id, owner_team_id, reason)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000031', 'manual')$q$,
  '23514', 'chat_owners: kullanıcı ve ekip aynı anda owner olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_owners (organization_id, chat_id, reason)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', 'manual')$q$,
  '23514', 'chat_owners: owner boş olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_owners (organization_id, chat_id, owner_team_id, reason, valid_from, valid_to)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000031', 'auto', now(), now())$q$,
  '23514', 'chat_owners: valid_to > valid_from (eşit reddedilir)');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_patient_links (organization_id, chat_id, patient_id, link_reason, valid_from, valid_to)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000061', 'manual', now(), now() - interval '1 hour')$q$,
  '23514', 'chat_patient_links: valid_to > valid_from');

SELECT pg_temp.expect_error(
  $q$INSERT INTO team_members (organization_id, team_id, user_id, valid_from, valid_to)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000021', now(), now() - interval '1 day')$q$,
  '23514', 'team_members: valid_to > valid_from');

SELECT pg_temp.expect_error(
  $q$INSERT INTO messages (organization_id, chat_id, client_message_id, direction, message_type, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', 'cli-TEST-1', 'in', 'text', now())$q$,
  '23514', 'messages: gelen mesajda client_message_id dolu olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO messages (organization_id, chat_id, direction, message_type, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', 'both', 'text', now())$q$,
  '23514', 'messages: direction yalnızca in/out');

SELECT pg_temp.expect_error(
  $q$INSERT INTO role_assignments (organization_id, user_id, role_id, scope_type, unit_id)
     SELECT '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000021', id, 'org', '00000000-0000-0000-0000-000000000011' FROM roles WHERE code = 'agent'$q$,
  '23514', 'role_assignments: org kapsamında unit_id/team_id boş olmalı');

SELECT pg_temp.expect_error(
  $q$INSERT INTO role_assignments (organization_id, user_id, role_id, scope_type)
     SELECT '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000021', id, 'team' FROM roles WHERE code = 'agent'$q$,
  '23514', 'role_assignments: team kapsamında team_id zorunlu');

SELECT pg_temp.expect_error(
  $q$INSERT INTO role_assignments (organization_id, user_id, role_id, scope_type, unit_id, team_id)
     SELECT '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000021', id, 'unit', '00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000031' FROM roles WHERE code = 'unit_manager'$q$,
  '23514', 'role_assignments: unit kapsamında team_id boş olmalı');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO role_assignments (organization_id, user_id, role_id, scope_type, team_id)
     SELECT '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000021', id, 'team', '00000000-0000-0000-0000-000000000031' FROM roles WHERE code = 'team_lead'$q$,
  'role_assignments: aynı organizasyonda team kapsamı kabul edilir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_grants (organization_id, chat_id, user_id, scope, kind, purpose, expires_at, granted_by)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000022', 'read', 'special', 'test', now() - interval '1 hour', '00000000-0000-0000-0000-000000000021')$q$,
  '23514', 'chat_grants: expires_at geçmişte olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO message_revisions (organization_id, message_id, action, reason, performed_by)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000081', 'delete', 'test', '00000000-0000-0000-0000-000000000021')$q$,
  '23514', 'message_revisions: tanımsız action reddedilir');

SELECT pg_temp.expect_error(
  $q$UPDATE chats SET unread_count = -1 WHERE id = '00000000-0000-0000-0000-000000000071'$q$,
  '23514', 'chats: unread_count >= 0');

SELECT pg_temp.expect_error(
  $q$INSERT INTO zoho_sync_jobs (organization_id, chat_id, job_type, status, attempts)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', 'upsert_note', 'test', -1)$q$,
  '23514', 'zoho_sync_jobs: attempts >= 0');

SELECT pg_temp.expect_error(
  $q$INSERT INTO qr_allowlist (organization_id, channel_id, contact_phone_e164, added_by)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000041', '5555550120', '00000000-0000-0000-0000-000000000021')$q$,
  '23514', 'qr_allowlist: E.164 dışı numara reddedilir');

-- K4: zoho_module için değer varsayımı yok; herhangi bir metin kabul edilir
SELECT pg_temp.expect_ok(
  $q$INSERT INTO patients (organization_id, zoho_module, zoho_id, full_name)
     VALUES ('00000000-0000-0000-0000-000000000001', 'HerhangiBirModul', 'Z-TEST-2', 'Sahte Hasta İki')$q$,
  'patients: zoho_module serbest metin (K4 açık)');

-- ---------------------------------------------------------------
-- Tekillik ve kısmi benzersiz dizinler: beklenen 23505
-- ---------------------------------------------------------------
SELECT pg_temp.expect_error(
  $q$INSERT INTO patients (organization_id, zoho_module, zoho_id)
     VALUES ('00000000-0000-0000-0000-000000000001', 'TEST_MODUL', 'Z-TEST-1')$q$,
  '23505', 'patients: organizasyon içinde (zoho_module, zoho_id) tekil');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO patients (organization_id, zoho_module, zoho_id)
     VALUES ('00000000-0000-0000-0000-000000000002', 'TEST_MODUL', 'Z-TEST-1')$q$,
  'patients: aynı Zoho kimliği farklı organizasyonda kabul edilir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO contacts (organization_id, phone_e164) VALUES ('00000000-0000-0000-0000-000000000001', '+15555550101')$q$,
  '23505', 'contacts: organizasyon içinde phone_e164 tekil');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO contacts (organization_id, phone_e164) VALUES ('00000000-0000-0000-0000-000000000002', '+15555550101')$q$,
  'contacts: aynı numara farklı organizasyonda kabul edilir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO contacts (organization_id, wa_id) VALUES ('00000000-0000-0000-0000-000000000001', '15555550101')$q$,
  '23505', 'contacts: organizasyon içinde wa_id tekil');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO qr_allowlist (organization_id, channel_id, contact_phone_e164, added_by)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000041', '+15555550120', '00000000-0000-0000-0000-000000000021')$q$,
  'qr_allowlist: geçerli kayıt eklenir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO qr_allowlist (organization_id, channel_id, contact_phone_e164, added_by)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000041', '+15555550120', '00000000-0000-0000-0000-000000000022')$q$,
  '23505', 'qr_allowlist: kanal başına numara tekil');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO chat_owners (organization_id, chat_id, owner_team_id, reason)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000031', 'auto')$q$,
  'chat_owners: ilk güncel owner eklenir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_owners (organization_id, chat_id, owner_user_id, reason)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000021', 'manual')$q$,
  '23505', 'chat_owners: aynı chat için ikinci güncel owner olamaz');

SELECT pg_temp.expect_error(
  $q$UPDATE chat_owners SET valid_to = valid_from - interval '1 second'
     WHERE chat_id = '00000000-0000-0000-0000-000000000071' AND valid_to IS NULL$q$,
  '23514', 'chat_owners: kapatırken valid_to < valid_from reddedilir');

SELECT pg_temp.expect_ok(
  $q$UPDATE chat_owners SET valid_to = valid_from + interval '1 second'
     WHERE chat_id = '00000000-0000-0000-0000-000000000071' AND valid_to IS NULL$q$,
  'chat_owners: güncel owner kapatılır');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO chat_owners (organization_id, chat_id, owner_user_id, reason, valid_from)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000021', 'transfer', now() + interval '2 seconds')$q$,
  'chat_owners: kapanış sonrası yeni güncel owner eklenir');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO chat_patient_links (organization_id, chat_id, patient_id, link_reason)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000061', 'phone_match')$q$,
  'chat_patient_links: ilk güncel bağ eklenir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_patient_links (organization_id, chat_id, patient_id, link_reason)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000061', 'manual')$q$,
  '23505', 'chat_patient_links: chat başına tek güncel hasta bağı');

SELECT pg_temp.expect_error(
  $q$UPDATE chat_patient_links SET valid_to = valid_from
     WHERE chat_id = '00000000-0000-0000-0000-000000000071' AND valid_to IS NULL$q$,
  '23514', 'chat_patient_links: kapatırken valid_to = valid_from reddedilir');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO patient_contacts (organization_id, patient_id, contact_id, relation)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-000000000051', 'self')$q$,
  'patient_contacts: güncel bağ eklenir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO patient_contacts (organization_id, patient_id, contact_id, relation)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-000000000051', 'relative')$q$,
  '23505', 'patient_contacts: aynı hasta-kontak için tek güncel bağ');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO team_members (organization_id, team_id, user_id)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000021')$q$,
  'team_members: güncel üyelik eklenir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO team_members (organization_id, team_id, user_id, valid_from)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000021', now() + interval '1 day')$q$,
  '23505', 'team_members: aynı ekipte tek güncel üyelik');

SELECT pg_temp.expect_error(
  $q$INSERT INTO messages (organization_id, chat_id, wa_message_id, direction, message_type, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', 'wamid.TEST1', 'in', 'text', now())$q$,
  '23505', 'messages: wa_message_id tekil (tekilleştirme)');

-- ---------------------------------------------------------------
-- Uygulama rolü yetkileri (append-only): beklenen 42501
-- ---------------------------------------------------------------
SET LOCAL ROLE izgi_app;

SELECT pg_temp.expect_ok(
  $q$INSERT INTO messages (organization_id, chat_id, client_message_id, direction, message_type, content, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000071', 'cli-TEST-2', 'out', 'text', 'sahte yanıt', now())$q$,
  'izgi_app: messages INSERT yapabilir');

SELECT pg_temp.expect_error(
  $q$UPDATE messages SET content = 'x' WHERE id = '00000000-0000-0000-0000-000000000081'$q$,
  '42501', 'izgi_app: messages UPDATE yapamaz');

SELECT pg_temp.expect_error(
  $q$DELETE FROM messages WHERE id = '00000000-0000-0000-0000-000000000081'$q$,
  '42501', 'izgi_app: messages DELETE yapamaz');

SELECT pg_temp.expect_error(
  $q$TRUNCATE messages CASCADE$q$,
  '42501', 'izgi_app: messages TRUNCATE yapamaz');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO audit_logs (user_id, chat_id, action, row_hash)
     VALUES ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000071', 'test.action', 'testhash')$q$,
  'izgi_app: audit_logs INSERT yapabilir');

SELECT pg_temp.expect_error(
  $q$UPDATE audit_logs SET action = 'x'$q$,
  '42501', 'izgi_app: audit_logs UPDATE yapamaz');

SELECT pg_temp.expect_error(
  $q$DELETE FROM audit_logs$q$,
  '42501', 'izgi_app: audit_logs DELETE yapamaz');

SELECT pg_temp.expect_error(
  $q$TRUNCATE audit_logs$q$,
  '42501', 'izgi_app: audit_logs TRUNCATE yapamaz');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO message_revisions (organization_id, message_id, action, reason, performed_by)
     VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000081', 'redact', 'test', '00000000-0000-0000-0000-000000000021')$q$,
  'izgi_app: message_revisions INSERT yapabilir');

SELECT pg_temp.expect_error(
  $q$UPDATE message_revisions SET reason = 'x'$q$,
  '42501', 'izgi_app: message_revisions UPDATE yapamaz');

SELECT pg_temp.expect_error(
  $q$DELETE FROM message_revisions$q$,
  '42501', 'izgi_app: message_revisions DELETE yapamaz');

SELECT pg_temp.expect_ok(
  $q$UPDATE chats SET unread_count = 1 WHERE id = '00000000-0000-0000-0000-000000000071'$q$,
  'izgi_app: değişebilir tabloyu (chats) güncelleyebilir');

SELECT pg_temp.expect_error(
  $q$DELETE FROM chats WHERE id = '00000000-0000-0000-0000-000000000071'$q$,
  '42501', 'izgi_app: 0001''de hiçbir tabloda DELETE yetkisi yok');

SELECT pg_temp.expect_error(
  $q$INSERT INTO roles (code) VALUES ('agent2')$q$,
  '42501', 'izgi_app: roles tablosuna yazamaz');

RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'TÜM TESTLER GEÇTİ'; END $$;

ROLLBACK;
