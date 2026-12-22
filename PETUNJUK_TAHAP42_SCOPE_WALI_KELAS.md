# BeeSmart Tahap 42 — Pembatasan Data Wali Kelas

## Tujuan
Setiap akun Wali Kelas hanya menerima data siswa yang berada pada kelas aktif yang ditugaskan kepada profil Wali Kelas tersebut di `beesmart.profile_classes`. Jika seorang Wali Kelas mendapat lebih dari satu kelas, data gabungan hanya dari kelas-kelas yang ditugaskan itu.

## Urutan penerapan wajib
1. Buka Supabase Dashboard → SQL Editor.
2. Jalankan seluruh isi `TAHAP42_WALI_KELAS_SCOPE_PENUGASAN.sql`.
3. Pastikan setiap profil Wali Kelas memiliki baris penugasan aktif pada `beesmart.profile_classes`.
4. Deploy ZIP ini ke branch pengujian dan lakukan hard refresh / bersihkan cache aplikasi.

ZIP menggunakan prinsip fail-closed: jika RPC pembatasan kelas belum diterapkan atau akun belum memiliki penugasan, dashboard Wali Kelas akan menampilkan pesan kesalahan yang jelas, bukan kembali menampilkan seluruh siswa.

## Pengujian penerimaan
- Login dengan Wali Kelas A: hanya siswa dari kelas yang ditugaskan ke A yang tampil pada ringkasan, status, grafik, presensi, sedekah, puasa, validasi, dan jurnal.
- Login dengan Wali Kelas B: hanya siswa dari kelas yang ditugaskan ke B yang tampil.
- Jika A dan B memiliki kelas berbeda, daftar dan jumlah siswa harus berbeda sesuai penugasan.
- Jika satu Wali Kelas ditugaskan ke dua kelas, hanya gabungan kedua kelas tersebut yang tampil.
- Laporan PDF/Excel kelas, rapor per siswa, rapor seluruh siswa, dan rekap sedekah juga mengikuti cakupan kelas akun Wali Kelas.
- Admin tetap dapat melihat lintas kelas melalui dashboard Admin dan menu pemantauan kelas.

## Lingkup kode
Perubahan JavaScript hanya menyentuh pembacaan dashboard Wali Kelas dan cakupan data laporan Wali Kelas. Tidak ada perubahan pada data yang tersimpan, autentikasi, atau logika streak/habit.
