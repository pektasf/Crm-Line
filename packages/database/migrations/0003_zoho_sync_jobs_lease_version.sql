-- =====================================================================
-- 0003_zoho_sync_jobs_lease_version.sql
--
-- zoho_sync_jobs.lease_version: lease çitleme (fencing) sürümü.
-- Neden : lease süresi dolan iş başka worker'a geçebilir; eski worker geç
--         kalıp sonucu (done/pending/dead) yeni worker'ın sonucunun üstüne
--         yazamamalı (ADR-005, "Lease çitleme"). Her claim sürümü 1 artırır;
--         durum yazan sorgular `lease_version = <claim anındaki değer>` ister.
-- Not   : 0001_core.sql değiştirilmedi. İnsan uygular, otomatik
--         çalıştırılmaz. Tekrar çalıştırılabilir (idempotent). Veri
--         silinmez veya değiştirilmez; mevcut satırlar 0 sürümüyle kalır.
-- Sıra  : Bu migration, çitleme yapan yeni worker sürümünden ÖNCE uygulanır.
--         (Eski worker bu sütunu bilmez; sütun varlığı onu bozmaz.)
-- =====================================================================

BEGIN;

ALTER TABLE zoho_sync_jobs
  ADD COLUMN IF NOT EXISTS lease_version integer NOT NULL DEFAULT 0;

-- Sütun önceden (kısıtsız) eklenmiş olsa da kısıt ayrıca, idempotent eklenir.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'zoho_sync_jobs_lease_version_chk'
      AND conrelid = 'zoho_sync_jobs'::regclass
  ) THEN
    ALTER TABLE zoho_sync_jobs
      ADD CONSTRAINT zoho_sync_jobs_lease_version_chk CHECK (lease_version >= 0);
  END IF;
END;
$$;

COMMIT;
