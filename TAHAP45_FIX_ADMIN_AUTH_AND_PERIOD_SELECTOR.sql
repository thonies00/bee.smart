-- BeeSmart Tahap 45: perbaikan otorisasi Admin untuk periode dan backup.
-- Fungsi lama memakai is_wali_kelas() untuk operasi Admin; akun Admin tidak selalu lolos helper tersebut.
create or replace function public.is_beesmart_admin()
returns boolean
language sql
stable
security definer
set search_path=''
as $$
  select exists(
    select 1 from beesmart.profiles p
    where p.auth_user_id = auth.uid()
      and lower(regexp_replace(coalesce(p.role,''),'[[:space:]_-]+','','g')) like '%admin%'
  );
$$;
revoke all on function public.is_beesmart_admin() from public, anon;
grant execute on function public.is_beesmart_admin() to authenticated;

-- BeeSmart Tahap 45 (perbaikan otorisasi Admin dari Tahap 44)
-- Backup privat terverifikasi, reset aman, dan perbaikan DELETE tanpa WHERE
-- Jalankan di Supabase SQL Editor sebagai project owner.
-- Tidak mengubah profiles, Auth users, habit_config, app_settings, atau assignment kelas.

-- 1) Bucket privat untuk menyimpan salinan backup XLSX sebelum reset.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('beesmart-backups', 'beesmart-backups', false, 52428800,
        array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do update set public=false, file_size_limit=52428800,
  allowed_mime_types=array['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];

drop policy if exists beesmart_admin_backup_upload on storage.objects;
drop policy if exists beesmart_admin_backup_read on storage.objects;
create policy beesmart_admin_backup_upload on storage.objects
for insert to authenticated
with check (bucket_id='beesmart-backups' and public.is_beesmart_admin()
  and name like auth.uid()::text || '/%');
create policy beesmart_admin_backup_read on storage.objects
for select to authenticated
using (bucket_id='beesmart-backups' and public.is_beesmart_admin()
  and name like auth.uid()::text || '/%');

-- 2) Receipt backup server-side.
alter table beesmart.period_report_exports
  add column if not exists object_path text,
  add column if not exists file_size bigint,
  add column if not exists sha256 text,
  add column if not exists verified_at timestamptz;

create or replace function public.beesmart_register_period_backup(
  p_report_key text, p_object_path text, p_file_size bigint, p_sha256 text
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_uid uuid := auth.uid(); v_size bigint;
begin
  if v_uid is null or not coalesce(public.is_beesmart_admin(),false) then
    raise exception 'Akses hanya untuk Admin.' using errcode='42501';
  end if;
  if p_report_key !~ '^PR-[A-Za-z0-9-]{8,100}$'
     or p_object_path not like v_uid::text || '/%/' || p_report_key || '.xlsx'
     or p_file_size < 1024 or p_file_size > 52428800
     or p_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'Metadata backup tidak valid.' using errcode='22023';
  end if;
  select nullif(metadata->>'size','')::bigint into v_size
  from storage.objects where bucket_id='beesmart-backups' and name=p_object_path;
  if v_size is null or v_size <> p_file_size then
    raise exception 'File backup tidak ditemukan atau ukuran file tidak cocok.' using errcode='22023';
  end if;
  insert into beesmart.period_report_exports(auth_user_id,report_key,created_at,expires_at,used_at,object_path,file_size,sha256,verified_at)
  values(v_uid,p_report_key,now(),now()+interval '24 hours',null,p_object_path,p_file_size,p_sha256,now())
  on conflict(auth_user_id,report_key) do update set created_at=excluded.created_at,
    expires_at=excluded.expires_at,used_at=null,object_path=excluded.object_path,
    file_size=excluded.file_size,sha256=excluded.sha256,verified_at=excluded.verified_at;
  return jsonb_build_object('status','success','message','Backup ditemukan di penyimpanan privat dan metadata ukurannya terverifikasi.');
end;
$$;

-- 3) Reset hanya berjalan jika backup privat terverifikasi dan tidak ada periode aktif.
-- keep: simpan seluruh periode/log lama sebagai arsip; delete: hapus seluruh histori.
create or replace function public.beesmart_reset_period_history_verified(
  p_report_key text, p_archive_choice text default 'keep'
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_uid uuid:=auth.uid(); v_export beesmart.period_report_exports%rowtype;
begin
  if v_uid is null or not coalesce(public.is_beesmart_admin(),false) then
    raise exception 'Akses hanya untuk Admin.' using errcode='42501';
  end if;
  if p_archive_choice not in ('keep','delete') then
    raise exception 'Pilihan arsip tidak valid.' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('beesmart_period_history_reset'));
  select * into v_export from beesmart.period_report_exports
  where auth_user_id=v_uid and report_key=p_report_key and used_at is null
    and expires_at>now() and verified_at is not null
    and object_path is not null and file_size>=1024 and sha256 ~ '^[a-f0-9]{64}$'
  for update;
  if not found then
    return jsonb_build_object('status','error','message','Reset dibatalkan. Buat ulang backup dan pastikan file tersimpan di server.');
  end if;
  if exists(select 1 from beesmart.monitoring_periods where lower(coalesce(status,''))='aktif') then
    return jsonb_build_object('status','error','message','Akhiri periode aktif terlebih dahulu sebelum reset.');
  end if;
  if p_archive_choice='delete' then
    delete from beesmart.habit_entries where true;
    delete from beesmart.presensi_logs where true;
    delete from beesmart.puasa_logs where true;
    delete from beesmart.sedekah_logs where true;
    delete from beesmart.parent_validations where true;
    delete from beesmart.journals where true;
    delete from beesmart.teacher_notes where true;
    delete from beesmart.streak_status where true;
    delete from beesmart.streak_archive where true;
    delete from beesmart.monitoring_periods where true;
  else
    -- Arsip tetap berada di database, terpisah dari periode aktif berikutnya.
    update beesmart.monitoring_periods set status='SELESAI'
    where lower(coalesce(status,''))<>'aktif';
  end if;
  update beesmart.period_report_exports set used_at=now() where id=v_export.id;
  return jsonb_build_object('status','success','message',case when p_archive_choice='keep'
    then 'Reset selesai. Seluruh riwayat lama dipertahankan sebagai arsip. Data master dan akun tetap utuh.'
    else 'Reset selesai. Riwayat aktivitas dan periode lama telah dihapus setelah backup terverifikasi. Data master dan akun tetap utuh.' end);
end;
$$;

revoke all on function public.beesmart_register_period_backup(text,text,bigint,text) from public,anon;
revoke all on function public.beesmart_reset_period_history_verified(text,text) from public,anon;
grant execute on function public.beesmart_register_period_backup(text,text,bigint,text) to authenticated;
grant execute on function public.beesmart_reset_period_history_verified(text,text) to authenticated;

-- 4) Pastikan Admin dapat mengakhiri periode aktif; pengarsipan streak tetap utuh.
create or replace function public.beesmart_end_monitoring_period(p_end_date date default (now() at time zone 'Asia/Jakarta')::date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_period beesmart.monitoring_periods%rowtype;
begin
  if auth.uid() is null or not coalesce(public.is_beesmart_admin(), false) then
    raise exception 'Akses hanya untuk Admin.' using errcode = '42501';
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

revoke all on function public.beesmart_end_monitoring_period(date) from public,anon;
grant execute on function public.beesmart_end_monitoring_period(date) to authenticated;

-- 5) Ganti fungsi pembuatan periode agar operasi DELETE selalu memiliki WHERE.
create or replace function public.beesmart_create_monitoring_period(p_name text,p_start_date date)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_period_id text;
begin
  if auth.uid() is null or not coalesce(public.is_beesmart_admin(),false) then
    raise exception 'Akses hanya untuk Admin.' using errcode='42501';
  end if;
  if nullif(btrim(p_name),'') is null or p_start_date is null then
    return jsonb_build_object('status','error','message','Nama periode dan tanggal mulai wajib diisi.');
  end if;
  perform pg_advisory_xact_lock(hashtext('beesmart_monitoring_period_change'));
  if exists(select 1 from beesmart.monitoring_periods where lower(coalesce(status,''))='aktif') then
    return jsonb_build_object('status','error','message','Akhiri periode aktif terlebih dahulu sebelum membuat periode baru.');
  end if;
  v_period_id:='PERIODE-'||to_char((now() at time zone 'Asia/Jakarta'),'YYYYMMDD-HH24MISS')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,8);
  insert into beesmart.monitoring_periods(period_id,nama_periode,tanggal_mulai,tanggal_selesai,status,dibuat_pada)
  values(v_period_id,btrim(p_name),p_start_date,null,'AKTIF',now());
  delete from beesmart.streak_status where true;
  insert into beesmart.streak_status(nisn,period_id,streak_count,sisa_pulih,multiplier,level,missed_run,last_update,last_evaluated_date,level_anchor_streak,penalty_applied,notif)
  select p.nisn,v_period_id,0,3,1,0,0,null,p_start_date-1,0,0,''
  from beesmart.profiles p where lower(coalesce(p.role,'')) like '%siswa%'
    and lower(coalesce(p.status_siswa,'aktif')) in ('aktif','active')
    and nullif(btrim(p.nisn),'') is not null;
  return jsonb_build_object('status','success','message','Periode baru berhasil dibuat. Data periode sebelumnya tetap tersimpan sebagai arsip.','period',jsonb_build_object('id',v_period_id,'name',btrim(p_name),'start',p_start_date));
end;
$$;
revoke all on function public.beesmart_create_monitoring_period(text,date) from public,anon;
grant execute on function public.beesmart_create_monitoring_period(text,date) to authenticated;

-- Verifikasi: bucket privat tersedia dan fungsi baru dapat dipanggil oleh authenticated.
select id,name,public,file_size_limit from storage.buckets where id='beesmart-backups';
select p.oid::regprocedure as function_name,
       has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_can_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in
('beesmart_register_period_backup','beesmart_reset_period_history_verified','beesmart_end_monitoring_period','beesmart_create_monitoring_period');

-- Jalankan saat login sebagai Admin untuk memastikan profil saat ini dikenali.
select public.is_beesmart_admin() as current_user_is_admin;
