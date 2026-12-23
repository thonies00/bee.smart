-- BeeSmart Tahap 42
-- Batasi direktori Wali Kelas hanya pada siswa di kelas yang ditugaskan.
-- Jalankan di Supabase SQL Editor. Fungsi ini menggantikan direktori global Tahap 31.

CREATE OR REPLACE FUNCTION public.beesmart_teacher_student_directory()
RETURNS TABLE(
  nisn text,
  nama text,
  role text,
  status_siswa text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_teacher_profile_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sesi autentikasi tidak ditemukan.' USING errcode = '42501';
  END IF;

  SELECT p.id
    INTO v_teacher_profile_id
  FROM beesmart.profiles AS p
  WHERE p.auth_user_id = auth.uid()
    AND replace(lower(btrim(coalesce(p.role, ''))), ' ', '') LIKE '%walikelas%'
  LIMIT 1;

  IF v_teacher_profile_id IS NULL THEN
    RAISE EXCEPTION 'Akses hanya untuk akun Wali Kelas yang terhubung ke profil.' USING errcode = '42501';
  END IF;

  RETURN QUERY
  SELECT
    NULLIF(btrim(p.nisn), '')::text,
    NULLIF(btrim(p.nama), '')::text,
    p.role::text,
    coalesce(NULLIF(btrim(p.status_siswa), ''), 'aktif')::text
  FROM beesmart.profiles AS p
  INNER JOIN beesmart.profile_classes AS student_pc
    ON student_pc.profile_id = p.id
   AND student_pc.is_active = true
  WHERE replace(lower(btrim(coalesce(p.role, ''))), ' ', '') LIKE '%siswa%'
    AND NULLIF(btrim(coalesce(p.nisn, '')), '') IS NOT NULL
    AND NULLIF(btrim(coalesce(p.nama, '')), '') IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM beesmart.profile_classes AS teacher_pc
      WHERE teacher_pc.profile_id = v_teacher_profile_id
        AND teacher_pc.class_id = student_pc.class_id
        AND teacher_pc.is_active = true
    )
  GROUP BY p.nisn, p.nama, p.role, p.status_siswa
  ORDER BY btrim(p.nama), btrim(p.nisn);
END;
$function$;

REVOKE ALL ON FUNCTION public.beesmart_teacher_student_directory() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.beesmart_teacher_student_directory() TO authenticated;

COMMENT ON FUNCTION public.beesmart_teacher_student_directory() IS
'Wali Kelas hanya dapat membaca direktori siswa dari kelas aktif yang ditugaskan pada profil Auth saat ini.';
