# BeeSmart Tahap 78H — Penyamaan Tata Letak Manajemen Akun

## Tujuan
Menyamakan tata letak Akun Siswa/Guru/Admin dengan pola visual Akun Keluarga yang telah disetujui pengguna.

## Perubahan
- Seluruh konten Akun Siswa/Guru/Admin kini berada dalam satu panel pembungkus dengan padding tepi dan jarak antarbagiannya.
- Pengantar, kartu ringkasan, filter, status, dan daftar akun menjadi blok-blok terpisah dengan jarak konsisten.
- Kartu ringkasan menggunakan grid dengan gap eksplisit.
- Kolom pencarian, kelas, dan status diberi gap eksplisit dan lebar minimum yang aman.
- Daftar kartu akun menggunakan jarak vertikal yang konsisten.
- Tampilan responsif dipertahankan: ringkasan dua kolom dan filter satu kolom pada layar lebih sempit.
- Filter Akun Keluarga dan seluruh fungsi akun tidak diubah.

## Pemeriksaan
- 21 blok JavaScript inline lulus `node --check`.
- Tidak ada perubahan Edge Function, SQL, RLS, data, login, atau SMART-7.
- Verifikasi visual akhir dilakukan setelah deployment pada perangkat pengguna.

## Penerapan
Unggah seluruh isi ZIP ke branch `tahap-25-auth`. Tunggu Vercel selesai lalu Refresh BeeSmart. Tidak perlu deploy Edge Function atau menjalankan SQL.
