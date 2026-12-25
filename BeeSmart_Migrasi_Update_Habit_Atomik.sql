-- BeeSmart: atomic habit configuration update (label + gender options).
BEGIN;
CREATE OR REPLACE FUNCTION public.admin_update_habit_config(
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
  v_item jsonb;
  v_labels jsonb;
  v_scores jsonb;
BEGIN
  IF NOT coalesce(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Akses hanya untuk Admin.' USING errcode='42501';
  END IF;
  IF nullif(btrim(p_habit_id), '') IS NULL OR nullif(btrim(p_label), '') IS NULL THEN
    RAISE EXCEPTION 'ID dan nama habit wajib diisi.' USING errcode='22023';
  END IF;
  IF p_options IS NULL OR jsonb_typeof(p_options) <> 'object'
     OR NOT (p_options ? 'UMUM') OR NOT (p_options ? 'PUTRA') OR NOT (p_options ? 'PUTRI') THEN
    RAISE EXCEPTION 'Opsi harus memuat kelompok UMUM, PUTRA, dan PUTRI.' USING errcode='22023';
  END IF;
  IF jsonb_typeof(p_options->'UMUM') <> 'array'
     OR jsonb_typeof(p_options->'PUTRA') <> 'array'
     OR jsonb_typeof(p_options->'PUTRI') <> 'array' THEN
    RAISE EXCEPTION 'Setiap kelompok opsi harus berupa array.' USING errcode='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_object_keys(p_options) AS k WHERE k NOT IN ('UMUM','PUTRA','PUTRI')) THEN
    RAISE EXCEPTION 'Kelompok opsi hanya boleh UMUM, PUTRA, dan PUTRI.' USING errcode='22023';
  END IF;
  IF jsonb_array_length(p_options->'UMUM') + jsonb_array_length(p_options->'PUTRA') = 0
     OR jsonb_array_length(p_options->'UMUM') + jsonb_array_length(p_options->'PUTRI') = 0 THEN
    RAISE EXCEPTION 'Putra dan Putri masing-masing harus memiliki opsi melalui UMUM atau opsi khusus.' USING errcode='22023';
  END IF;
  FOR v_item IN
    SELECT value FROM jsonb_each(p_options) e(key,value), LATERAL jsonb_array_elements(e.value)
  LOOP
    IF jsonb_typeof(v_item) <> 'object'
       OR nullif(btrim(v_item->>'label'), '') IS NULL
       OR coalesce(v_item->>'score', '') !~ '^-?[0-9]+([.][0-9]+)?$' THEN
      RAISE EXCEPTION 'Setiap opsi harus memiliki label dan skor numerik.' USING errcode='22023';
    END IF;
  END LOOP;
  SELECT coalesce(jsonb_agg(item->'label'), '[]'::jsonb),
         coalesce(jsonb_agg(item->'score'), '[]'::jsonb)
    INTO v_labels, v_scores
  FROM (
    SELECT value AS item
    FROM jsonb_each(p_options) e(key,value), LATERAL jsonb_array_elements(e.value)
  ) q;
  UPDATE beesmart.habit_config
     SET label=btrim(p_label),
         opsi_gender=p_options,
         pilihan_jawaban=v_labels,
         skor_jawaban=v_scores
   WHERE id=btrim(p_habit_id);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Konfigurasi habit tidak ditemukan.' USING errcode='P0002';
  END IF;
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_update_habit_config(text,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_habit_config(text,text,jsonb) TO authenticated;
COMMIT;
