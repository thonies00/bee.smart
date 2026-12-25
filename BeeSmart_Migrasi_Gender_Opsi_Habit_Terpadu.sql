-- BeeSmart integrated update: student gender + gender-specific habit options.
-- Run once in Supabase SQL Editor. Existing student rows remain untouched; gender stays NULL
-- until an administrator completes it in Manajemen Siswa.
BEGIN;
ALTER TABLE beesmart.profiles ADD COLUMN IF NOT EXISTS gender text;
ALTER TABLE beesmart.habit_config ADD COLUMN IF NOT EXISTS opsi_gender jsonb NOT NULL DEFAULT '{}'::jsonb;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='profiles_gender_valid_check') THEN
    ALTER TABLE beesmart.profiles ADD CONSTRAINT profiles_gender_valid_check
      CHECK (gender IS NULL OR upper(gender) IN ('PUTRA','PUTRI')) NOT VALID;
  END IF;
END $$;

COMMENT ON COLUMN beesmart.profiles.gender IS 'Gender siswa: PUTRA atau PUTRI. NULL hanya untuk data lama yang belum dilengkapi.';
COMMENT ON COLUMN beesmart.habit_config.opsi_gender IS 'Opsi per gender: {"UMUM":[{"label":"...","score":0}],"PUTRA":[...],"PUTRI":[...]}. Skor terpisah dari streak.';

CREATE OR REPLACE FUNCTION public.admin_tambah_siswa_v2(
 p_nama text,p_nisn text,p_username text,p_angkatan text,p_class_id uuid,p_gender text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE v_id uuid; v_gender text:=upper(btrim(coalesce(p_gender,'')));
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses hanya untuk Admin'; END IF;
 IF v_gender NOT IN ('PUTRA','PUTRI') THEN RAISE EXCEPTION 'Jenis kelamin wajib dipilih: PUTRA atau PUTRI.'; END IF;
 v_id:=public.admin_tambah_siswa(p_nama,p_nisn,p_username,p_angkatan,p_class_id);
 UPDATE beesmart.profiles SET gender=v_gender,updated_at=now() WHERE id=v_id;
 RETURN v_id;
END; $fn$;

CREATE OR REPLACE FUNCTION public.admin_edit_siswa_v2(
 p_profile_id uuid,p_nama text,p_nisn text,p_username text,p_angkatan text,p_gender text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE v_gender text:=upper(btrim(coalesce(p_gender,''))); v_ok boolean;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses hanya untuk Admin'; END IF;
 IF v_gender NOT IN ('PUTRA','PUTRI') THEN RAISE EXCEPTION 'Jenis kelamin wajib dipilih: PUTRA atau PUTRI.'; END IF;
 v_ok:=public.admin_edit_siswa(p_profile_id,p_nama,p_nisn,p_username,p_angkatan);
 UPDATE beesmart.profiles SET gender=v_gender,updated_at=now() WHERE id=p_profile_id AND role='Siswa';
 RETURN v_ok;
END; $fn$;

CREATE OR REPLACE FUNCTION public.admin_impor_siswa_massal_v2(p_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE r jsonb; v_gender text; v_baris integer; v_ok integer:=0; v_bad integer:=0; v_errors jsonb:='[]'::jsonb; v_id uuid;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses hanya untuk Admin'; END IF;
 IF p_rows IS NULL OR jsonb_typeof(p_rows)<>'array' OR jsonb_array_length(p_rows)=0 THEN RAISE EXCEPTION 'Data impor harus berupa array yang tidak kosong.'; END IF;
 IF jsonb_array_length(p_rows)>500 THEN RAISE EXCEPTION 'Maksimal 500 siswa per sekali impor.'; END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
  v_baris:=NULLIF(r->>'baris_excel','')::integer; v_gender:=upper(btrim(coalesce(r->>'gender','')));
  BEGIN
   IF v_gender NOT IN ('PUTRA','PUTRI') THEN RAISE EXCEPTION 'Jenis kelamin wajib PUTRA atau PUTRI.'; END IF;
   SELECT public.admin_tambah_siswa_v2(r->>'nama',r->>'nisn',r->>'username',r->>'angkatan',c.id,v_gender)
    INTO v_id FROM beesmart.classes c WHERE upper(c.code)=upper(btrim(r->>'kode_kelas')) AND c.is_active=true LIMIT 1;
   IF v_id IS NULL THEN RAISE EXCEPTION 'Kode kelas tidak ditemukan atau tidak aktif.'; END IF;
   v_ok:=v_ok+1;
  EXCEPTION WHEN OTHERS THEN
   v_bad:=v_bad+1; v_errors:=v_errors||jsonb_build_array(jsonb_build_object('baris_excel',v_baris,'nama',r->>'nama','nisn',r->>'nisn','pesan',SQLERRM));
  END;
 END LOOP;
 RETURN jsonb_build_object('berhasil',v_ok,'gagal',v_bad,'errors',v_errors);
END; $fn$;

CREATE OR REPLACE FUNCTION public.save_daily_habits(p_tanggal date, p_habits jsonb, p_reasons jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_nisn text;
  v_nama text;
  v_role text;
  v_status_siswa text;
  v_gender text;
  v_options jsonb;
  v_period_id text;
  v_period_start date;
  v_period_end date;
  v_active_period_count integer;
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_yesterday date;
  v_habit_count integer;
  v_missing text;
  v_unknown text;
  v_h record;
  v_answer text;
  v_reason text;
  v_score numeric;
  v_max_score numeric;
  v_raw_score numeric := 0;
  v_total_max numeric := 0;
  v_scaled_score integer := 0;
  v_global_start date;
  v_baseline date;
  v_eval_from date;
  v_old_streak integer := 0;
  v_streak integer := 0;
  v_old_penalty integer := 0;
  v_penalty integer := 0;
  v_missed_run integer := 0;
  v_pending boolean := FALSE;
  v_complete_today boolean := FALSE;
  v_day date;
  v_day_complete boolean;
  v_last_update date;
  v_last_evaluated date;
  v_level integer := 0;
  v_old_level integer := 0;
  v_new_level integer := 0;
  v_notif text := NULL;
  v_result record;
  v_level_names text[] := ARRAY[
    'Padam','Percikan','Bara Awal','Api Kecil','Pijar Dinamis',
    'Melesat Cepat','Guntur Elektrik','Petir Badai','Zamrud Hebat',
    'Amethyst Magis','Supernova','Bintang Emas','Safir Es',
    'Berlian Abadi','Mahkota Raja','Legenda Dewa'
  ];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sesi tidak valid. Silakan login kembali.';
  END IF;

  IF p_tanggal IS NULL
     OR p_habits IS NULL
     OR jsonb_typeof(p_habits) <> 'object' THEN
    RAISE EXCEPTION 'Data isian tidak lengkap.';
  END IF;

  IF p_reasons IS NULL THEN
    p_reasons := '{}'::jsonb;
  ELSIF jsonb_typeof(p_reasons) <> 'object' THEN
    RAISE EXCEPTION 'Format alasan habit tidak valid.';
  END IF;

  SELECT p.nisn, p.nama, p.role, p.status_siswa, p.gender
    INTO v_nisn, v_nama, v_role, v_status_siswa, v_gender
  FROM beesmart.profiles p
  WHERE p.auth_user_id = v_uid
  LIMIT 1
  FOR UPDATE;

  IF v_nisn IS NULL OR LOWER(COALESCE(v_role, '')) NOT LIKE '%siswa%' THEN
    RAISE EXCEPTION 'Hanya akun siswa yang dapat menyimpan habit.';
  END IF;

  IF LOWER(BTRIM(COALESCE(v_status_siswa, ''))) <> 'aktif' THEN
    RAISE EXCEPTION 'Akun siswa tidak aktif. Hubungi wali kelas.';
  END IF;

  IF upper(COALESCE(v_gender,'')) NOT IN ('PUTRA','PUTRI') THEN
    RAISE EXCEPTION 'Jenis kelamin profil belum diatur. Hubungi wali kelas atau administrator.';
  END IF;

  SELECT COUNT(*)::integer
    INTO v_active_period_count
  FROM beesmart.monitoring_periods mp
  WHERE UPPER(mp.status) = 'AKTIF';

  IF v_active_period_count = 0 THEN
    RAISE EXCEPTION 'Tidak ada periode pemantauan yang aktif.';
  ELSIF v_active_period_count > 1 THEN
    RAISE EXCEPTION 'Terdapat lebih dari satu periode aktif. Hubungi administrator.';
  END IF;

  SELECT mp.period_id, mp.tanggal_mulai, mp.tanggal_selesai
    INTO v_period_id, v_period_start, v_period_end
  FROM beesmart.monitoring_periods mp
  WHERE UPPER(mp.status) = 'AKTIF';

  IF p_tanggal < v_period_start
     OR (v_period_end IS NOT NULL AND p_tanggal > v_period_end)
     OR p_tanggal > v_today THEN
    RAISE EXCEPTION 'Tanggal habit berada di luar rentang periode atau tanggal mendatang.';
  END IF;

  SELECT COUNT(*)::integer
    INTO v_habit_count
  FROM beesmart.habit_config hc
  WHERE COALESCE(hc.is_active, TRUE);

  IF v_habit_count = 0 THEN
    RAISE EXCEPTION 'Konfigurasi kebiasaan belum tersedia.';
  END IF;

  SELECT STRING_AGG(hc.label, ', ' ORDER BY hc.label)
    INTO v_missing
  FROM beesmart.habit_config hc
  WHERE COALESCE(hc.is_active, TRUE)
    AND (
      NOT (p_habits ? hc.id::text)
      OR NULLIF(BTRIM(COALESCE(p_habits ->> hc.id::text, '')), '') IS NULL
    );

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION 'Lengkapi seluruh kebiasaan sebelum menyimpan: %', v_missing;
  END IF;

  SELECT STRING_AGG(k.key, ', ' ORDER BY k.key)
    INTO v_unknown
  FROM jsonb_each(p_habits) AS k
  WHERE NOT EXISTS (
    SELECT 1
    FROM beesmart.habit_config hc
    WHERE hc.id::text = k.key
      AND COALESCE(hc.is_active, TRUE)
  );

  IF v_unknown IS NOT NULL THEN
    RAISE EXCEPTION 'Terdapat ID habit yang tidak dikenal atau tidak aktif: %', v_unknown;
  END IF;

  -- Validasi seluruh jawaban dan alasan sebelum mengubah data apa pun.
  FOR v_h IN
    SELECT hc.id, hc.label, hc.pilihan_jawaban, hc.skor_jawaban,
           hc.has_reason, hc.trigger_condition, hc.opsi_gender
    FROM beesmart.habit_config hc
    WHERE COALESCE(hc.is_active, TRUE)
    ORDER BY hc.id
  LOOP
    v_answer := BTRIM(p_habits ->> v_h.id::text);
    v_reason := NULLIF(BTRIM(COALESCE(p_reasons ->> v_h.id::text, '')), '');
    v_options := (
      SELECT COALESCE(jsonb_agg(z.option_value ORDER BY z.source_order, z.option_order), '[]'::jsonb)
      FROM (
        SELECT c.value AS option_value, 1 AS source_order, c.ordinality AS option_order
        FROM jsonb_array_elements(COALESCE(v_h.opsi_gender -> 'UMUM', '[]'::jsonb)) WITH ORDINALITY c(value, ordinality)
        WHERE NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(COALESCE(v_h.opsi_gender -> upper(COALESCE(v_gender,'')), '[]'::jsonb)) g(value)
          WHERE lower(btrim(g.value->>'label')) = lower(btrim(c.value->>'label'))
        )
        UNION ALL
        SELECT g.value AS option_value, 2 AS source_order, g.ordinality AS option_order
        FROM jsonb_array_elements(COALESCE(v_h.opsi_gender -> upper(COALESCE(v_gender,'')), '[]'::jsonb)) WITH ORDINALITY g(value, ordinality)
      ) z
    );
    IF jsonb_typeof(v_options) IS DISTINCT FROM 'array' OR jsonb_array_length(v_options)=0 THEN
      v_options := (SELECT COALESCE(jsonb_agg(jsonb_build_object('label',p.value,'score',COALESCE(s.value::numeric,0)) ORDER BY p.ordinality),'[]'::jsonb) FROM jsonb_array_elements_text(v_h.pilihan_jawaban) WITH ORDINALITY p(value,ordinality) LEFT JOIN jsonb_array_elements_text(v_h.skor_jawaban) WITH ORDINALITY s(value,ordinality) ON s.ordinality=p.ordinality);
    END IF;

    IF jsonb_typeof(v_options) IS DISTINCT FROM 'array' OR jsonb_array_length(v_options)=0 THEN
      RAISE EXCEPTION 'Konfigurasi opsi untuk gender siswa belum tersedia: %', v_h.label;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_options) AS x(value)
      WHERE LOWER(BTRIM(x.value->>'label')) = LOWER(v_answer)
    ) THEN
      RAISE EXCEPTION 'Pilihan jawaban untuk habit "%" tidak valid.', v_h.label;
    END IF;

    IF LOWER(COALESCE(v_h.has_reason, '')) IN ('ya','true','1')
       AND NULLIF(BTRIM(COALESCE(v_h.trigger_condition, '')), '') IS NOT NULL
       AND LOWER(v_answer) = LOWER(BTRIM(v_h.trigger_condition))
       AND v_reason IS NULL THEN
      RAISE EXCEPTION 'Alasan untuk habit "%" wajib diisi.', v_h.label;
    END IF;

    SELECT COALESCE((x.value->>'score')::numeric, 0)
      INTO v_score
    FROM jsonb_array_elements(v_options) AS x(value)
    WHERE LOWER(BTRIM(x.value->>'label')) = LOWER(v_answer)
    LIMIT 1;

    SELECT COALESCE(MAX((x.value->>'score')::numeric), 0)
      INTO v_max_score
    FROM jsonb_array_elements(v_options) AS x(value);

    v_raw_score := v_raw_score + COALESCE(v_score, 0);
    v_total_max := v_total_max + COALESCE(v_max_score, 0);
  END LOOP;

  IF v_total_max > 0 THEN
    v_scaled_score := ROUND((v_raw_score / v_total_max) * 100)::integer;
  END IF;

  v_yesterday := v_today - 1;

  -- Awal pemantauan selalu mengikuti tanggal mulai periode.
  v_global_start := v_period_start;

  -- Jika belum ada entri sama sekali, pemantauan dimulai hari ini,
  -- yaitu tanggal pertama data benar-benar dikirim ke sistem.
  v_global_start := COALESCE(v_global_start, v_today);
  v_baseline := GREATEST(v_period_start, v_global_start);

  -- Buat status jika belum ada. Marker awal = sehari sebelum baseline.
  INSERT INTO beesmart.streak_status
    (nisn, period_id, streak_count, sisa_pulih, multiplier, level,
     missed_run, last_update, last_evaluated_date,
     level_anchor_streak, penalty_applied)
  VALUES
    (v_nisn, v_period_id, 0, 3, 1, 0, 0, NULL,
     v_baseline - 1, 0, 0)
  ON CONFLICT (period_id, nisn) DO NOTHING;

  SELECT COALESCE(ss.streak_count, 0),
         COALESCE(ss.penalty_applied, 0),
         COALESCE(ss.missed_run, 0),
         ss.last_update,
         ss.last_evaluated_date,
         COALESCE(ss.level, 0)
    INTO v_old_streak, v_old_penalty, v_missed_run,
         v_last_update, v_last_evaluated, v_old_level
  FROM beesmart.streak_status ss
  WHERE ss.period_id = v_period_id
    AND ss.nisn = v_nisn
  FOR UPDATE;

  v_streak := v_old_streak;
  v_penalty := v_old_penalty;

  -- last_evaluated_date sekarang bermakna tanggal yang benar-benar
  -- sudah diproses. Evaluasi dimulai sehari sesudahnya.
  v_eval_from := GREATEST(
    v_baseline,
    COALESCE(v_last_evaluated + 1, v_baseline)
  );

  -- Evaluasi dilakukan SEBELUM menyimpan rapel berdasarkan data lama.
  -- Penalti yang telah jatuh tempo tidak bisa dihindari dengan rapel.
  SELECT *
    INTO v_result
  FROM public.beesmart_advance_streak_state(
    v_nisn,
    v_period_id,
    v_eval_from,
    v_yesterday,
    v_streak,
    v_missed_run,
    v_penalty
  );

  v_streak := v_result.result_streak_count;
  v_missed_run := v_result.result_missed_run;
  v_penalty := v_result.result_penalty_applied;
  v_last_evaluated := v_result.result_last_evaluated_date;
  v_notif := v_result.result_notif;

  -- Simpan semua habit aktif setelah evaluasi hari yang sudah jatuh tempo.
  FOR v_h IN
    SELECT hc.id, hc.label, hc.pilihan_jawaban, hc.skor_jawaban,
           hc.has_reason, hc.trigger_condition, hc.opsi_gender
    FROM beesmart.habit_config hc
    WHERE COALESCE(hc.is_active, TRUE)
    ORDER BY hc.id
  LOOP
    v_answer := BTRIM(p_habits ->> v_h.id::text);
    v_reason := NULLIF(BTRIM(COALESCE(p_reasons ->> v_h.id::text, '')), '');
    v_options := (
      SELECT COALESCE(jsonb_agg(z.option_value ORDER BY z.source_order, z.option_order), '[]'::jsonb)
      FROM (
        SELECT c.value AS option_value, 1 AS source_order, c.ordinality AS option_order
        FROM jsonb_array_elements(COALESCE(v_h.opsi_gender -> 'UMUM', '[]'::jsonb)) WITH ORDINALITY c(value, ordinality)
        WHERE NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(COALESCE(v_h.opsi_gender -> upper(COALESCE(v_gender,'')), '[]'::jsonb)) g(value)
          WHERE lower(btrim(g.value->>'label')) = lower(btrim(c.value->>'label'))
        )
        UNION ALL
        SELECT g.value AS option_value, 2 AS source_order, g.ordinality AS option_order
        FROM jsonb_array_elements(COALESCE(v_h.opsi_gender -> upper(COALESCE(v_gender,'')), '[]'::jsonb)) WITH ORDINALITY g(value, ordinality)
      ) z
    );
    IF jsonb_typeof(v_options) IS DISTINCT FROM 'array' OR jsonb_array_length(v_options)=0 THEN
      v_options := (SELECT COALESCE(jsonb_agg(jsonb_build_object('label',p.value,'score',COALESCE(s.value::numeric,0)) ORDER BY p.ordinality),'[]'::jsonb) FROM jsonb_array_elements_text(v_h.pilihan_jawaban) WITH ORDINALITY p(value,ordinality) LEFT JOIN jsonb_array_elements_text(v_h.skor_jawaban) WITH ORDINALITY s(value,ordinality) ON s.ordinality=p.ordinality);
    END IF;

    SELECT COALESCE((x.value->>'score')::numeric, 0)
      INTO v_score
    FROM jsonb_array_elements(v_options) AS x(value)
    WHERE LOWER(BTRIM(x.value->>'label')) = LOWER(v_answer)
    LIMIT 1;

    INSERT INTO beesmart.habit_entries AS existing_entry
      (nisn, tanggal, habit_id, jawaban, skor, alasan, period_id, "timestamp")
    VALUES
      (v_nisn, p_tanggal, v_h.id, v_answer, COALESCE(v_score, 0),
       v_reason, v_period_id, now())
    ON CONFLICT (nisn, tanggal, habit_id, period_id)
    DO UPDATE SET
      jawaban = EXCLUDED.jawaban,
      skor = EXCLUDED.skor,
      alasan = EXCLUDED.alasan,
      "timestamp" = existing_entry."timestamp";
  END LOOP;

  -- Tanggungan dihitung ulang setelah rapel tersimpan.
  SELECT EXISTS (
    SELECT 1
    FROM generate_series(
      v_baseline::timestamp,
      v_yesterday::timestamp,
      interval '1 day'
    ) AS day_series(day_value)
    WHERE (
      SELECT COUNT(*)
      FROM beesmart.habit_entries he
      JOIN beesmart.habit_config hc
        ON hc.id = he.habit_id
       AND COALESCE(hc.is_active, TRUE)
      WHERE he.nisn = v_nisn
        AND he.period_id = v_period_id
        AND he.tanggal = day_series.day_value::date
        AND NULLIF(BTRIM(COALESCE(he.jawaban, '')), '') IS NOT NULL
    ) <> v_habit_count
  )
  INTO v_pending;

  -- Rapel dapat mengisi bagian akhir dari rangkaian hari kosong yang
  -- sebelumnya sudah dievaluasi. Penalti yang telah terjadi tetap,
  -- tetapi missed_run harus mencerminkan rangkaian kosong AKTUAL saat ini.
  v_missed_run := 0;
  IF v_baseline <= v_yesterday THEN
    FOR v_day IN
      SELECT gs::date
      FROM generate_series(
        v_yesterday::timestamp,
        v_baseline::timestamp,
        interval '-1 day'
      ) AS gs
    LOOP
      SELECT COUNT(*) = v_habit_count
        INTO v_day_complete
      FROM beesmart.habit_entries he
      JOIN beesmart.habit_config hc
        ON hc.id = he.habit_id
       AND COALESCE(hc.is_active, TRUE)
      WHERE he.nisn = v_nisn
        AND he.period_id = v_period_id
        AND he.tanggal = v_day
        AND NULLIF(BTRIM(COALESCE(he.jawaban, '')), '') IS NOT NULL;

      IF COALESCE(v_day_complete, FALSE) THEN
        EXIT;
      END IF;

      v_missed_run := v_missed_run + 1;
    END LOOP;
  END IF;

  -- Hari ini lengkap?
  SELECT COUNT(*) = v_habit_count
    INTO v_complete_today
  FROM beesmart.habit_entries he
  JOIN beesmart.habit_config hc
    ON hc.id = he.habit_id
   AND COALESCE(hc.is_active, TRUE)
  WHERE he.nisn = v_nisn
    AND he.period_id = v_period_id
    AND he.tanggal = v_today
    AND NULLIF(BTRIM(COALESCE(he.jawaban, '')), '') IS NOT NULL;

  -- Maksimal satu streak hari ini, setelah seluruh tanggungan selesai.
  IF COALESCE(v_complete_today, FALSE)
     AND NOT COALESCE(v_pending, FALSE)
     AND v_last_update IS DISTINCT FROM v_today THEN
    v_old_level := public.beesmart_streak_level(v_streak);
    v_streak := v_streak + 1;
    v_new_level := public.beesmart_streak_level(v_streak);

    IF v_new_level > v_old_level AND v_new_level > 0 THEN
      IF v_notif IS NULL OR LEFT(v_notif, 6) <> 'TURUN_' THEN
        v_notif := FORMAT(
          'NAIK_%s_%s',
          REPLACE(v_level_names[v_new_level + 1], ' ', '-'),
          v_streak
        );
      END IF;
    END IF;

    v_last_update := v_today;
  END IF;

  v_level := public.beesmart_streak_level(v_streak);

  UPDATE beesmart.streak_status ss
  SET streak_count = v_streak,
      level = v_level,
      missed_run = v_missed_run,
      last_update = v_last_update,
      last_evaluated_date = v_last_evaluated,
      penalty_applied = v_penalty,
      notif = COALESCE(v_notif, ss.notif)
  WHERE ss.period_id = v_period_id
    AND ss.nisn = v_nisn;

  UPDATE beesmart.profiles p
  SET tanggal_mulai_pantau = COALESCE(p.tanggal_mulai_pantau, v_global_start)
  WHERE p.nisn = v_nisn
    AND (p.tanggal_mulai_pantau IS NULL
         OR p.tanggal_mulai_pantau > v_global_start);

  RETURN jsonb_build_object(
    'status', 'success',
    'message', 'Tersimpan dengan baik. Capaian berhasil diperbarui!',
    'nisn', v_nisn,
    'tanggal', p_tanggal,
    'skor', v_scaled_score,
    'streak', v_streak,
    'level', v_level,
    'notifLevel', COALESCE(v_notif, ''),
    'isDimmed', (v_streak <= 0),
    'hasPendingDays', COALESCE(v_pending, FALSE),
    'pendingDays', (
      SELECT COUNT(*)::integer
      FROM generate_series(
        v_baseline::timestamp,
        v_yesterday::timestamp,
        interval '1 day'
      ) AS day_series(day_value)
      WHERE (
        SELECT COUNT(*)
        FROM beesmart.habit_entries he
        JOIN beesmart.habit_config hc
          ON hc.id = he.habit_id
         AND COALESCE(hc.is_active, TRUE)
        WHERE he.nisn = v_nisn
          AND he.period_id = v_period_id
          AND he.tanggal = day_series.day_value::date
          AND NULLIF(BTRIM(COALESCE(he.jawaban, '')), '') IS NOT NULL
      ) <> v_habit_count
    ),
    'period_id', v_period_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_tambah_siswa_v2(text,text,text,text,uuid,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_edit_siswa_v2(uuid,text,text,text,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_impor_siswa_massal_v2(jsonb) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.admin_update_habit_gender_options(p_habit_id text,p_options jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE v_key text; v_item jsonb;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Akses hanya untuk Admin'; END IF;
 IF p_options IS NULL OR jsonb_typeof(p_options)<>'object' THEN RAISE EXCEPTION 'Format opsi harus berupa objek JSON.'; END IF;
 FOR v_key IN SELECT jsonb_object_keys(p_options) LOOP
  IF upper(v_key) NOT IN ('UMUM','PUTRA','PUTRI') THEN RAISE EXCEPTION 'Kunci opsi tidak dikenal: %',v_key; END IF;
  IF jsonb_typeof(p_options->v_key)<>'array' THEN RAISE EXCEPTION 'Opsi % harus berupa array.',v_key; END IF;
  FOR v_item IN SELECT value FROM jsonb_array_elements(p_options->v_key) LOOP
   IF jsonb_typeof(v_item)<>'object' OR NULLIF(btrim(v_item->>'label'),'') IS NULL OR NOT (v_item ? 'score') OR (v_item->>'score') !~ '^-?[0-9]+([.][0-9]+)?$' THEN
    RAISE EXCEPTION 'Setiap opsi harus memiliki label dan score numerik.';
   END IF;
  END LOOP;
 END LOOP;
 UPDATE beesmart.habit_config SET opsi_gender=p_options WHERE id=p_habit_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Konfigurasi habit tidak ditemukan.'; END IF;
 RETURN TRUE;
END; $fn$;
REVOKE ALL ON FUNCTION public.admin_update_habit_gender_options(text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_habit_gender_options(text,jsonb) TO authenticated;

GRANT EXECUTE ON FUNCTION public.admin_tambah_siswa_v2(text,text,text,text,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_edit_siswa_v2(uuid,text,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_impor_siswa_massal_v2(jsonb) TO authenticated;
COMMIT;


-- BeeSmart TEST MODE: admin-only reset without mandatory export/backup.
-- The user explicitly requested full access for the current trial period.
-- "keep" closes the active period and keeps every activity row as history.
-- "delete" permanently clears activity/history rows and monitoring periods.
BEGIN;

CREATE OR REPLACE FUNCTION public.beesmart_reset_period_history_test(
  p_archive_choice text DEFAULT 'delete'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_choice text := lower(coalesce(p_archive_choice, 'delete'));
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
BEGIN
  IF v_uid IS NULL OR NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Akses hanya untuk Admin.' USING errcode = '42501';
  END IF;

  IF v_choice NOT IN ('keep', 'delete') THEN
    RAISE EXCEPTION 'Pilihan reset harus keep atau delete.' USING errcode = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('beesmart_period_history_reset'));

  IF v_choice = 'keep' THEN
    UPDATE beesmart.monitoring_periods
       SET status = 'SELESAI',
           tanggal_selesai = coalesce(tanggal_selesai, v_today)
     WHERE lower(coalesce(status, '')) = 'aktif';

    RETURN jsonb_build_object(
      'status', 'success',
      'mode', 'keep',
      'message', 'Mode uji coba: periode aktif telah diakhiri. Seluruh data aktivitas dan arsip lama tetap tersimpan. Anda dapat membuat periode baru.'
    );
  END IF;

  -- Child/activity rows first. Master profiles, auth accounts, classes,
  -- profile_classes, teacher assignments, habit_config and app_settings remain.
  DELETE FROM beesmart.habit_entries;
  DELETE FROM beesmart.presensi_logs;
  DELETE FROM beesmart.puasa_logs;
  DELETE FROM beesmart.sedekah_logs;
  DELETE FROM beesmart.parent_validations;
  DELETE FROM beesmart.journals;
  DELETE FROM beesmart.teacher_notes;
  DELETE FROM beesmart.streak_badges;
  DELETE FROM beesmart.streak_status;
  DELETE FROM beesmart.streak_archive;
  DELETE FROM beesmart.monitoring_periods;

  RETURN jsonb_build_object(
    'status', 'success',
    'mode', 'delete',
    'message', 'Mode uji coba: seluruh data aktivitas, streak, badge periode, arsip, dan periode pemantauan telah dihapus. Data siswa, akun, kelas, penugasan, konfigurasi habit, dan pengaturan aplikasi tetap dipertahankan.'
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.beesmart_reset_period_history_test(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.beesmart_reset_period_history_test(text) TO authenticated;

COMMIT;


-- Admin habit management: create, rename, activate/deactivate.
-- Physical deletion is intentionally not exposed because historical habit_entries
-- reference habit_config.id; deactivation preserves old reports.
BEGIN;

CREATE OR REPLACE FUNCTION public.admin_create_habit_config(
  p_habit_id text,
  p_label text,
  p_options jsonb
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_labels jsonb;
  v_scores jsonb;
  v_all jsonb;
  v_item jsonb;
BEGIN
  IF NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Akses hanya untuk Admin.' USING errcode='42501';
  END IF;
  IF nullif(btrim(p_habit_id),'') IS NULL OR nullif(btrim(p_label),'') IS NULL THEN
    RAISE EXCEPTION 'ID dan nama habit wajib diisi.' USING errcode='22023';
  END IF;
  IF p_options IS NULL OR jsonb_typeof(p_options) <> 'object' THEN
    RAISE EXCEPTION 'Opsi harus berupa objek JSON.' USING errcode='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM beesmart.habit_config WHERE id=btrim(p_habit_id)) THEN
    RAISE EXCEPTION 'ID habit sudah digunakan.' USING errcode='23505';
  END IF;
  IF NOT (p_options ? 'UMUM') OR NOT (p_options ? 'PUTRA') OR NOT (p_options ? 'PUTRI') THEN
    RAISE EXCEPTION 'Sertakan ketiga kelompok opsi: UMUM, PUTRA, PUTRI.' USING errcode='22023';
  END IF;
  FOR v_item IN
    SELECT value FROM jsonb_each(p_options) e(key,value), LATERAL jsonb_array_elements(e.value)
  LOOP
    IF jsonb_typeof(v_item) <> 'object'
       OR nullif(btrim(v_item->>'label'),'') IS NULL
       OR coalesce(v_item->>'score','') !~ '^-?[0-9]+([.][0-9]+)?$' THEN
      RAISE EXCEPTION 'Setiap opsi harus memiliki label dan skor numerik.' USING errcode='22023';
    END IF;
  END LOOP;
  SELECT coalesce(jsonb_agg(item->'label'),'[]'::jsonb),
         coalesce(jsonb_agg(item->'score'),'[]'::jsonb)
    INTO v_labels,v_scores
  FROM (
    SELECT value AS item
    FROM jsonb_each(p_options) e(key,value), LATERAL jsonb_array_elements(e.value)
  ) q;

  INSERT INTO beesmart.habit_config(id,label,pilihan_jawaban,skor_jawaban,has_reason,trigger_condition,is_active,opsi_gender)
  VALUES (btrim(p_habit_id),btrim(p_label),v_labels,v_scores,'false',NULL,true,p_options);
  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_update_habit_label(p_habit_id text,p_label text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT coalesce(public.is_admin(),false) THEN
    RAISE EXCEPTION 'Akses hanya untuk Admin.' USING errcode='42501';
  END IF;
  IF nullif(btrim(p_label),'') IS NULL THEN
    RAISE EXCEPTION 'Nama habit wajib diisi.' USING errcode='22023';
  END IF;
  UPDATE beesmart.habit_config SET label=btrim(p_label) WHERE id=p_habit_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Habit tidak ditemukan.'; END IF;
  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_set_habit_active(p_habit_id text,p_is_active boolean)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF NOT coalesce(public.is_admin(),false) THEN
    RAISE EXCEPTION 'Akses hanya untuk Admin.' USING errcode='42501';
  END IF;
  IF p_is_active IS NULL THEN RAISE EXCEPTION 'Status aktif wajib dipilih.'; END IF;
  UPDATE beesmart.habit_config SET is_active=p_is_active WHERE id=p_habit_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Habit tidak ditemukan.'; END IF;
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_create_habit_config(text,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_update_habit_label(text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.admin_set_habit_active(text,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_create_habit_config(text,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_habit_label(text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_habit_active(text,boolean) TO authenticated;

COMMIT;
