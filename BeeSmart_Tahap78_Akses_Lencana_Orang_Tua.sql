-- BeeSmart: izinkan akun keluarga membaca lencana anak yang memang terhubung.
-- Tidak mengubah akses admin/wali kelas atau data lencana.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'beesmart'
      AND tablename = 'streak_badges'
      AND policyname = 'streak_badges_select_related_parent'
  ) THEN
    CREATE POLICY streak_badges_select_related_parent
      ON beesmart.streak_badges
      FOR SELECT
      TO authenticated
      USING (public.bisa_akses_siswa(nisn));
  END IF;
END
$$;
