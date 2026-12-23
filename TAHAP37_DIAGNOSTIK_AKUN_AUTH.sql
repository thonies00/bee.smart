-- TAHAP 37: DIAGNOSTIK LOGIN BEE SMART (READ ONLY)
-- Jalankan di SQL Editor proyek Supabase yang sama dengan URL pada beesmart-supabase.js.
-- Tidak mengubah akun, password, profil, atau data apa pun.

-- 1. Ringkasan profil dan tautan Auth.
select
  lower(btrim(coalesce(role,''))) as role,
  count(*) as jumlah_profil,
  count(*) filter (where auth_user_id is not null) as tertaut_auth_user_id,
  count(*) filter (where auth_user_id is null) as belum_tertaut_auth_user_id,
  count(*) filter (where username is not null and btrim(username) <> '') as punya_username,
  count(*) filter (where username_ortu is not null and btrim(username_ortu) <> '') as punya_username_ortu,
  count(*) filter (where auth_user_id_ortu is not null) as tertaut_auth_ortu,
  count(*) filter (where username_ortu is not null and btrim(username_ortu) <> '' and auth_user_id_ortu is null) as ortu_belum_tertaut
from beesmart.profiles
group by lower(btrim(coalesce(role,'')))
order by 1;

-- 2. Daftar status relasi (tanpa password/token). Jalankan dan samarkan NISN/email sebelum mengirim hasil.
select
  p.nisn,
  p.nama,
  p.role,
  p.status_siswa,
  p.username,
  p.username_ortu,
  p.auth_user_id,
  au.email as email_auth_akun_utama,
  p.auth_user_id_ortu,
  po.email as email_auth_akun_ortu,
  case when p.auth_user_id is null then 'BELUM TERHUBUNG' else 'TERHUBUNG' end as status_akun_utama,
  case when nullif(btrim(coalesce(p.username_ortu,'')),'') is null then 'TIDAK ADA USERNAME ORTU'
       when p.auth_user_id_ortu is null then 'AKUN ORTU BELUM TERHUBUNG'
       else 'TERHUBUNG' end as status_akun_ortu
from beesmart.profiles p
left join auth.users au on au.id=p.auth_user_id
left join auth.users po on po.id=p.auth_user_id_ortu
where lower(coalesce(p.role,'')) like '%siswa%'
   or lower(coalesce(p.role,'')) like '%wali%'
order by p.role,p.nama;

-- 3. Deteksi email Auth duplikat atau format alias yang tidak sesuai.
select
  count(*) as total_akun_auth,
  count(*) filter (where email ilike 'siswa.%@login.beesmart.app') as alias_siswa,
  count(*) filter (where email ilike 'ortu.%@login.beesmart.app') as alias_ortu,
  count(*) filter (where email ilike 'wali.%@login.beesmart.app') as alias_wali,
  count(*) filter (where email not ilike '%@login.beesmart.app') as email_format_lain
from auth.users;

-- 4. Pastikan satu username/NISN tidak mengarah ke lebih dari satu profil.
select 'username' as jenis, lower(btrim(username)) as nilai, count(*) as jumlah
from beesmart.profiles
where nullif(btrim(coalesce(username,'')),'') is not null
group by lower(btrim(username)) having count(*)>1
union all
select 'username_ortu', lower(btrim(username_ortu)), count(*)
from beesmart.profiles
where nullif(btrim(coalesce(username_ortu,'')),'') is not null
group by lower(btrim(username_ortu)) having count(*)>1
union all
select 'nisn', btrim(nisn), count(*)
from beesmart.profiles
where nullif(btrim(coalesce(nisn,'')),'') is not null
group by btrim(nisn) having count(*)>1;
