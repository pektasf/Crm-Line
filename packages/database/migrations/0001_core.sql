-- =====================================================================
-- 0001_core.sql — çekirdek şema
--
-- TASLAK: G0 öncesi. main'e birleşmeden değişebilir; birleştikten sonra
-- değiştirilmez (AGENTS.md kural 3), düzeltme yeni migration ile yapılır.
--
-- Kaynak : rapor v2.1 Bölüm 8.3 ve 9 (9.1 dizinler)
-- Karar  : docs/adr/ADR-002-append-only-ve-db-rolleri.md
-- Test   : packages/database/tests/0001_core.constraints.sql
--
-- Ön koşullar (insan uygular, otomatik çalıştırılmaz):
--   - PostgreSQL >= 13 (gen_random_uuid yerleşik)  [DOĞRULANACAK: ADR-001
--     sürüm belirtmiyor]
--   - izgi_app rolü bootstrap ile önceden oluşturulmuş olmalı (ADR-002).
--   - Bu dosyayı izgi_app DEĞİL, ayrı bir sahip/migration rolü uygular.
--
-- Organizasyon bütünlüğü (ADR-002):
--   Kiracı kökü tablolar (org_units, users, teams, channels, contacts,
--   patients, chats, media_objects, message_templates, messages)
--   UNIQUE (organization_id, id)
--   taşır. Bunlara başvuran tablolar bileşik FK (organization_id, x_id)
--   kullanır; böylece farklı organizasyonların kayıtları aynı satırda
--   birleşemez. Bunun için organization_id eklendi (rapora ek):
--   team_members, role_assignments, patient_contacts, chat_patient_links,
--   chat_owners, chat_grants, messages, message_revisions, media_objects,
--   message_templates, webhook_events, zoho_sync_jobs, qr_allowlist.
--   zoho_sync_jobs (chat_id, message_id) -> messages (chat_id, id): iş,
--   başka bir sohbetin mesajına işaret edemez.
--
-- Açık kalanlar:
--   [AÇIK] K4: patients.zoho_module serbest metin; değer kısıtı yok.
--   [AÇIK] Değer listesi raporda olmayan alanlar CHECK'sizdir:
--          channels.status, contacts.opt_in_status, chats.priority,
--          messages.message_type, messages.delivery_status,
--          message_templates.category, message_delivery_events.status,
--          zoho_sync_jobs.status.
--   [AÇIK] messages.delivery_status / error_* / retry_count: rapor bu
--          alanları messages'a koyuyor ama tablo değişmez. Burada yalnızca
--          ilk (insert anı) değeri tutarlar; güncel durum
--          message_delivery_events'ten türetilmeli. Karar gerekli (ADR-002).
--   [AÇIK] audit_logs hash zincirinin kim tarafından hesaplanacağı (ADR-002).
--   Not: webhook_events.status için Bölüm 9'daki 'orphan' kullanıldı;
--        Bölüm 8.2'deki 'pending_orphan' teslim olayı eşleşme durumunu
--        anlatıyor (message_delivery_events.matched).
--
-- Rapora yapılan eklemeler/değişiklikler (gözden geçirme için):
--   - Bileşik FK ile organizasyon bütünlüğü (yukarıda)
--   - patients tekilliği organizasyon kapsamlı: (organization_id, zoho_module, zoho_id)
--   - role_assignments.scope_id yerine ayrı unit_id / team_id FK + CHECK
--   - E.164 biçim CHECK'i; contacts (organization_id, wa_id) kısmi tekilliği
--   - team_members için tek güncel üyelik kısmi tekilliği
--   - Tarihçeli tablolarda valid_to > valid_from; chat_grants süre CHECK'i
--   - messages: client_message_id yalnızca direction = 'out'
--   - qr_allowlist (channel_id, contact_phone_e164) tekilliği
--   - message_revisions de append-only
--   - NULL kuralı: raporda tutarsız. NOT NULL yalnızca kimlik, FK, durum,
--     sayaç ve zaman damgası alanlarında; diğerleri NULL olabilir.
-- =====================================================================

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'izgi_app') THEN
    RAISE EXCEPTION 'izgi_app rolü yok: önce bootstrap uygulanmalı (ADR-002)';
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- ORGANİZASYON VE KULLANICI
-- ---------------------------------------------------------------------
CREATE TABLE organizations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE org_units (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  parent_unit_id   uuid NULL,
  name             text NOT NULL,
  CONSTRAINT org_units_org_id_uq UNIQUE (organization_id, id),
  CONSTRAINT org_units_parent_fk FOREIGN KEY (organization_id, parent_unit_id)
    REFERENCES org_units (organization_id, id),
  CONSTRAINT org_units_parent_not_self CHECK (parent_unit_id <> id)
);

CREATE TABLE users (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  email            text NOT NULL UNIQUE,
  full_name        text NOT NULL,
  zoho_user_id     text NULL UNIQUE,
  status           text NOT NULL DEFAULT 'active'
                   CONSTRAINT users_status_chk
                   CHECK (status IN ('active', 'suspended', 'left')),
  mfa_enabled      boolean NOT NULL DEFAULT false,
  created_at       timestamptz NOT NULL DEFAULT now(),
  left_at          timestamptz NULL,
  CONSTRAINT users_org_id_uq UNIQUE (organization_id, id)
);

CREATE TABLE teams (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  unit_id          uuid NOT NULL,
  name             text NOT NULL,
  lead_user_id     uuid NULL,
  CONSTRAINT teams_org_id_uq UNIQUE (organization_id, id),
  CONSTRAINT teams_unit_fk FOREIGN KEY (organization_id, unit_id)
    REFERENCES org_units (organization_id, id),
  CONSTRAINT teams_lead_user_fk FOREIGN KEY (organization_id, lead_user_id)
    REFERENCES users (organization_id, id)
);

CREATE TABLE team_members (
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  team_id          uuid NOT NULL,
  user_id          uuid NOT NULL,
  valid_from       timestamptz NOT NULL DEFAULT now(),
  valid_to         timestamptz NULL,
  PRIMARY KEY (team_id, user_id, valid_from),
  CONSTRAINT team_members_team_fk FOREIGN KEY (organization_id, team_id)
    REFERENCES teams (organization_id, id),
  CONSTRAINT team_members_user_fk FOREIGN KEY (organization_id, user_id)
    REFERENCES users (organization_id, id),
  CONSTRAINT team_members_valid_range CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE UNIQUE INDEX team_members_one_current
  ON team_members (team_id, user_id) WHERE valid_to IS NULL;

CREATE TABLE roles (
  id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code  text NOT NULL UNIQUE
        CONSTRAINT roles_code_chk
        CHECK (code IN ('super_admin', 'unit_manager', 'team_lead', 'agent', 'auditor'))
);
-- Referans verisi (kişisel veri değil): rol kodları şema sözleşmesinin parçası.
INSERT INTO roles (code) VALUES
  ('super_admin'), ('unit_manager'), ('team_lead'), ('agent'), ('auditor');

-- Rapordaki polimorfik scope_id yerine ayrı FK'ler: kapsam hedefi veritabanında
-- doğrulanır ve aynı organizasyonda olması zorunludur.
CREATE TABLE role_assignments (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  user_id          uuid NOT NULL,
  role_id          uuid NOT NULL REFERENCES roles (id),
  scope_type       text NOT NULL
                   CONSTRAINT role_assignments_scope_type_chk
                   CHECK (scope_type IN ('org', 'unit', 'team')),
  unit_id          uuid NULL,
  team_id          uuid NULL,
  valid_from       timestamptz NOT NULL DEFAULT now(),
  valid_to         timestamptz NULL,
  assigned_by      uuid NULL,   -- NULL: ilk kurulum/sistem
  CONSTRAINT role_assignments_user_fk FOREIGN KEY (organization_id, user_id)
    REFERENCES users (organization_id, id),
  CONSTRAINT role_assignments_unit_fk FOREIGN KEY (organization_id, unit_id)
    REFERENCES org_units (organization_id, id),
  CONSTRAINT role_assignments_team_fk FOREIGN KEY (organization_id, team_id)
    REFERENCES teams (organization_id, id),
  CONSTRAINT role_assignments_assigned_by_fk FOREIGN KEY (organization_id, assigned_by)
    REFERENCES users (organization_id, id),
  CONSTRAINT role_assignments_scope_target_chk CHECK (
       (scope_type = 'org'  AND unit_id IS NULL     AND team_id IS NULL)
    OR (scope_type = 'unit' AND unit_id IS NOT NULL AND team_id IS NULL)
    OR (scope_type = 'team' AND team_id IS NOT NULL AND unit_id IS NULL)
  ),
  CONSTRAINT role_assignments_valid_range CHECK (valid_to IS NULL OR valid_to > valid_from)
);

-- ---------------------------------------------------------------------
-- KANAL VE KİŞİLER
-- ---------------------------------------------------------------------
CREATE TABLE channels (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id       uuid NOT NULL REFERENCES organizations (id),
  type                  text NOT NULL
                        CONSTRAINT channels_type_chk
                        CHECK (type IN ('cloud_api', 'qr_session')),
  phone_e164            text NOT NULL UNIQUE
                        CONSTRAINT channels_phone_e164_chk
                        CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  display_name          text NULL,
  owner_user_id         uuid NULL,
  default_team_id       uuid NULL,
  status                text NOT NULL,          -- [AÇIK] değer listesi yok
  meta_waba_id          text NULL,
  meta_phone_number_id  text NULL,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT channels_org_id_uq UNIQUE (organization_id, id),
  CONSTRAINT channels_owner_user_fk FOREIGN KEY (organization_id, owner_user_id)
    REFERENCES users (organization_id, id),
  CONSTRAINT channels_default_team_fk FOREIGN KEY (organization_id, default_team_id)
    REFERENCES teams (organization_id, id)
);

CREATE TABLE contacts (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  wa_id            text NULL,
  phone_e164       text NULL
                   CONSTRAINT contacts_phone_e164_chk
                   CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  wa_name          text NULL,
  country_code     text NULL,
  is_business      boolean NOT NULL DEFAULT false,
  opt_in_status    text NULL,                   -- [AÇIK] değer listesi yok
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT contacts_org_id_uq UNIQUE (organization_id, id),
  CONSTRAINT contacts_org_phone_uq UNIQUE (organization_id, phone_e164),
  CONSTRAINT contacts_identity_chk CHECK (wa_id IS NOT NULL OR phone_e164 IS NOT NULL)
);
CREATE UNIQUE INDEX contacts_org_wa_id_uq
  ON contacts (organization_id, wa_id) WHERE wa_id IS NOT NULL;

CREATE TABLE patients (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  zoho_module      text NOT NULL,   -- [AÇIK] K4: değer varsayımı yapılmaz
  zoho_id          text NOT NULL,
  zoho_account_id  text NULL,
  full_name        text NULL,
  merge_history    jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT patients_org_id_uq UNIQUE (organization_id, id),
  CONSTRAINT patients_zoho_uq UNIQUE (organization_id, zoho_module, zoho_id)
);

CREATE TABLE patient_contacts (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  patient_id       uuid NOT NULL,
  contact_id       uuid NOT NULL,
  relation         text NOT NULL
                   CONSTRAINT patient_contacts_relation_chk
                   CHECK (relation IN ('self', 'relative', 'guardian', 'interpreter', 'agency', 'unknown')),
  verified         boolean NOT NULL DEFAULT false,
  valid_from       timestamptz NOT NULL DEFAULT now(),
  valid_to         timestamptz NULL,
  CONSTRAINT patient_contacts_patient_fk FOREIGN KEY (organization_id, patient_id)
    REFERENCES patients (organization_id, id),
  CONSTRAINT patient_contacts_contact_fk FOREIGN KEY (organization_id, contact_id)
    REFERENCES contacts (organization_id, id),
  CONSTRAINT patient_contacts_valid_range CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE UNIQUE INDEX patient_contacts_one_current
  ON patient_contacts (patient_id, contact_id) WHERE valid_to IS NULL;

-- ---------------------------------------------------------------------
-- SOHBET
-- ---------------------------------------------------------------------
CREATE TABLE chats (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    uuid NOT NULL REFERENCES organizations (id),
  channel_id         uuid NOT NULL,
  contact_id         uuid NOT NULL,
  status             text NOT NULL DEFAULT 'open'
                     CONSTRAINT chats_status_chk
                     CHECK (status IN ('open', 'waiting', 'closed', 'archived')),
  priority           text NULL,                 -- [AÇIK] değer listesi yok
  first_response_at  timestamptz NULL,
  last_inbound_at    timestamptz NULL,
  last_outbound_at   timestamptz NULL,
  unread_count       integer NOT NULL DEFAULT 0
                     CONSTRAINT chats_unread_count_chk CHECK (unread_count >= 0),
  sla_due_at         timestamptz NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chats_org_id_uq UNIQUE (organization_id, id),
  CONSTRAINT chats_channel_contact_uq UNIQUE (channel_id, contact_id),
  CONSTRAINT chats_channel_fk FOREIGN KEY (organization_id, channel_id)
    REFERENCES channels (organization_id, id),
  CONSTRAINT chats_contact_fk FOREIGN KEY (organization_id, contact_id)
    REFERENCES contacts (organization_id, id)
);
-- current_patient_id kolonu YOK: güncel hasta chat_patient_links'ten
-- (valid_to IS NULL) türetilir.

CREATE TABLE chat_patient_links (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  chat_id          uuid NOT NULL,
  patient_id       uuid NOT NULL,
  linked_by        uuid NULL,  -- NULL: otomatik eşleşme
  link_reason      text NOT NULL
                   CONSTRAINT chat_patient_links_reason_chk
                   CHECK (link_reason IN ('phone_match', 'manual', 'merge', 'correction')),
  valid_from       timestamptz NOT NULL DEFAULT now(),
  valid_to         timestamptz NULL,
  CONSTRAINT chat_patient_links_chat_fk FOREIGN KEY (organization_id, chat_id)
    REFERENCES chats (organization_id, id),
  CONSTRAINT chat_patient_links_patient_fk FOREIGN KEY (organization_id, patient_id)
    REFERENCES patients (organization_id, id),
  CONSTRAINT chat_patient_links_linked_by_fk FOREIGN KEY (organization_id, linked_by)
    REFERENCES users (organization_id, id),
  CONSTRAINT chat_patient_links_valid_range CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE UNIQUE INDEX chat_patient_links_one_current
  ON chat_patient_links (chat_id) WHERE valid_to IS NULL;

CREATE TABLE chat_owners (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  chat_id          uuid NOT NULL,
  owner_user_id    uuid NULL,
  owner_team_id    uuid NULL,
  valid_from       timestamptz NOT NULL DEFAULT now(),
  valid_to         timestamptz NULL,
  assigned_by      uuid NULL,  -- NULL: otomatik atama
  reason           text NOT NULL
                   CONSTRAINT chat_owners_reason_chk
                   CHECK (reason IN ('auto', 'manual', 'transfer', 'user_left', 'escalation')),
  CONSTRAINT chat_owners_chat_fk FOREIGN KEY (organization_id, chat_id)
    REFERENCES chats (organization_id, id),
  CONSTRAINT chat_owners_owner_user_fk FOREIGN KEY (organization_id, owner_user_id)
    REFERENCES users (organization_id, id),
  CONSTRAINT chat_owners_owner_team_fk FOREIGN KEY (organization_id, owner_team_id)
    REFERENCES teams (organization_id, id),
  CONSTRAINT chat_owners_assigned_by_fk FOREIGN KEY (organization_id, assigned_by)
    REFERENCES users (organization_id, id),
  CONSTRAINT chat_owners_exactly_one_owner CHECK ((owner_user_id IS NULL) <> (owner_team_id IS NULL)),
  CONSTRAINT chat_owners_valid_range CHECK (valid_to IS NULL OR valid_to > valid_from)
);
CREATE UNIQUE INDEX chat_owners_one_current
  ON chat_owners (chat_id) WHERE valid_to IS NULL;

CREATE TABLE chat_grants (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  chat_id          uuid NOT NULL,
  user_id          uuid NOT NULL,
  scope            text NOT NULL
                   CONSTRAINT chat_grants_scope_chk CHECK (scope IN ('read', 'reply', 'manage')),
  kind             text NOT NULL
                   CONSTRAINT chat_grants_kind_chk CHECK (kind IN ('special', 'handover', 'audit')),
  purpose          text NOT NULL,
  expires_at       timestamptz NOT NULL,
  granted_by       uuid NOT NULL,
  revoked_at       timestamptz NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chat_grants_chat_fk FOREIGN KEY (organization_id, chat_id)
    REFERENCES chats (organization_id, id),
  CONSTRAINT chat_grants_user_fk FOREIGN KEY (organization_id, user_id)
    REFERENCES users (organization_id, id),
  CONSTRAINT chat_grants_granted_by_fk FOREIGN KEY (organization_id, granted_by)
    REFERENCES users (organization_id, id),
  CONSTRAINT chat_grants_expiry_chk CHECK (expires_at > created_at)
);

-- ---------------------------------------------------------------------
-- MESAJ
-- ---------------------------------------------------------------------
CREATE TABLE media_objects (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  storage_key      text NOT NULL,
  mime_type        text NULL,
  size_bytes       bigint NULL CONSTRAINT media_objects_size_chk CHECK (size_bytes >= 0),
  sha256           text NULL,
  encrypted        boolean NOT NULL,
  retention_until  timestamptz NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_objects_org_id_uq UNIQUE (organization_id, id)
);

CREATE TABLE message_templates (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id   uuid NOT NULL REFERENCES organizations (id),
  channel_id        uuid NOT NULL,
  name              text NOT NULL,
  language          text NOT NULL,
  category          text NULL,                  -- [AÇIK] değer listesi yok
  status            text NOT NULL
                    CONSTRAINT message_templates_status_chk
                    CHECK (status IN ('draft', 'pending', 'approved', 'rejected', 'paused')),
  meta_template_id  text NULL,
  body              jsonb NULL,
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT message_templates_org_id_uq UNIQUE (organization_id, id),
  CONSTRAINT message_templates_channel_fk FOREIGN KEY (organization_id, channel_id)
    REFERENCES channels (organization_id, id)
);

-- messages: append-only. Uygulama rolünde UPDATE/DELETE/TRUNCATE yok.
-- zoho_* alanları burada DEĞİL, zoho_sync_jobs'tadır.
CREATE TABLE messages (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id    uuid NOT NULL REFERENCES organizations (id),
  chat_id            uuid NOT NULL,
  wa_message_id      text NULL UNIQUE,
  client_message_id  text NULL UNIQUE,
  direction          text NOT NULL
                     CONSTRAINT messages_direction_chk CHECK (direction IN ('in', 'out')),
  sender_user_id     uuid NULL,
  patient_id         uuid NULL,
  message_type       text NOT NULL,             -- [AÇIK] değer listesi yok
  content            text NULL,                 -- alan düzeyinde şifreli (Bölüm 13.2)
  media_object_id    uuid NULL,
  source_ref         jsonb NULL,
  template_id        uuid NULL,
  delivery_status    text NULL,                 -- [AÇIK] yalnızca ilk değer; bkz. başlık
  error_code         text NULL,
  error_message      text NULL,
  retry_count        integer NOT NULL DEFAULT 0
                     CONSTRAINT messages_retry_count_chk CHECK (retry_count >= 0),
  content_hash       text NULL,
  sent_at            timestamptz NOT NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT messages_org_id_uq UNIQUE (organization_id, id),
  CONSTRAINT messages_chat_id_uq UNIQUE (chat_id, id),
  CONSTRAINT messages_chat_fk FOREIGN KEY (organization_id, chat_id)
    REFERENCES chats (organization_id, id),
  CONSTRAINT messages_sender_user_fk FOREIGN KEY (organization_id, sender_user_id)
    REFERENCES users (organization_id, id),
  CONSTRAINT messages_patient_fk FOREIGN KEY (organization_id, patient_id)
    REFERENCES patients (organization_id, id),
  CONSTRAINT messages_media_object_fk FOREIGN KEY (organization_id, media_object_id)
    REFERENCES media_objects (organization_id, id),
  CONSTRAINT messages_template_fk FOREIGN KEY (organization_id, template_id)
    REFERENCES message_templates (organization_id, id),
  CONSTRAINT messages_client_id_outbound_only CHECK (direction = 'out' OR client_message_id IS NULL)
);

-- message_revisions: append-only (redaksiyon/düzeltme yeni satırdır).
CREATE TABLE message_revisions (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id        uuid NOT NULL REFERENCES organizations (id),
  message_id             uuid NOT NULL,
  action                 text NOT NULL
                         CONSTRAINT message_revisions_action_chk
                         CHECK (action IN ('redact', 'correct', 'legal_erase')),
  reason                 text NOT NULL,
  performed_by           uuid NOT NULL,
  approved_by            uuid NULL,
  previous_content_hash  text NULL,
  created_at             timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT message_revisions_message_fk FOREIGN KEY (organization_id, message_id)
    REFERENCES messages (organization_id, id),
  CONSTRAINT message_revisions_performed_by_fk FOREIGN KEY (organization_id, performed_by)
    REFERENCES users (organization_id, id),
  CONSTRAINT message_revisions_approved_by_fk FOREIGN KEY (organization_id, approved_by)
    REFERENCES users (organization_id, id)
);

-- ---------------------------------------------------------------------
-- OLAY VE SENKRON
-- ---------------------------------------------------------------------
-- organization_id NULL olabilir: ham olay, kanalı/organizasyonu çözülemese de
-- kaydedilir (imza doğrula -> ham kaydet -> 200). Kanal biliniyorsa
-- organizasyon da zorunludur; aksi halde bileşik FK (MATCH SIMPLE) atlanırdı.
CREATE TABLE webhook_events (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NULL REFERENCES organizations (id),
  channel_id       uuid NULL,
  source           text NOT NULL
                   CONSTRAINT webhook_events_source_chk CHECK (source IN ('meta', 'waha')),
  payload          jsonb NOT NULL,
  signature_valid  boolean NOT NULL,
  received_at      timestamptz NOT NULL DEFAULT now(),
  processed_at     timestamptz NULL,
  status           text NOT NULL DEFAULT 'received'
                   CONSTRAINT webhook_events_status_chk
                   CHECK (status IN ('received', 'processed', 'failed', 'orphan')),
  CONSTRAINT webhook_events_channel_fk FOREIGN KEY (organization_id, channel_id)
    REFERENCES channels (organization_id, id),
  CONSTRAINT webhook_events_channel_needs_org_chk
    CHECK (channel_id IS NULL OR organization_id IS NOT NULL)
);

CREATE TABLE message_delivery_events (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id     uuid NULL REFERENCES messages (id),  -- NULL: henüz eşleşmedi
  wa_message_id  text NOT NULL,
  status         text NOT NULL,                       -- [AÇIK] değer listesi yok
  occurred_at    timestamptz NOT NULL,
  raw_event_id   uuid NOT NULL REFERENCES webhook_events (id),
  matched        boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE zoho_sync_jobs (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  chat_id          uuid NOT NULL,
  message_id       uuid NULL,
  job_type         text NOT NULL
                   CONSTRAINT zoho_sync_jobs_job_type_chk
                   CHECK (job_type IN ('upsert_note', 'write_fields', 'attach_media', 'merge_relink')),
  status           text NOT NULL,               -- [AÇIK] değer listesi yok
  attempts         integer NOT NULL DEFAULT 0
                   CONSTRAINT zoho_sync_jobs_attempts_chk CHECK (attempts >= 0),
  next_attempt_at  timestamptz NULL,
  last_error       text NULL,
  zoho_ref         text NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT zoho_sync_jobs_chat_fk FOREIGN KEY (organization_id, chat_id)
    REFERENCES chats (organization_id, id),
  CONSTRAINT zoho_sync_jobs_chat_message_fk FOREIGN KEY (chat_id, message_id)
    REFERENCES messages (chat_id, id)
);

CREATE TABLE assignment_rules (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  priority         integer NOT NULL,
  condition        jsonb NOT NULL,
  action           jsonb NOT NULL,
  enabled          boolean NOT NULL DEFAULT false
);

CREATE TABLE qr_allowlist (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id     uuid NOT NULL REFERENCES organizations (id),
  channel_id          uuid NOT NULL,
  contact_phone_e164  text NOT NULL
                      CONSTRAINT qr_allowlist_phone_e164_chk
                      CHECK (contact_phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  added_by            uuid NOT NULL,
  created_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT qr_allowlist_channel_fk FOREIGN KEY (organization_id, channel_id)
    REFERENCES channels (organization_id, id),
  CONSTRAINT qr_allowlist_added_by_fk FOREIGN KEY (organization_id, added_by)
    REFERENCES users (organization_id, id),
  CONSTRAINT qr_allowlist_channel_phone_uq UNIQUE (channel_id, contact_phone_e164)
);

-- ---------------------------------------------------------------------
-- DENETİM (append-only, zincirleme hash)
-- chat_id / patient_id bilerek FK'siz: denetim kaydı imha/anonimleştirmeden
-- bağımsız yaşar. Hash hesaplama yöntemi [AÇIK] (ADR-002).
-- ---------------------------------------------------------------------
CREATE TABLE audit_logs (
  id           bigserial PRIMARY KEY,
  user_id      uuid NULL REFERENCES users (id),
  chat_id      uuid NULL,
  patient_id   uuid NULL,
  action       text NOT NULL,
  target_type  text NULL,
  target_id    text NULL,
  metadata     jsonb NULL,
  ip_address   inet NULL,
  user_agent   text NULL,
  occurred_at  timestamptz NOT NULL DEFAULT now(),
  prev_hash    text NULL,       -- NULL yalnızca zincirin ilk satırında
  row_hash     text NOT NULL
);

-- ---------------------------------------------------------------------
-- DİZİNLER (Bölüm 9.1, asgari)
-- ---------------------------------------------------------------------
CREATE INDEX messages_chat_sent_at_idx        ON messages (chat_id, sent_at DESC);
CREATE INDEX chats_inbox_idx                  ON chats (channel_id, status, last_inbound_at DESC);
CREATE INDEX chat_owners_current_user_idx     ON chat_owners (owner_user_id) WHERE valid_to IS NULL;
CREATE INDEX chat_owners_current_team_idx     ON chat_owners (owner_team_id) WHERE valid_to IS NULL;
CREATE INDEX zoho_sync_jobs_retry_idx         ON zoho_sync_jobs (status, next_attempt_at);
CREATE INDEX webhook_events_status_idx        ON webhook_events (status, received_at);
CREATE INDEX audit_logs_chat_idx              ON audit_logs (chat_id, occurred_at);
CREATE INDEX audit_logs_user_idx              ON audit_logs (user_id, occurred_at);

-- ---------------------------------------------------------------------
-- YETKİLER (ADR-002)
-- En az yetki: 0001'de izgi_app'e hiçbir tabloda DELETE verilmez.
-- Tarihçeli kayıtlar silinmez, valid_to ile kapatılır.
-- ---------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO izgi_app;

-- Salt okunur referans verisi
GRANT SELECT ON roles TO izgi_app;

-- Değişebilir tablolar: SELECT, INSERT, UPDATE
GRANT SELECT, INSERT, UPDATE ON
  organizations, org_units, users, teams, team_members, role_assignments,
  channels, contacts, patients, patient_contacts,
  chats, chat_patient_links, chat_owners, chat_grants,
  media_objects, message_templates,
  webhook_events, message_delivery_events, zoho_sync_jobs,
  assignment_rules, qr_allowlist
TO izgi_app;

-- Append-only tablolar: yalnızca SELECT, INSERT
GRANT SELECT, INSERT ON messages, message_revisions, audit_logs TO izgi_app;
REVOKE UPDATE, DELETE, TRUNCATE ON messages, message_revisions, audit_logs FROM izgi_app;
GRANT USAGE ON SEQUENCE audit_logs_id_seq TO izgi_app;

COMMIT;
