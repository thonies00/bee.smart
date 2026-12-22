-- BeeSmart Tahap 46: perbaiki pembuatan periode tanpa menghapus streak periode sebelumnya.
-- Aman untuk dijalankan berulang kali. Tidak mengubah data yang sudah tersimpan.
-- Jalankan melalui Supabase SQL Editor sebagai project owner.

create or replace function public.beesmart_create_monitoring_period(
  p_name text,
  p_start_date date
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_period_id text;
begin
  -- Otorisasi tetap berdasarkan sesi Supabase Auth dan profil Admin yang terhubung.
  if auth.uid() is null or not coalesce(public.is_beesmart_admin(), false) then
    raise exception 'Akses hanya untuk Admin.' using errcode = '42501';
  end if;

  if nullif(btrim(p_name), '') is null or p_start_date is null then
    return jsonb_build_object(
      'status', 'error',
      'message', 'Nama periode dan tanggal mulai wajib diisi.'
    );
  end if;

  perform pg_advisory_xact_lock(hashtext('beesmart_monitoring_period_change'));

  if exists (
    select 1
    from beesmart.monitoring_periods
    where lower(coalesce(status, '')) = 'aktif'
  ) then
    return jsonb_build_object(
      'status', 'error',
      'message', 'Akhiri periode aktif terlebih dahulu sebelum membuat periode baru.'
    );
  end if;

  v_period_id := 'PERIODE-' ||
    to_char((now() at time zone 'Asia/Jakarta'), 'YYYYMMDD-HH24MISS') || '-' ||
    substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);

  insert into beesmart.monitoring_periods(
    period_id, nama_periode, tanggal_mulai, tanggal_selesai, status, dibuat_pada
  ) values (
    v_period_id, btrim(p_name), p_start_date, null, 'AKTIF', now()
  );

  -- PENTING: jangan menghapus beesmart.streak_status.
  -- Tabel memiliki unique key (nisn, period_id), sehingga status periode baru
  -- dibuat sebagai baris terpisah dan riwayat periode sebelumnya tetap utuh.
  insert into beesmart.streak_status(
    nisn, period_id, streak_count, sisa_pulih, multiplier, level,
    missed_run, last_update, last_evaluated_date,
    level_anchor_streak, penalty_applied, notif
  )
  select
    p.nisn, v_period_id, 0, 3, 1, 0,
    0, null, p_start_date - 1,
    0, 0, ''
  from beesmart.profiles p
  where lower(coalesce(p.role, '')) like '%siswa%'
    and lower(coalesce(p.status_siswa, 'aktif')) in ('aktif', 'active')
    and nullif(btrim(p.nisn), '') is not null
  on conflict (nisn, period_id) do nothing;

  return jsonb_build_object(
    'status', 'success',
    'message', 'Periode baru berhasil dibuat. Riwayat streak periode sebelumnya tetap tersimpan.',
    'period', jsonb_build_object(
      'id', v_period_id,
      'name', btrim(p_name),
      'start', p_start_date
    )
  );
end;
$function$;

revoke all on function public.beesmart_create_monitoring_period(text, date) from public, anon;
grant execute on function public.beesmart_create_monitoring_period(text, date) to authenticated;

-- Pemeriksaan hasil migrasi (harus menampilkan true untuk authenticated).
select
  has_function_privilege(
    'authenticated',
    'public.beesmart_create_monitoring_period(text,date)',
    'EXECUTE'
  ) as authenticated_can_execute,
  pg_get_functiondef(
    'public.beesmart_create_monitoring_period(text,date)'::regprocedure
  ) as installed_definition;

-- Pemeriksaan indeks unik periode streak. Tidak menghapus indeks atau data.
select indexname, indexdef
from pg_indexes
where schemaname = 'beesmart'
  and tablename = 'streak_status'
  and indexdef ilike '%unique%';
