-- =====================================================================
-- 0007_sandbox_not_silinmez.sql
--
-- Sandbox iç notları silinmez (ürün sahibi kararı 2026-12-10, ADR-015).
-- 0006'nın verdiği GRANT UPDATE (deleted_at) ON chat_notes geri alınır:
-- uygulama rolü not satırını artık güncelleyemez (yalnız SELECT, INSERT kalır).
-- Veri silinmez veya değiştirilmez; mevcut migration'a dokunulmaz.
-- İnsan onayı olmadan uygulanmaz.
-- =====================================================================

BEGIN;

REVOKE UPDATE (deleted_at) ON chat_notes FROM izgi_app;

COMMIT;
