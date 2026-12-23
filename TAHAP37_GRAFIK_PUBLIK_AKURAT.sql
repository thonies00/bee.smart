-- TAHAP 37: RPC GRAFIK PUBLIK AKURAT (READ ONLY, AGREGAT TANPA DATA PRIBADI)
-- Sumber: beesmart.profiles, habit_config, habit_entries.
-- Denominator grafik kelas mencakup seluruh siswa aktif ber-NISN; tanggal kosong = skor 0.

create or replace function public.beesmart_public_dashboard_charts()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_period_id text;
  v_start date;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_habits integer := 0;
  v_max numeric := 0;
  v_students integer := 0;
  v_daily jsonb := '[]'::jsonb;
  v_weekly jsonb := '[]'::jsonb;
  v_monthly jsonb := '[]'::jsonb;
  v_habit jsonb := '[]'::jsonb;
begin
  select mp.period_id, mp.tanggal_mulai into v_period_id, v_start
  from beesmart.monitoring_periods mp
  where upper(coalesce(mp.status,''))='AKTIF'
  order by mp.tanggal_mulai desc limit 1;

  if v_period_id is null or v_start is null then
    return jsonb_build_object('status','success','classAverages',jsonb_build_object('harian','[]'::jsonb,'mingguan','[]'::jsonb,'bulanan','[]'::jsonb),'habitAverages','[]'::jsonb,'partial',false);
  end if;

  select count(*), coalesce(sum(mx),0) into v_habits,v_max
  from (
    select h.id, coalesce((select max(z.value::numeric) from jsonb_array_elements_text(coalesce(h.skor_jawaban,'[]'::jsonb)) z(value)),0) as mx
    from beesmart.habit_config h where coalesce(h.is_active,true)
  ) q;

  select count(*) into v_students
  from beesmart.profiles p
  where lower(replace(btrim(coalesce(p.role,'')),' ','')) like '%siswa%'
    and lower(replace(btrim(coalesce(p.status_siswa,'aktif')),' ','')) in ('aktif','active','1','true')
    and nullif(btrim(coalesce(p.nisn,'')),'') is not null;

  if v_habits=0 or v_students=0 or v_max<=0 then
    return jsonb_build_object('status','success','classAverages',jsonb_build_object('harian','[]'::jsonb,'mingguan','[]'::jsonb,'bulanan','[]'::jsonb),'habitAverages','[]'::jsonb,'partial',false,'studentCount',v_students);
  end if;

  with students as (
    select distinct btrim(p.nisn) nisn from beesmart.profiles p
    where lower(replace(btrim(coalesce(p.role,'')),' ','')) like '%siswa%'
      and lower(replace(btrim(coalesce(p.status_siswa,'aktif')),' ','')) in ('aktif','active','1','true')
      and nullif(btrim(coalesce(p.nisn,'')),'') is not null
  ), habits as (
    select h.id,h.pilihan_jawaban,h.skor_jawaban,
      coalesce((select max(z.value::numeric) from jsonb_array_elements_text(coalesce(h.skor_jawaban,'[]'::jsonb)) z(value)),0) max_score
    from beesmart.habit_config h where coalesce(h.is_active,true)
  ), scored_entries as (
    select e.nisn,e.tanggal,e.habit_id,
      case when nullif(btrim(coalesce(e.jawaban,'')),'') is null then 0 else 1 end answered,
      coalesce((select (h.skor_jawaban ->> (o.ordinality-1))::numeric
        from jsonb_array_elements_text(coalesce(h.pilihan_jawaban,'[]'::jsonb)) with ordinality o(label,ordinality)
        where lower(btrim(o.label))=lower(btrim(e.jawaban)) limit 1),0) score
    from beesmart.habit_entries e join habits h on h.id=e.habit_id
    where e.period_id=v_period_id and e.tanggal between greatest(v_start,v_today-179) and v_today
  ), day_rollup as (
    select s.nisn,d.day::date as day,
      count(distinct se.habit_id) filter(where se.answered=1) as answered,
      coalesce(sum(se.score),0) as raw_score
    from students s cross join generate_series(greatest(v_start,v_today-179)::timestamp,v_today::timestamp,interval '1 day') d(day)
    left join scored_entries se on se.nisn=s.nisn and se.tanggal=d.day::date
    group by s.nisn,d.day
  ), daily_scores as (
    select day, case when answered=v_habits then round(raw_score/v_max*100)::numeric else 0 end score
    from day_rollup
  ), d as (
    select day,round(avg(score),2) rata,count(*)::integer participants
    from daily_scores where day>=greatest(v_start,v_today-29) group by day order by day
  )
  select coalesce(jsonb_agg(jsonb_build_object('label',to_char(day,'DD Mon'),'jumlahSiswa',participants,'rataSkor',rata) order by day),'[]'::jsonb)
  into v_daily from d;

  with students as (
    select distinct btrim(p.nisn) nisn from beesmart.profiles p
    where lower(replace(btrim(coalesce(p.role,'')),' ','')) like '%siswa%'
      and lower(replace(btrim(coalesce(p.status_siswa,'aktif')),' ','')) in ('aktif','active','1','true')
      and nullif(btrim(coalesce(p.nisn,'')),'') is not null
  ), habits as (
    select h.id,h.pilihan_jawaban,h.skor_jawaban,coalesce((select max(z.value::numeric) from jsonb_array_elements_text(coalesce(h.skor_jawaban,'[]'::jsonb)) z(value)),0) max_score
    from beesmart.habit_config h where coalesce(h.is_active,true)
  ), se as (
    select e.nisn,e.tanggal,e.habit_id,
      case when nullif(btrim(coalesce(e.jawaban,'')),'') is null then 0 else 1 end answered,
      coalesce((select (h.skor_jawaban ->> (o.ordinality-1))::numeric from jsonb_array_elements_text(coalesce(h.pilihan_jawaban,'[]'::jsonb)) with ordinality o(label,ordinality) where lower(btrim(o.label))=lower(btrim(e.jawaban)) limit 1),0) score
    from beesmart.habit_entries e join habits h on h.id=e.habit_id where e.period_id=v_period_id and e.tanggal between greatest(v_start,v_today-179) and v_today
  ), dr as (
    select s.nisn,d.day::date day,count(distinct se.habit_id) filter(where se.answered=1) answered,coalesce(sum(se.score),0) raw_score
    from students s cross join generate_series(greatest(v_start,v_today-179)::timestamp,v_today::timestamp,interval '1 day') d(day)
    left join se on se.nisn=s.nisn and se.tanggal=d.day::date group by s.nisn,d.day
  ), ds as (
    select day,case when answered=v_habits then round(raw_score/v_max*100)::numeric else 0 end score from dr
  ), wk as (
    select date_trunc('week',day)::date week_start,round(avg(score),2) rata,count(*)::integer participants from ds
    where day>=greatest(v_start,v_today-83) group by 1 order by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object('label',to_char(week_start,'DD Mon'),'jumlahSiswa',participants,'rataSkor',rata) order by week_start),'[]'::jsonb) into v_weekly from wk;

  with students as (
    select distinct btrim(p.nisn) nisn from beesmart.profiles p
    where lower(replace(btrim(coalesce(p.role,'')),' ','')) like '%siswa%'
      and lower(replace(btrim(coalesce(p.status_siswa,'aktif')),' ','')) in ('aktif','active','1','true')
      and nullif(btrim(coalesce(p.nisn,'')),'') is not null
  ), habits as (
    select h.id,h.pilihan_jawaban,h.skor_jawaban,coalesce((select max(z.value::numeric) from jsonb_array_elements_text(coalesce(h.skor_jawaban,'[]'::jsonb)) z(value)),0) max_score
    from beesmart.habit_config h where coalesce(h.is_active,true)
  ), se as (
    select e.nisn,e.tanggal,e.habit_id,case when nullif(btrim(coalesce(e.jawaban,'')),'') is null then 0 else 1 end answered,
      coalesce((select (h.skor_jawaban ->> (o.ordinality-1))::numeric from jsonb_array_elements_text(coalesce(h.pilihan_jawaban,'[]'::jsonb)) with ordinality o(label,ordinality) where lower(btrim(o.label))=lower(btrim(e.jawaban)) limit 1),0) score
    from beesmart.habit_entries e join habits h on h.id=e.habit_id where e.period_id=v_period_id and e.tanggal between greatest(v_start,v_today-179) and v_today
  ), dr as (
    select s.nisn,d.day::date day,count(distinct se.habit_id) filter(where se.answered=1) answered,coalesce(sum(se.score),0) raw_score
    from students s cross join generate_series(greatest(v_start,v_today-179)::timestamp,v_today::timestamp,interval '1 day') d(day)
    left join se on se.nisn=s.nisn and se.tanggal=d.day::date group by s.nisn,d.day
  ), ds as (
    select day,case when answered=v_habits then round(raw_score/v_max*100)::numeric else 0 end score from dr
  ), mo as (
    select date_trunc('month',day)::date month_start,round(avg(score),2) rata,count(*)::integer participants from ds group by 1 order by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object('label',to_char(month_start,'Mon YYYY'),'jumlahSiswa',participants,'rataSkor',rata) order by month_start),'[]'::jsonb) into v_monthly from mo;

  with active_habits as (
    select h.id,h.label,h.pilihan_jawaban from beesmart.habit_config h where coalesce(h.is_active,true)
  ), response_counts as (
    select e.habit_id,btrim(e.jawaban) answer,count(*)::integer n
    from beesmart.habit_entries e join active_habits h on h.id=e.habit_id
    where e.period_id=v_period_id and e.tanggal between v_start and v_today and nullif(btrim(coalesce(e.jawaban,'')),'') is not null
    group by e.habit_id,btrim(e.jawaban)
  ), totals as (
    select habit_id,sum(n)::numeric total from response_counts group by habit_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',h.id,'label',h.label,
    'breakdown',coalesce((select jsonb_agg(jsonb_build_object('name',rc.answer,'count',rc.n,'pct',case when t.total>0 then round(rc.n/t.total*100,1) else 0 end) order by rc.answer) from response_counts rc join totals t on t.habit_id=rc.habit_id where rc.habit_id=h.id),'[]'::jsonb)
  ) order by h.label),'[]'::jsonb) into v_habit from active_habits h;

  return jsonb_build_object('status','success','classAverages',jsonb_build_object('harian',v_daily,'mingguan',v_weekly,'bulanan',v_monthly),'habitAverages',v_habit,'partial',false,'studentCount',v_students,'periodId',v_period_id);
end;
$function$;

revoke all on function public.beesmart_public_dashboard_charts() from public;
grant execute on function public.beesmart_public_dashboard_charts() to anon, authenticated;
