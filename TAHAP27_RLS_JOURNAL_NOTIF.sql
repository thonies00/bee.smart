-- BeeSmart Tahap 27
-- Prasyarat RLS agar siswa dapat memperbarui kolom jurnal miliknya saja,
-- serta membersihkan notifikasi streak miliknya melalui RPC tervalidasi.
-- Jalankan di Supabase SQL Editor sebagai pemilik proyek.

begin;

-- Batasi kolom yang boleh diperbarui oleh role authenticated.
grant update (nama, timestamp, kebaikan, kesalahan, target, parent_help)
on table beesmart.journals to authenticated;

drop policy if exists journals_update_siswa_pemilik on beesmart.journals;
create policy journals_update_siswa_pemilik
on beesmart.journals
for update
to authenticated
using (public.is_siswa_pemilik(nisn))
with check (public.is_siswa_pemilik(nisn));

-- Orang tua hanya boleh mengubah kolom tanggapan pada jurnal anak yang
-- terhubung ke auth.uid(); isi jurnal dan target siswa tetap tidak dapat diubah.
grant update (parent_response, parent_response_timestamp)
on table beesmart.journals to authenticated;

drop policy if exists journals_update_ortu_terhubung on beesmart.journals;
create policy journals_update_ortu_terhubung
on beesmart.journals
for update
to authenticated
using (exists (
  select 1 from beesmart.profiles p
  where p.nisn = journals.nisn
    and p.auth_user_id_ortu = auth.uid()
))
with check (exists (
  select 1 from beesmart.profiles p
  where p.nisn = journals.nisn
    and p.auth_user_id_ortu = auth.uid()
));

-- SECURITY DEFINER diperlukan karena kebijakan tabel streak_status saat ini
-- memang hanya mengizinkan wali kelas melakukan UPDATE langsung.
create or replace function public.beesmart_clear_streak_notif(p_nisn text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_period_id text;
begin
  if auth.uid() is null then
    raise exception 'Sesi login tidak ditemukan.' using errcode = '42501';
  end if;
  if not (public.is_siswa_pemilik(p_nisn) or public.is_wali_kelas()) then
    raise exception 'Tidak memiliki akses untuk mengubah notifikasi streak ini.' using errcode = '42501';
  end if;
  select mp.period_id into v_period_id
  from beesmart.monitoring_periods mp
  where upper(coalesce(mp.status,'')) = 'AKTIF'
  order by mp.tanggal_mulai desc
  limit 1;
  if v_period_id is null then
    return;
  end if;
  update beesmart.streak_status
  set notif = ''
  where period_id = v_period_id
    and nisn = btrim(p_nisn);
end;
$function$;

revoke all on function public.beesmart_clear_streak_notif(text) from public;
grant execute on function public.beesmart_clear_streak_notif(text) to authenticated;

commit;
