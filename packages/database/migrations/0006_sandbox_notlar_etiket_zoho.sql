-- =====================================================================
-- 0006_sandbox_notlar_etiket_zoho.sql
--
-- Sandbox tam donanım dilimi (ADR-014, ADR-015, K38):
-- iç not, etiket, hazır yanıt, uygulama içinden Zoho bağlantısı.
-- Yalnızca yeni tablolar; mevcut veri silinmez veya değiştirilmez.
-- İnsan onayı olmadan uygulanmaz.
-- =====================================================================

BEGIN;

-- İç not: WhatsApp'a gitmez, Zoho'ya yazılmaz. Metin sandbox'ta şifreli saklanır.
-- Silme yumuşaktır (deleted_at); satır silinmez.
CREATE TABLE chat_notes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  chat_id          uuid NOT NULL REFERENCES chats (id),
  author_user_id   uuid NOT NULL REFERENCES users (id),
  body_enc         text NOT NULL,
  -- 'team': hat sahibi ve yönetici görür; 'admin': yalnız yönetici görür.
  visibility       text NOT NULL DEFAULT 'team'
                   CONSTRAINT chat_notes_visibility_chk CHECK (visibility IN ('team', 'admin')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  deleted_at       timestamptz NULL
);
CREATE INDEX chat_notes_chat_idx ON chat_notes (chat_id, created_at DESC);

CREATE TABLE tags (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  name             text NOT NULL CONSTRAINT tags_name_len_chk CHECK (char_length(name) BETWEEN 1 AND 32),
  color            text NOT NULL DEFAULT 'green'
                   CONSTRAINT tags_color_chk CHECK (color IN ('green','blue','amber','red','violet','gray')),
  created_by       uuid NULL REFERENCES users (id),
  created_at       timestamptz NOT NULL DEFAULT now(),
  archived_at      timestamptz NULL
);
CREATE UNIQUE INDEX tags_org_name_uq ON tags (organization_id, lower(name)) WHERE archived_at IS NULL;

CREATE TABLE chat_tags (
  chat_id   uuid NOT NULL REFERENCES chats (id),
  tag_id    uuid NOT NULL REFERENCES tags (id),
  added_by  uuid NULL REFERENCES users (id),
  added_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (chat_id, tag_id)
);

-- Hazır yanıt: hasta verisi içermez (şablon metni). Kimlik: sahibi yoksa herkese açık.
CREATE TABLE canned_replies (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id  uuid NOT NULL REFERENCES organizations (id),
  owner_user_id    uuid NULL REFERENCES users (id),
  title            text NOT NULL CONSTRAINT canned_title_len_chk CHECK (char_length(title) BETWEEN 1 AND 60),
  body             text NOT NULL CONSTRAINT canned_body_len_chk CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at       timestamptz NOT NULL DEFAULT now(),
  archived_at      timestamptz NULL
);

-- Zoho bağlantısı: kuruluş başına tek satır. Yenileme belirteci şifreli saklanır.
CREATE TABLE zoho_connection (
  organization_id    uuid PRIMARY KEY REFERENCES organizations (id),
  refresh_token_enc  text NOT NULL,
  accounts_base      text NOT NULL,
  api_base           text NOT NULL,
  scopes             text NOT NULL,
  connected_by       uuid NULL REFERENCES users (id),
  connected_at       timestamptz NOT NULL DEFAULT now(),
  last_error         text NULL,
  last_error_at      timestamptz NULL
);

-- OAuth CSRF koruması: tek kullanımlık, kısa ömürlü durum değeri (yalnız özeti).
CREATE TABLE zoho_oauth_states (
  state_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users (id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz NULL
);

GRANT SELECT, INSERT ON chat_notes, chat_tags, tags, canned_replies, zoho_oauth_states TO izgi_app;
GRANT UPDATE (deleted_at) ON chat_notes TO izgi_app;
GRANT UPDATE (archived_at, name, color) ON tags TO izgi_app;
GRANT UPDATE (archived_at, title, body) ON canned_replies TO izgi_app;
GRANT UPDATE (used_at) ON zoho_oauth_states TO izgi_app;
GRANT DELETE ON chat_tags, zoho_oauth_states TO izgi_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON zoho_connection TO izgi_app;

COMMIT;
