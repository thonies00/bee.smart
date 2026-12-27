-- BeeSmart Tahap 78C
-- Hak akses minimum untuk direktori akun dan pengelolaan akun keluarga.
-- Jalankan sebagai database owner di Supabase SQL Editor.
-- Tidak mengubah data, relasi, profil, akun Auth, atau kebijakan RLS.

GRANT USAGE ON SCHEMA beesmart TO authenticated, service_role;

-- Admin Edge Function memakai service_role setelah memverifikasi JWT dan role Admin.
GRANT SELECT ON TABLE beesmart.profiles TO service_role;
GRANT SELECT ON TABLE beesmart.profile_classes TO service_role;
GRANT SELECT ON TABLE beesmart.classes TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE beesmart.parent_accounts TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE beesmart.parent_student_relations TO service_role;

-- Aplikasi hanya membaca relasi milik akun keluarga yang sedang login.
-- Kebijakan RLS parent_accounts_select_own dan parent_relations_select_own tetap membatasi baris.
GRANT SELECT ON TABLE beesmart.parent_accounts TO authenticated;
GRANT SELECT ON TABLE beesmart.parent_student_relations TO authenticated;

REVOKE ALL ON TABLE beesmart.parent_accounts FROM anon;
REVOKE ALL ON TABLE beesmart.parent_student_relations FROM anon;

DO $$
BEGIN
  IF NOT has_table_privilege('service_role', 'beesmart.parent_accounts', 'SELECT')
     OR NOT has_table_privilege('service_role', 'beesmart.parent_accounts', 'INSERT')
     OR NOT has_table_privilege('service_role', 'beesmart.parent_student_relations', 'SELECT')
     OR NOT has_table_privilege('service_role', 'beesmart.profiles', 'SELECT')
     OR NOT has_table_privilege('service_role', 'beesmart.profile_classes', 'SELECT')
     OR NOT has_table_privilege('service_role', 'beesmart.classes', 'SELECT') THEN
    RAISE EXCEPTION 'Hak akses service_role belum lengkap untuk direktori siswa/keluarga.';
  END IF;
  IF NOT has_table_privilege('authenticated', 'beesmart.parent_accounts', 'SELECT')
     OR NOT has_table_privilege('authenticated', 'beesmart.parent_student_relations', 'SELECT') THEN
    RAISE EXCEPTION 'Hak SELECT authenticated untuk akun keluarga belum tersedia.';
  END IF;
  IF has_table_privilege('anon', 'beesmart.parent_accounts', 'SELECT')
     OR has_table_privilege('anon', 'beesmart.parent_student_relations', 'SELECT') THEN
    RAISE EXCEPTION 'Role anon tidak boleh membaca tabel akun keluarga.';
  END IF;
END $$;
