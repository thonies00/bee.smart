-- BeeSmart Tahap 80 — Jalur baca aman laporan Monitoring Puasa untuk Siswa/Orang Tua
-- Tidak mengubah puasa_logs, Habit, streak, trigger, atau halaman Publik.

CREATE OR REPLACE FUNCTION public.beesmart_puasa_student_report(p_nisn text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_profile_id uuid;
  v_nisn text;
  v_monitorings jsonb := '[]'::jsonb;
  v_answers jsonb := '[]'::jsonb;
  v_profile_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesi tidak ditemukan.' USING errcode='42501';
  END IF;

  SELECT lower(coalesce(p.role,'')), p.id, nullif(btrim(p.nisn),'')
    INTO v_role, v_profile_id, v_nisn
  FROM beesmart.profiles p
  WHERE p.auth_user_id = v_uid
  ORDER BY p.created_at DESC
  LIMIT 1;

  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'Profil pengguna tidak ditemukan.' USING errcode='42501';
  END IF;

  IF v_role LIKE '%siswa%' THEN
    SELECT count(*)::integer INTO v_profile_count
    FROM beesmart.profiles p
    WHERE p.auth_user_id=v_uid
      AND lower(coalesce(p.role,'')) LIKE '%siswa%'
      AND lower(coalesce(p.status_siswa,'aktif'))='aktif';
    IF v_profile_count <> 1 THEN
      RAISE EXCEPTION 'Akun harus terhubung tepat ke satu profil siswa aktif.' USING errcode='42501';
    END IF;
    SELECT p.id, nullif(btrim(p.nisn),'') INTO v_profile_id, v_nisn
    FROM beesmart.profiles p
    WHERE p.auth_user_id=v_uid
      AND lower(coalesce(p.role,'')) LIKE '%siswa%'
      AND lower(coalesce(p.status_siswa,'aktif'))='aktif'
    LIMIT 1;
  ELSIF replace(v_role,' ','') LIKE '%ortu%' OR replace(v_role,' ','') LIKE '%orangtua%' THEN
    v_nisn := nullif(btrim(coalesce(p_nisn,'')), '');
    IF v_nisn IS NULL OR NOT coalesce(public.parent_can_access_student(v_nisn),false) THEN
      RAISE EXCEPTION 'Akun orang tua tidak memiliki akses ke siswa yang diminta.' USING errcode='42501';
    END IF;
    SELECT p.id INTO v_profile_id
    FROM beesmart.profiles p
    WHERE btrim(coalesce(p.nisn,''))=v_nisn
      AND lower(coalesce(p.role,'')) LIKE '%siswa%'
      AND lower(coalesce(p.status_siswa,'aktif'))='aktif'
    ORDER BY p.created_at DESC LIMIT 1;
    IF v_profile_id IS NULL THEN
      RAISE EXCEPTION 'Profil siswa aktif tidak ditemukan.' USING errcode='P0002';
    END IF;
  ELSE
    RAISE EXCEPTION 'Laporan ini hanya tersedia untuk siswa dan orang tua.' USING errcode='42501';
  END IF;

  SELECT coalesce(jsonb_agg(to_jsonb(m) ORDER BY m.starts_on DESC, m.created_at DESC),'[]'::jsonb)
    INTO v_monitorings
  FROM beesmart.puasa_monitorings m
  JOIN beesmart.profile_classes pc ON pc.class_id=m.class_id
    AND pc.profile_id=v_profile_id AND pc.is_active=true
  WHERE m.is_active=true;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'id',a.id,
      'monitoring_id',a.monitoring_id,
      'class_id',a.class_id,
      'period_id',a.period_id,
      'tanggal',a.tanggal,
      'answer',a.answer,
      'status',a.status,
      'source',a.source,
      'replacement_date',a.replacement_date,
      'updated_at',a.updated_at
    ) ORDER BY a.tanggal DESC),'[]'::jsonb)
    INTO v_answers
  FROM beesmart.puasa_monitoring_answers a
  WHERE a.profile_id=v_profile_id;

  RETURN jsonb_build_object(
    'status','success',
    'profile_id',v_profile_id,
    'nisn',v_nisn,
    'monitorings',v_monitorings,
    'answers',v_answers
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.beesmart_puasa_student_report(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.beesmart_puasa_student_report(text) TO authenticated;
