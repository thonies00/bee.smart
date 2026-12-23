-- BeeSmart Tahap 29: registrasi ekspor dan reset riwayat periode yang terotorisasi.
-- Jalankan sekali di Supabase SQL Editor. Tidak menyentuh profiles, habit_config, app_settings.

create table if not exists beesmart.period_report_exports (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null,
  report_key text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  used_at timestamptz,
  unique (auth_user_id, report_key)
);

revoke all on beesmart.period_report_exports from anon, authenticated;
alter table beesmart.period_report_exports enable row level security;

create or replace function public.beesmart_register_period_report_export(p_report_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not coalesce(public.is_wali_kelas(), false) then
    raise exception 'Akses hanya untuk wali kelas.' using errcode = '42501';
  end if;
  if p_report_key is null or p_report_key !~ '^PR-[A-Za-z0-9-]{8,100}$' then
    raise exception 'Penanda ekspor tidak valid.' using errcode = '22023';
  end if;
  insert into beesmart.period_report_exports(auth_user_id, report_key, created_at, expires_at, used_at)
  values (v_uid, p_report_key, now(), now() + interval '30 minutes', null)
  on conflict (auth_user_id, report_key) do update
    set created_at = excluded.created_at, expires_at = excluded.expires_at, used_at = null;
  return jsonb_build_object('status','success','message','Hasil ekspor terdaftar. Pastikan file Excel telah tersimpan sebelum reset.');
end;
$$;

create or replace function public.beesmart_reset_period_history(p_report_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_export_id uuid;
begin
  if v_uid is null or not coalesce(public.is_wali_kelas(), false) then
    raise exception 'Akses hanya untuk wali kelas.' using errcode = '42501';
  end if;
  if p_report_key is null or p_report_key !~ '^PR-[A-Za-z0-9-]{8,100}$' then
    raise exception 'Penanda ekspor tidak valid.' using errcode = '22023';
  end if;

  -- Serialisasi reset agar dua permintaan bersamaan tidak menghapus data dua kali.
  perform pg_advisory_xact_lock(hashtext('beesmart_period_history_reset'));

  select id into v_export_id
  from beesmart.period_report_exports
  where auth_user_id = v_uid
    and report_key = p_report_key
    and used_at is null
    and expires_at > now()
  for update;
  if v_export_id is null then
    return jsonb_build_object('status','error','message','Reset dibatalkan. Ekspor laporan seluruh periode harus dibuat ulang sebelum reset.');
  end if;

  if exists (
    select 1 from beesmart.monitoring_periods
    where lower(coalesce(status,'')) = 'aktif'
  ) then
    return jsonb_build_object('status','error','message','Akhiri periode aktif terlebih dahulu sebelum mereset riwayat.');
  end if;

  -- Hapus seluruh riwayat aktivitas lintas periode. Data master dan konfigurasi tetap.
  delete from beesmart.habit_entries;
  delete from beesmart.presensi_logs;
  delete from beesmart.puasa_logs;
  delete from beesmart.sedekah_logs;
  delete from beesmart.parent_validations;
  delete from beesmart.journals;
  delete from beesmart.teacher_notes;
  delete from beesmart.streak_status;
  delete from beesmart.streak_archive;
  delete from beesmart.monitoring_periods;

  update beesmart.period_report_exports set used_at = now() where id = v_export_id;
  return jsonb_build_object(
    'status','success',
    'message','Reset riwayat periode berhasil. Data aktivitas, status streak, arsip streak, dan daftar periode telah dibersihkan. Data siswa, akun, konfigurasi habit, dan pengaturan aplikasi tetap dipertahankan.'
  );
end;
$$;

revoke all on function public.beesmart_register_period_report_export(text) from public, anon;
revoke all on function public.beesmart_reset_period_history(text) from public, anon;
grant execute on function public.beesmart_register_period_report_export(text) to authenticated;
grant execute on function public.beesmart_reset_period_history(text) to authenticated;

-- Manajemen periode: satu periode aktif, pengarsipan streak saat diakhiri,
-- dan pembuatan baseline streak untuk periode berikutnya.
create or replace function public.beesmart_end_monitoring_period(p_end_date date default (now() at time zone 'Asia/Jakarta')::date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_period beesmart.monitoring_periods%rowtype;
begin
  if auth.uid() is null or not coalesce(public.is_wali_kelas(), false) then
    raise exception 'Akses hanya untuk wali kelas.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('beesmart_monitoring_period_change'));
  select * into v_period from beesmart.monitoring_periods
  where lower(coalesce(status,''))='aktif'
  order by tanggal_mulai desc limit 1 for update;
  if not found then return jsonb_build_object('status','error','message','Tidak ada periode aktif.'); end if;
  if p_end_date < v_period.tanggal_mulai or p_end_date > (now() at time zone 'Asia/Jakarta')::date then
    return jsonb_build_object('status','error','message','Tanggal akhir harus berada di antara tanggal mulai periode dan hari ini.');
  end if;

  insert into beesmart.streak_archive(period_id,nama_periode,data_diarsipkan,nisn,nama,streak_count,sisa_pulih,last_update,notif)
  select s.period_id,v_period.nama_periode,now(),s.nisn,p.nama,s.streak_count,s.sisa_pulih,s.last_update,to_jsonb(s.notif)
  from beesmart.streak_status s
  left join beesmart.profiles p on p.nisn=s.nisn
  where s.period_id=v_period.period_id;

  update beesmart.monitoring_periods
  set tanggal_selesai=p_end_date,status='SELESAI'
  where period_id=v_period.period_id;
  return jsonb_build_object('status','success','message','Periode berhasil diakhiri. Data aktivitas dan streak tetap tersimpan sebagai arsip. Buat periode baru untuk melanjutkan pemantauan.');
end;
$$;

create or replace function public.beesmart_create_monitoring_period(p_name text,p_start_date date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_period_id text;
begin
  if auth.uid() is null or not coalesce(public.is_wali_kelas(), false) then
    raise exception 'Akses hanya untuk wali kelas.' using errcode = '42501';
  end if;
  if nullif(btrim(p_name),'') is null or p_start_date is null then
    return jsonb_build_object('status','error','message','Nama periode dan tanggal mulai wajib diisi.');
  end if;
  perform pg_advisory_xact_lock(hashtext('beesmart_monitoring_period_change'));
  if exists(select 1 from beesmart.monitoring_periods where lower(coalesce(status,''))='aktif') then
    return jsonb_build_object('status','error','message','Akhiri periode aktif terlebih dahulu sebelum membuat periode baru.');
  end if;
  v_period_id := 'PERIODE-' || to_char((now() at time zone 'Asia/Jakarta'),'YYYYMMDD-HH24MISS') || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,8);
  insert into beesmart.monitoring_periods(period_id,nama_periode,tanggal_mulai,tanggal_selesai,status,dibuat_pada)
  values(v_period_id,btrim(p_name),p_start_date,null,'AKTIF',now());

  -- Status periode sebelumnya telah diarsipkan saat end. Buat baseline baru.
  delete from beesmart.streak_status;
  insert into beesmart.streak_status(
    nisn,period_id,streak_count,sisa_pulih,multiplier,level,missed_run,
    last_update,last_evaluated_date,level_anchor_streak,penalty_applied,notif
  )
  select p.nisn,v_period_id,0,3,1,0,0,null,p_start_date-1,0,0,''
  from beesmart.profiles p
  where lower(coalesce(p.role,'')) like '%siswa%'
    and lower(coalesce(p.status_siswa,'aktif')) in ('aktif','active')
    and nullif(btrim(p.nisn),'') is not null;

  return jsonb_build_object('status','success','message','Periode baru berhasil dibuat. Streak, level, statistik, grafik, dan progres dimulai dari awal. Data periode sebelumnya tetap tersimpan.',
    'period',jsonb_build_object('id',v_period_id,'name',btrim(p_name),'start',p_start_date));
end;
$$;

revoke all on function public.beesmart_end_monitoring_period(date) from public, anon;
revoke all on function public.beesmart_create_monitoring_period(text,date) from public, anon;
grant execute on function public.beesmart_end_monitoring_period(date) to authenticated;
grant execute on function public.beesmart_create_monitoring_period(text,date) to authenticated;
