-- =====================================================================
-- 0004_zoho_upsert_note_to_write_fields.sql
--
-- K5 (2026-12-04): Zoho Notes kaldırıldı; iş tipi write_fields oldu.
-- Bekleyen/yarım kalmış upsert_note işlerini write_fields'e GÜVENLİ taşır.
--
-- DOKUNULMAYANLAR : done ve dead upsert_note kayıtları (geçmiş kayıttır).
-- SİLME           : hiçbir satır silinmez.
-- TAŞINANLAR      : upsert_note + pending  -> write_fields + pending
--                   upsert_note + running (lease'i 1 saatten eski, yani
--                   ölmüş worker'dan kalma) -> write_fields + pending
--   Taşınan iş: attempts = 0 (Notes hataları yeni davranışı etkilemez),
--   last_error = 'migrated_upsert_note' (yalnızca kod), updated_at = now().
--   next_attempt_at: pending'de korunur; ölmüş running'de now() olur.
--   Zoho'ya yazılacak değer zaten çalışma anında en yeni mesajdan
--   hesaplandığından eski işin içeriği taşınmaz, kayıp olmaz.
--
-- AÇIK HATA      : Son 1 saat içinde güncellenmiş bir upsert_note running
--   işi varsa (eski worker hâlâ çalışıyor olabilir) migration HATA verir ve
--   hiçbir şey değiştirmez. Önce eski worker'ları durdurun, sonra yeniden
--   deneyin; 1 saatten eski running satırları ölmüş worker'dan kalmış sayılır.
--   Beklenmeyen status değeri (pending/running/done/dead dışı) de HATA verir.
--
-- RAPOR          : Çalışırken NOTICE ile öncesi sayımları ve taşınan sayıyı
--   yazar. Tekrar çalıştırılabilir (idempotent): taşınacak satır yoksa
--   "taşınacak iş yok" bildirir.
--
-- Ön koşul : 0003 uygulanmış, eski worker'lar durdurulmuş. İnsan uygular.
-- =====================================================================

BEGIN;

-- Kontrol ile UPDATE arasında eski worker iş claim edemesin/değiştiremesin:
-- SHARE ROW EXCLUSIVE, UPDATE/INSERT/DELETE (eski worker'ın claim UPDATE'i dahil) ile çakışır;
-- düz SELECT sürer. Bekleyen yazma tamamlanana dek migration bekler.
LOCK TABLE zoho_sync_jobs IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
  v_pending       integer;
  v_running_live  integer;
  v_running_stale integer;
  v_done          integer;
  v_dead          integer;
  v_other         integer;
  v_moved         integer;
BEGIN
  SELECT
    count(*) FILTER (WHERE status = 'pending'),
    count(*) FILTER (WHERE status = 'running' AND updated_at >= now() - interval '1 hour'),
    count(*) FILTER (WHERE status = 'running' AND updated_at <  now() - interval '1 hour'),
    count(*) FILTER (WHERE status = 'done'),
    count(*) FILTER (WHERE status = 'dead'),
    count(*) FILTER (WHERE status NOT IN ('pending', 'running', 'done', 'dead'))
  INTO v_pending, v_running_live, v_running_stale, v_done, v_dead, v_other
  FROM zoho_sync_jobs
  WHERE job_type = 'upsert_note';

  RAISE NOTICE 'upsert_note öncesi: pending=%, running(canlı)=%, running(ölmüş)=%, done=% (dokunulmaz), dead=% (dokunulmaz), diğer=%',
    v_pending, v_running_live, v_running_stale, v_done, v_dead, v_other;

  IF v_running_live > 0 THEN
    RAISE EXCEPTION
      'Son 1 saatte canlı % adet upsert_note running işi var; eski worker çalışıyor olabilir. Hiçbir veri değiştirilmedi. Eski worker''ları durdurup yeniden deneyin.',
      v_running_live;
  END IF;
  IF v_other > 0 THEN
    RAISE EXCEPTION
      'Beklenmeyen status değerli % adet upsert_note kaydı var; hiçbir veri değiştirilmedi. Elle inceleyin.',
      v_other;
  END IF;

  IF v_pending + v_running_stale = 0 THEN
    RAISE NOTICE 'Taşınacak upsert_note işi yok; atlandı.';
    RETURN;
  END IF;

  UPDATE zoho_sync_jobs
  SET job_type        = 'write_fields',
      status          = 'pending',
      attempts        = 0,
      last_error      = 'migrated_upsert_note',
      next_attempt_at = CASE WHEN status = 'running' THEN now() ELSE COALESCE(next_attempt_at, now()) END,
      updated_at      = now()
  WHERE job_type = 'upsert_note' AND status IN ('pending', 'running');
  GET DIAGNOSTICS v_moved = ROW_COUNT;

  RAISE NOTICE 'upsert_note -> write_fields taşınan: % (beklenen %)', v_moved, v_pending + v_running_stale;
  IF v_moved <> v_pending + v_running_stale THEN
    RAISE EXCEPTION 'Taşınan sayı beklenenle uyuşmuyor; işlem geri alınıyor.';
  END IF;
END;
$$;

COMMIT;
