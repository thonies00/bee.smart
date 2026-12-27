# BeeSmart Tahap 78F — Filter Akun Keluarga

## Penambahan
Filter pada daftar Akun Keluarga:
- Pencarian username keluarga dan email.
- Pencarian nama anak dan NISN.
- Filter kelas anak; keluarga ditampilkan bila memiliki setidaknya satu anak pada kelas yang dipilih.
- Filter status akun Aktif/Nonaktif. Status nonaktif mencakup akun yang dinonaktifkan di tabel keluarga atau diblokir di Supabase Auth.
- Filter bekerja langsung pada data yang sudah dimuat, tanpa permintaan database berulang saat mengetik.

Filter ditempatkan di atas daftar keluarga, terpisah dari formulir pembuatan akun dan pengaitan anak. Filter Akun Siswa tetap berada pada halaman Akun Siswa/Guru/Admin.

## Penerapan
Unggah seluruh isi ZIP ke branch `tahap-25-auth`. Tidak ada perubahan SQL atau Edge Function pada revisi ini. Tunggu deployment Vercel selesai lalu Refresh aplikasi.

## Pemeriksaan
Seluruh 21 blok JavaScript inline lulus `node --check`. Filter belum diuji pada deployment Vercel aktual.
