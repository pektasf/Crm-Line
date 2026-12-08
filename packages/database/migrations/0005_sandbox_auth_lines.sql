-- =====================================================================
-- 0005_sandbox_auth_lines.sql
--
-- Kullanıcı girişi ve kullanıcı başına QR hattı (ADR-013, K34).
-- Yalnızca ekleme ve bir NOT NULL kaldırma; veri silinmez veya değiştirilmez.
-- İnsan onayı olmadan uygulanmaz.
-- =====================================================================

BEGIN;

CREATE TABLE user_credentials (
  user_id        uuid PRIMARY KEY REFERENCES users (id),
  password_hash  text NOT NULL,
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_sessions (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users (id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  revoked_at  timestamptz NULL
);

ALTER TABLE channels ADD COLUMN session_name text NULL;
ALTER TABLE channels ADD CONSTRAINT channels_session_name_uq UNIQUE (session_name);
-- QR okutulmadan önce hattın numarası bilinmez.
ALTER TABLE channels ALTER COLUMN phone_e164 DROP NOT NULL;
CREATE UNIQUE INDEX channels_one_qr_per_user
  ON channels (owner_user_id) WHERE type = 'qr_session' AND owner_user_id IS NOT NULL;

GRANT SELECT, INSERT, UPDATE ON user_credentials, user_sessions TO izgi_app;

COMMIT;
