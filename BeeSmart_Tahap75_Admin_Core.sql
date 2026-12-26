-- BeeSmart Tahap 74: RPC konfigurasi habit + uraian bersyarat.
-- Aman: membuat endpoint RPC baru; tidak menghapus data dan tidak mengganti fungsi lama.
BEGIN;

-- Self-contained Admin authorization helper (same rule as Tahap 45).
CREATE OR REPLACE FUNCTION public.is_beesmart_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $admin$
  SELECT EXISTS (
    SELECT 1
    FROM beesmart.profiles p
    WHERE p.auth_user_id = auth.uid()
      AND lower(regexp_replace(coalesce(p.role,''),'[[:space:]_-]+','','g')) LIKE '%admin%'
  );
$admin$;
REVOKE ALL ON FUNCTION public.is_beesmart_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_beesmart_admin() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_create_habit_config_v2(
  p_habit_id text, p_label text, p_options jsonb, p_has_reason text, p_trigger_condition text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE v_labels jsonb; v_scores jsonb; v_item jsonb; v_reason text:=lower(coalesce(p_has_reason,'false')); v_trigger text:=nullif(btrim(coalesce(p_trigger_condition,'')),'');
BEGIN
  IF NOT coalesce(public.is_beesmart_admin(),false) THEN RAISE EXCEPTION 'Akses hanya untuk Admin.' USING errcode='42501'; END IF;
  IF nullif(btrim(p_habit_id),'') IS NULL OR nullif(btrim(p_label),'') IS NULL THEN RAISE EXCEPTION 'ID dan nama habit wajib diisi.' USING errcode='22023'; END IF;
  IF v_reason NOT IN ('false','true','1','ya','optional','required') THEN RAISE EXCEPTION 'Mode uraian tidak valid.' USING errcode='22023'; END IF;
  IF v_reason<>'false' AND v_trigger IS NULL THEN RAISE EXCEPTION 'Pilih jawaban pemicu uraian.' USING errcode='22023'; END IF;
  IF p_options IS NULL OR jsonb_typeof(p_options)<>'object' OR NOT(p_options?'UMUM') OR NOT(p_options?'PUTRA') OR NOT(p_options?'PUTRI') THEN RAISE EXCEPTION 'Opsi harus memuat UMUM, PUTRA, dan PUTRI.' USING errcode='22023'; END IF;
  IF jsonb_typeof(p_options->'UMUM')<>'array' OR jsonb_typeof(p_options->'PUTRA')<>'array' OR jsonb_typeof(p_options->'PUTRI')<>'array' THEN RAISE EXCEPTION 'Setiap kelompok opsi harus berupa array.' USING errcode='22023'; END IF;
  IF jsonb_array_length(p_options->'UMUM')+jsonb_array_length(p_options->'PUTRA')=0 OR jsonb_array_length(p_options->'UMUM')+jsonb_array_length(p_options->'PUTRI')=0 THEN RAISE EXCEPTION 'Putra dan Putri masing-masing harus memiliki opsi.' USING errcode='22023'; END IF;
  FOR v_item IN SELECT value FROM jsonb_each(p_options) e(key,value),LATERAL jsonb_array_elements(e.value) LOOP
    IF jsonb_typeof(v_item)<>'object' OR nullif(btrim(v_item->>'label'),'') IS NULL OR coalesce(v_item->>'score','') !~ '^-?[0-9]+([.][0-9]+)?$' THEN RAISE EXCEPTION 'Setiap opsi harus memiliki label dan skor numerik.' USING errcode='22023'; END IF;
  END LOOP;
  IF v_trigger IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_each(p_options) e(key,value),LATERAL jsonb_array_elements(e.value) o WHERE lower(o->>'label')=lower(v_trigger)) THEN RAISE EXCEPTION 'Jawaban pemicu tidak ditemukan dalam opsi habit.' USING errcode='22023'; END IF;
  SELECT coalesce(jsonb_agg(item->'label'),'[]'::jsonb),coalesce(jsonb_agg(item->'score'),'[]'::jsonb) INTO v_labels,v_scores FROM (SELECT value item FROM jsonb_each(p_options) e(key,value),LATERAL jsonb_array_elements(e.value)) q;
  INSERT INTO beesmart.habit_config(id,label,pilihan_jawaban,skor_jawaban,has_reason,trigger_condition,is_active,opsi_gender)
  VALUES(btrim(p_habit_id),btrim(p_label),v_labels,v_scores,CASE WHEN v_reason IN ('optional','required') THEN v_reason ELSE CASE WHEN v_reason IN ('true','1','ya') THEN 'true' ELSE 'false' END END,CASE WHEN v_reason='false' THEN NULL ELSE v_trigger END,true,p_options);
  RETURN true;
END; $function$;

CREATE OR REPLACE FUNCTION public.admin_update_habit_config_v2(
  p_habit_id text, p_label text, p_options jsonb, p_has_reason text, p_trigger_condition text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE v_labels jsonb; v_scores jsonb; v_item jsonb; v_reason text:=lower(coalesce(p_has_reason,'false')); v_trigger text:=nullif(btrim(coalesce(p_trigger_condition,'')),'');
BEGIN
  IF NOT coalesce(public.is_beesmart_admin(),false) THEN RAISE EXCEPTION 'Akses hanya untuk Admin.' USING errcode='42501'; END IF;
  IF nullif(btrim(p_habit_id),'') IS NULL OR nullif(btrim(p_label),'') IS NULL THEN RAISE EXCEPTION 'ID dan nama habit wajib diisi.' USING errcode='22023'; END IF;
  IF v_reason NOT IN ('false','true','1','ya','optional','required') THEN RAISE EXCEPTION 'Mode uraian tidak valid.' USING errcode='22023'; END IF;
  IF v_reason<>'false' AND v_trigger IS NULL THEN RAISE EXCEPTION 'Pilih jawaban pemicu uraian.' USING errcode='22023'; END IF;
  IF p_options IS NULL OR jsonb_typeof(p_options)<>'object' OR NOT(p_options?'UMUM') OR NOT(p_options?'PUTRA') OR NOT(p_options?'PUTRI') THEN RAISE EXCEPTION 'Opsi harus memuat UMUM, PUTRA, dan PUTRI.' USING errcode='22023'; END IF;
  IF jsonb_typeof(p_options->'UMUM')<>'array' OR jsonb_typeof(p_options->'PUTRA')<>'array' OR jsonb_typeof(p_options->'PUTRI')<>'array' THEN RAISE EXCEPTION 'Setiap kelompok opsi harus berupa array.' USING errcode='22023'; END IF;
  IF jsonb_array_length(p_options->'UMUM')+jsonb_array_length(p_options->'PUTRA')=0 OR jsonb_array_length(p_options->'UMUM')+jsonb_array_length(p_options->'PUTRI')=0 THEN RAISE EXCEPTION 'Putra dan Putri masing-masing harus memiliki opsi.' USING errcode='22023'; END IF;
  FOR v_item IN SELECT value FROM jsonb_each(p_options) e(key,value),LATERAL jsonb_array_elements(e.value) LOOP
    IF jsonb_typeof(v_item)<>'object' OR nullif(btrim(v_item->>'label'),'') IS NULL OR coalesce(v_item->>'score','') !~ '^-?[0-9]+([.][0-9]+)?$' THEN RAISE EXCEPTION 'Setiap opsi harus memiliki label dan skor numerik.' USING errcode='22023'; END IF;
  END LOOP;
  IF v_trigger IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_each(p_options) e(key,value),LATERAL jsonb_array_elements(e.value) o WHERE lower(o->>'label')=lower(v_trigger)) THEN RAISE EXCEPTION 'Jawaban pemicu tidak ditemukan dalam opsi habit.' USING errcode='22023'; END IF;
  SELECT coalesce(jsonb_agg(item->'label'),'[]'::jsonb),coalesce(jsonb_agg(item->'score'),'[]'::jsonb) INTO v_labels,v_scores FROM (SELECT value item FROM jsonb_each(p_options) e(key,value),LATERAL jsonb_array_elements(e.value)) q;
  UPDATE beesmart.habit_config SET label=btrim(p_label),opsi_gender=p_options,pilihan_jawaban=v_labels,skor_jawaban=v_scores,
    has_reason=CASE WHEN v_reason IN ('optional','required') THEN v_reason ELSE CASE WHEN v_reason IN ('true','1','ya') THEN 'true' ELSE 'false' END END,
    trigger_condition=CASE WHEN v_reason='false' THEN NULL ELSE v_trigger END
  WHERE id=btrim(p_habit_id);
  IF NOT FOUND THEN RAISE EXCEPTION 'Konfigurasi habit tidak ditemukan.' USING errcode='P0002'; END IF;
  RETURN true;
END; $function$;

REVOKE ALL ON FUNCTION public.admin_create_habit_config_v2(text,text,jsonb,text,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_update_habit_config_v2(text,text,jsonb,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_create_habit_config_v2(text,text,jsonb,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_habit_config_v2(text,text,jsonb,text,text) TO authenticated;
NOTIFY pgrst, 'reload schema';


-- Preserve the existing save_daily_habits implementation and all SMART-7 logic.
-- Only extend its reason-required condition to recognize the new 'required' mode.
DO $patch$
DECLARE
  v_oid regprocedure := to_regprocedure('public.save_daily_habits(date,jsonb,jsonb)');
  v_definition text;
  v_patched text;
BEGIN
  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'public.save_daily_habits(date,jsonb,jsonb) tidak ditemukan; migrasi dibatalkan.';
  END IF;
  SELECT pg_get_functiondef(v_oid) INTO v_definition;
  v_patched := replace(v_definition, 'IN (''ya'',''true'',''1'')', 'IN (''ya'',''true'',''1'',''required'')');
  IF v_patched = v_definition THEN
    IF position('IN (''ya'',''true'',''1'',''required'')' in v_definition) = 0 THEN
      RAISE EXCEPTION 'Pola validasi alasan tidak dikenali; tidak ada perubahan yang diterapkan.';
    END IF;
  ELSE
    EXECUTE v_patched;
  END IF;
END;
$patch$;

NOTIFY pgrst, 'reload schema';

COMMIT;
