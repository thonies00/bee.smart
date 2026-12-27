# BeeSmart Tahap 78C — Perbaikan Akun Keluarga

## Perubahan UI
- Akun Keluarga tetap menjadi sub-menu di dalam Manajemen Akun.
- Filter kelas, status akun, dan pencarian nama/NISN dipindahkan ke halaman Akun Siswa/Guru/Admin (khusus baris akun siswa, filter kelas).
- Halaman Akun Keluarga tidak lagi menampilkan filter kelas/status/pencarian yang berulang.
- Dropdown anak pertama dan tambah anak hanya menampilkan siswa aktif yang belum terhubung ke keluarga aktif.

## Perbaikan direktori dan Edge Function
- Aksi `family_list` tetap mengembalikan keluarga dan direktori siswa.
- Data kelas diperlakukan sebagai metadata tambahan. Jika tabel/relasi kelas bermasalah, direktori siswa dan daftar keluarga tetap dimuat dengan label `Belum ditempatkan`; kegagalan metadata kelas tidak lagi menggagalkan seluruh `family_list`.
- Aksi `list` untuk Manajemen Akun sekarang menyertakan NISN, kelas, dan ID kelas pada baris siswa.
- Penanganan error tetap mengembalikan pesan dari server agar masalah deployment/izin dapat dikenali.

## SQL
Jalankan `BeeSmart_Tahap78C_Perbaikan_Akses_Direktori_Akun.sql` di Supabase SQL Editor sebagai database owner. SQL memberikan hak minimum `service_role` untuk membaca direktori dan kelas, serta hak yang diperlukan pada tabel keluarga. RLS tetap aktif; `anon` tidak diberi akses.

## Deployment
1. Jalankan SQL Tahap 78C.
2. Deploy ulang Edge Function `supabase/functions/beesmart-admin-accounts` dengan nama `beesmart-admin-accounts`.
3. Commit seluruh isi proyek ke branch `tahap-25-auth`, bukan `main`.
4. Setelah Vercel selesai, lakukan hard refresh/Refresh aplikasi dan login ulang sebagai Admin.

## Urutan uji
1. Buka Manajemen Akun > Akun Siswa/Guru/Admin. Periksa filter kelas, status, nama, dan NISN.
2. Buka Manajemen Akun > Akun Keluarga. Daftar keluarga harus muncul tanpa `Aksi tidak dikenal`.
3. Dropdown Anak pertama dan Siswa harus menampilkan siswa aktif yang belum memiliki relasi keluarga aktif.
4. Buat satu akun keluarga uji dengan username baru, lalu login memakai username dan sandi tersebut.
5. Tambahkan anak kedua dan pastikan pemilihan anak berlaku di seluruh portal orang tua.

Belum ada deployment atau pengujian terhadap sesi Auth/RLS nyata dari lingkungan ini. Jangan menghapus data atau menjalankan reset periode untuk menerapkan revisi ini.
