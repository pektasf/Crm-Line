-- =====================================================================
-- 0002_media_objects_storage_key_uq.sql
--
-- media_objects (organization_id, storage_key) tekilliği.
-- Neden : worker medya aktarımı yeniden denemede aynı storage_key için
--         çift satır üretebiliyordu (ADR-005). Yarış güvenli
--         INSERT ... ON CONFLICT bu kısıta dayanır.
-- Not   : 0001_core.sql değiştirilmedi. İnsan uygular, otomatik
--         çalıştırılmaz. Tekrar çalıştırılabilir (idempotent).
--
-- DUPLICATE VARSA BU MIGRATION BİLEREK BAŞARISIZ OLUR: mevcut veride
-- aynı (organization_id, storage_key) çifti birden çok satırdaysa kısıt
-- eklenemez. Migration hiçbir satırı silmez veya değiştirmez; çünkü
-- messages.media_object_id bu satırlara bağlı olabilir. Önce insan
-- aşağıdaki sorguyla inceleyip hangi satırın korunacağına karar vermeli:
--   SELECT organization_id, storage_key, count(*), array_agg(id)
--   FROM media_objects GROUP BY 1, 2 HAVING count(*) > 1;
-- =====================================================================

BEGIN;

DO $$
BEGIN
  -- Aynı ada sahip ama farklı tanımlı bir kısıt "zaten var" sayılmaz.
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'media_objects_org_storage_key_uq'
      AND conrelid = 'media_objects'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) = 'UNIQUE (organization_id, storage_key)'
  ) THEN
    RAISE NOTICE 'media_objects_org_storage_key_uq zaten var; atlandı.';
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM media_objects
    GROUP BY organization_id, storage_key HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION
      'media_objects içinde tekrarlı (organization_id, storage_key) var; hiçbir veri değiştirilmedi. Önce elle çözün (bkz. dosya başlığındaki sorgu).';
  END IF;

  ALTER TABLE media_objects
    ADD CONSTRAINT media_objects_org_storage_key_uq UNIQUE (organization_id, storage_key);
END;
$$;

COMMIT;
