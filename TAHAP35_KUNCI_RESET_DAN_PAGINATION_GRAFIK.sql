-- BeeSmart Tahap 35
-- Mengunci RPC reset riwayat yang sebelumnya hanya memeriksa token dari browser.
-- Aman dijalankan berulang kali. Tidak menghapus atau mengubah data aplikasi.

DO $$
DECLARE
  v_fn regprocedure := to_regprocedure('public.beesmart_reset_period_history(text)');
BEGIN
  IF v_fn IS NOT NULL THEN
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_fn);
    EXECUTE format(
      'COMMENT ON FUNCTION %s IS %L',
      v_fn,
      'BeeSmart: dinonaktifkan sampai backup tersimpan dan diverifikasi server-side.'
    );
  END IF;
END
$$;

-- Hasil yang diharapkan: authenticated_can_reset = false.
SELECT
  p.oid::regprocedure AS function_name,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_reset
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname = 'beesmart_reset_period_history';
