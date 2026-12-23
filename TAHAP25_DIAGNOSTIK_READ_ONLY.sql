-- BeeSmart Tahap 25: diagnostik autentikasi. READ ONLY; tidak mengubah data/policy.

-- 1) Ringkasan pemetaan akun per role.
select
  coalesce(nullif(trim(role), ''), '(role kosong)') as role,
  count(*) as jumlah_profil,
  count(auth_user_id) as akun_utama_terhubung,
  count(auth_user_id_ortu) as akun_ortu_terhubung,
  count(*) filter (where role ilike '%siswa%' and auth_user_id is null) as siswa_belum_terhubung,
  count(*) filter (where username_ortu is not null and trim(username_ortu) <> '' and auth_user_id_ortu is null) as ortu_belum_terhubung
from beesmart.profiles
group by coalesce(nullif(trim(role), ''), '(role kosong)')
order by role;

-- 2) Daftar profil yang belum memiliki akun Auth (tanpa menampilkan data sensitif selain username/NISN).
select username, nisn, role,
       (auth_user_id is not null) as akun_utama_terhubung,
       (auth_user_id_ortu is not null) as akun_ortu_terhubung
from beesmart.profiles
where auth_user_id is null
   or (username_ortu is not null and trim(username_ortu) <> '' and auth_user_id_ortu is null)
order by role, username;

-- 3) Policy RLS yang berlaku pada profiles.
select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'beesmart' and tablename = 'profiles'
order by policyname;

-- 4) Kolom profil yang digunakan adapter Tahap 25.
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'beesmart' and table_name = 'profiles'
  and column_name in ('id','auth_user_id','auth_user_id_ortu','username','username_ortu','nama','role','nisn','status_siswa','tanggal_mulai_pantau')
order by ordinal_position;
