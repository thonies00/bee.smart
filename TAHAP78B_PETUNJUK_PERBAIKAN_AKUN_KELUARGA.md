# BeeSmart Tahap 78B — Perbaikan Akun Keluarga

## Perubahan
- Akun Keluarga tetap berada di dalam Manajemen Akun sebagai sub-menu/tab di bagian atas.
- Tab Akun Keluarga membuka tampilan khusus tanpa harus menggulir melewati daftar akun siswa/guru/admin.
- Formulir dan daftar keluarga tetap berada pada halaman sub-menu tersebut.
- Pilihan siswa dilengkapi filter kelas, status hubungan (sudah/belum terhubung), dan pencarian nama/NISN.
- Daftar keluarga menampilkan kelas anak yang terhubung.
- Edge Function `beesmart-admin-accounts` mengembalikan direktori siswa beserta keanggotaan kelas.
- Ditambahkan kompensasi jika perubahan status akun Auth berhasil tetapi pembaruan `parent_accounts` gagal.

## Perbaikan akses database
Jalankan `BeeSmart_Tahap78B_Perbaikan_Akses_Akun_Keluarga.sql` di SQL Editor Supabase sebagai database owner. Migrasi ini memberikan hak minimum yang diperlukan:
- `authenticated`: SELECT pada `parent_accounts` dan `parent_student_relations`, tetap dibatasi RLS.
- `service_role`: SELECT/INSERT/UPDATE/DELETE untuk operasi Edge Function.
- `anon`: tidak diberi akses ke kedua tabel.

SQL ini tidak mengubah data, relasi, akun Auth, fungsi akses siswa, atau kebijakan admin/wali kelas.

## Deployment wajib
1. Jalankan SQL Tahap 78B.
2. Deploy ulang folder `supabase/functions/beesmart-admin-accounts` ke Supabase dengan nama fungsi yang sama.
3. Commit seluruh isi proyek ke branch `tahap-25-auth` dan tunggu Vercel selesai membangun.
4. Keluar lalu login kembali sebagai Admin agar sesi dan file aplikasi terbaru dimuat.
5. Uji pembuatan keluarga, daftar siswa, filter kelas/status, tambah anak, dan login orang tua.

## Catatan pengujian
Pemeriksaan statis lokal: seluruh blok JavaScript inline lulus `node --check`; Edge Function lulus pemeriksaan TypeScript dengan stub tipe Deno/Supabase. Belum ada pengujian pada sesi Auth/RLS nyata dan belum ada deployment ke Supabase/Vercel dari lingkungan ini.
