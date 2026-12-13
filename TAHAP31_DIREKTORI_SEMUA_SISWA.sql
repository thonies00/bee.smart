-- BeeSmart Tahap 31
-- Direktori wali kelas mengembalikan SELURUH profil ber-role siswa,
-- termasuk status nonaktif/alumni. RLS tabel tetap aktif; akses dibatasi
-- oleh pemeriksaan public.is_wali_kelas() di fungsi SECURITY DEFINER.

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
BEGIN
  IF NOT coalesce(public.is_wali_kelas(), false) THEN
    RAISE EXCEPTION 'Akses hanya untuk wali kelas.' USING errcode = '42501';
  END IF;

  RETURN QUERY
  SELECT
    NULLIF(btrim(p.nisn), ''),
    NULLIF(btrim(p.nama), ''),
    p.role::text,
    coalesce(NULLIF(btrim(p.status_siswa), ''), 'aktif')::text
  FROM beesmart.profiles AS p
  WHERE replace(lower(btrim(coalesce(p.role, ''))), ' ', '') LIKE '%siswa%'
    AND nullif(btrim(coalesce(p.nisn, '')), '') IS NOT NULL
    AND nullif(btrim(coalesce(p.nama, '')), '') IS NOT NULL
  ORDER BY btrim(p.nama), btrim(p.nisn);
END;
$function$;

REVOKE ALL ON FUNCTION public.beesmart_teacher_student_directory() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.beesmart_teacher_student_directory() TO authenticated;

-- Diagnostik aman: jumlah semua profil siswa dan pemisahan status.
-- Jalankan setelah fungsi diperbarui untuk memeriksa jumlah direktori.
SELECT
  count(*) FILTER (WHERE lower(coalesce(status_siswa, 'aktif')) IN ('aktif','active','1','true')) AS siswa_aktif,
  count(*) FILTER (WHERE lower(coalesce(status_siswa, 'aktif')) NOT IN ('aktif','active','1','true')) AS siswa_nonaktif,
  count(*) AS total_profil_siswa
FROM beesmart.profiles
WHERE replace(lower(btrim(coalesce(role, ''))), ' ', '') LIKE '%siswa%'
  AND nullif(btrim(coalesce(nisn, '')), '') IS NOT NULL
  AND nullif(btrim(coalesce(nama, '')), '') IS NOT NULL;
