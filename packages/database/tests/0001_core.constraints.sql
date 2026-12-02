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
  ('00000000-0000-0000-0000-000000000001', 'Test Org');
INSERT INTO org_units (id, organization_id, name) VALUES
  ('00000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-000000000001', 'Test Birim');
INSERT INTO users (id, organization_id, email, full_name) VALUES
  ('00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000001', 'temsilci1@example.test', 'Temsilci Bir'),
  ('00000000-0000-0000-0000-000000000022', '00000000-0000-0000-0000-000000000001', 'temsilci2@example.test', 'Temsilci İki');
INSERT INTO teams (id, organization_id, unit_id, name) VALUES
  ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000011', 'Test Ekip');
INSERT INTO channels (id, organization_id, type, phone_e164, display_name, status) VALUES
  ('00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000001', 'cloud_api', '+15555550100', 'Test Kanal', 'test');
INSERT INTO contacts (id, organization_id, wa_id, phone_e164) VALUES
  ('00000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-000000000001', '15555550101', '+15555550101');
INSERT INTO patients (id, organization_id, zoho_module, zoho_id, full_name) VALUES
  ('00000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-000000000001', 'TEST_MODUL', 'Z-TEST-1', 'Sahte Hasta');
INSERT INTO chats (id, organization_id, channel_id, contact_id) VALUES
  ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000041', '00000000-0000-0000-0000-000000000051');
INSERT INTO messages (id, chat_id, wa_message_id, direction, message_type, content, sent_at) VALUES
  ('00000000-0000-0000-0000-000000000081', '00000000-0000-0000-0000-000000000071',
   'wamid.TEST1', 'in', 'text', 'sahte içerik', now());

-- ---------------------------------------------------------------
-- CHECK kısıtları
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
  $q$INSERT INTO chat_owners (chat_id, owner_user_id, owner_team_id, reason)
     VALUES ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000021', '00000000-0000-0000-0000-000000000031', 'manual')$q$,
  '23514', 'chat_owners: kullanıcı ve ekip aynı anda owner olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_owners (chat_id, reason) VALUES ('00000000-0000-0000-0000-000000000071', 'manual')$q$,
  '23514', 'chat_owners: owner boş olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO messages (chat_id, client_message_id, direction, message_type, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000071', 'cli-TEST-1', 'in', 'text', now())$q$,
  '23514', 'messages: gelen mesajda client_message_id dolu olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO messages (chat_id, direction, message_type, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000071', 'both', 'text', now())$q$,
  '23514', 'messages: direction yalnızca in/out');

SELECT pg_temp.expect_error(
  $q$INSERT INTO role_assignments (user_id, role_id, scope_type, scope_id)
     SELECT '00000000-0000-0000-0000-000000000021', id, 'org', '00000000-0000-0000-0000-000000000001' FROM roles WHERE code = 'agent'$q$,
  '23514', 'role_assignments: org kapsamında scope_id boş olmalı');

SELECT pg_temp.expect_error(
  $q$INSERT INTO role_assignments (user_id, role_id, scope_type)
     SELECT '00000000-0000-0000-0000-000000000021', id, 'team' FROM roles WHERE code = 'agent'$q$,
  '23514', 'role_assignments: team kapsamında scope_id zorunlu');

SELECT pg_temp.expect_error(
  $q$INSERT INTO team_members (team_id, user_id, valid_from, valid_to)
     VALUES ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000021', now(), now() - interval '1 day')$q$,
  '23514', 'team_members: valid_to > valid_from');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_grants (chat_id, user_id, scope, kind, purpose, expires_at, granted_by)
     VALUES ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000022', 'read', 'special', 'test', now() - interval '1 hour', '00000000-0000-0000-0000-000000000021')$q$,
  '23514', 'chat_grants: expires_at geçmişte olamaz');

SELECT pg_temp.expect_error(
  $q$INSERT INTO message_revisions (message_id, action, reason, performed_by)
     VALUES ('00000000-0000-0000-0000-000000000081', 'delete', 'test', '00000000-0000-0000-0000-000000000021')$q$,
  '23514', 'message_revisions: tanımsız action reddedilir');

-- K4: zoho_module için değer varsayımı yok; herhangi bir metin kabul edilir
SELECT pg_temp.expect_ok(
  $q$INSERT INTO patients (organization_id, zoho_module, zoho_id, full_name)
     VALUES ('00000000-0000-0000-0000-000000000001', 'HerhangiBirModul', 'Z-TEST-2', 'Sahte Hasta İki')$q$,
  'patients: zoho_module serbest metin (K4 açık)');

-- ---------------------------------------------------------------
-- Kısmi benzersiz dizinler
-- ---------------------------------------------------------------
SELECT pg_temp.expect_ok(
  $q$INSERT INTO chat_owners (chat_id, owner_team_id, reason) VALUES ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000031', 'auto')$q$,
  'chat_owners: ilk güncel owner eklenir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_owners (chat_id, owner_user_id, reason) VALUES ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000021', 'manual')$q$,
  '23505', 'chat_owners: aynı chat için ikinci güncel owner olamaz');

SELECT pg_temp.expect_ok(
  $q$UPDATE chat_owners SET valid_to = valid_from + interval '1 second' WHERE chat_id = '00000000-0000-0000-0000-000000000071' AND valid_to IS NULL$q$,
  'chat_owners: güncel owner kapatılır');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO chat_owners (chat_id, owner_user_id, reason, valid_from) VALUES ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000021', 'transfer', now() + interval '2 seconds')$q$,
  'chat_owners: kapanış sonrası yeni güncel owner eklenir');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO chat_patient_links (chat_id, patient_id, link_reason) VALUES ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000061', 'phone_match')$q$,
  'chat_patient_links: ilk güncel bağ eklenir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO chat_patient_links (chat_id, patient_id, link_reason) VALUES ('00000000-0000-0000-0000-000000000071', '00000000-0000-0000-0000-000000000061', 'manual')$q$,
  '23505', 'chat_patient_links: chat başına tek güncel hasta bağı');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO patient_contacts (patient_id, contact_id, relation) VALUES ('00000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-000000000051', 'self')$q$,
  'patient_contacts: güncel bağ eklenir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO patient_contacts (patient_id, contact_id, relation) VALUES ('00000000-0000-0000-0000-000000000061', '00000000-0000-0000-0000-000000000051', 'relative')$q$,
  '23505', 'patient_contacts: aynı hasta-kontak için tek güncel bağ');

SELECT pg_temp.expect_ok(
  $q$INSERT INTO team_members (team_id, user_id) VALUES ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000021')$q$,
  'team_members: güncel üyelik eklenir');

SELECT pg_temp.expect_error(
  $q$INSERT INTO team_members (team_id, user_id, valid_from) VALUES ('00000000-0000-0000-0000-000000000031', '00000000-0000-0000-0000-000000000021', now() + interval '1 day')$q$,
  '23505', 'team_members: aynı ekipte tek güncel üyelik');

SELECT pg_temp.expect_error(
  $q$INSERT INTO contacts (organization_id, wa_id) VALUES ('00000000-0000-0000-0000-000000000001', '15555550101')$q$,
  '23505', 'contacts: organizasyon içinde wa_id tekil');

SELECT pg_temp.expect_error(
  $q$INSERT INTO messages (chat_id, wa_message_id, direction, message_type, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000071', 'wamid.TEST1', 'in', 'text', now())$q$,
  '23505', 'messages: wa_message_id tekil (tekilleştirme)');

-- ---------------------------------------------------------------
-- Uygulama rolü yetkileri (append-only)
-- ---------------------------------------------------------------
SET LOCAL ROLE izgi_app;

SELECT pg_temp.expect_ok(
  $q$INSERT INTO messages (chat_id, client_message_id, direction, message_type, content, sent_at)
     VALUES ('00000000-0000-0000-0000-000000000071', 'cli-TEST-2', 'out', 'text', 'sahte yanıt', now())$q$,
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
  $q$INSERT INTO message_revisions (message_id, action, reason, performed_by)
     VALUES ('00000000-0000-0000-0000-000000000081', 'redact', 'test', '00000000-0000-0000-0000-000000000021')$q$,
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
