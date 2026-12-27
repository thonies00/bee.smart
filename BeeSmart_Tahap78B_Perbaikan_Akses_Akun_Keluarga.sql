-- BeeSmart Tahap 78B
-- Perbaikan hak akses PostgREST untuk login keluarga dan Edge Function.
-- Jalankan satu kali di Supabase SQL Editor sebagai database owner.
-- Tidak mengubah data, relasi, akun Auth, atau kebijakan akses siswa yang sudah ada.

-- Supabase API mengakses tabel pada schema beesmart melalui role authenticated.
GRANT USAGE ON SCHEMA beesmart TO authenticated, service_role;

-- Browser hanya perlu membaca akun keluarga milik sesi yang sedang login.
-- Pembatasan baris tetap ditegakkan oleh RLS parent_accounts_select_own.
GRANT SELECT ON TABLE beesmart.parent_accounts TO authenticated;

-- Fungsi Edge menggunakan service_role setelah memverifikasi sesi Admin.
-- Hak berikut diperlukan untuk membaca, membuat, mengubah, dan menonaktifkan relasi.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE beesmart.parent_accounts TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE beesmart.parent_student_relations TO service_role;

-- Relasi hanya dibaca oleh fungsi SECURITY DEFINER dan service_role.
-- Grant SELECT ke authenticated tetap dibatasi RLS parent_relations_select_own.
GRANT SELECT ON TABLE beesmart.parent_student_relations TO authenticated;

-- Tidak memberikan hak akses kepada anon dan tidak mengubah FORCE RLS.
REVOKE ALL ON TABLE beesmart.parent_accounts FROM anon;
REVOKE ALL ON TABLE beesmart.parent_student_relations FROM anon;

-- Verifikasi hak minimum yang diharapkan.
DO $$
BEGIN
  IF NOT has_table_privilege('authenticated', 'beesmart.parent_accounts', 'SELECT') THEN
    RAISE EXCEPTION 'Grant SELECT parent_accounts untuk authenticated belum berhasil.';
  END IF;
  IF NOT has_table_privilege('service_role', 'beesmart.parent_accounts', 'INSERT') THEN
    RAISE EXCEPTION 'Grant INSERT parent_accounts untuk service_role belum berhasil.';
  END IF;
  IF has_table_privilege('anon', 'beesmart.parent_accounts', 'SELECT') THEN
    RAISE EXCEPTION 'Role anon tidak boleh memiliki SELECT parent_accounts.';
  END IF;
END $$;
