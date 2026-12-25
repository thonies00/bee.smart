# BeeSmart — Perbaikan tanggal periode dan kontras mode terang

## File yang diubah
1. `beesmart-student-read.js`
   - `missedDates` kini memprioritaskan `monitoring_periods.tanggal_mulai` (dengan fallback kompatibilitas untuk nama kolom `start_date`/`startDate`).
   - Tanggal mulai pantau pada profil hanya digunakan bila data periode lama tidak memiliki tanggal mulai.
   - Hari ini tetap tidak dianggap tanggungan sebelum pergantian hari WIB.
   - Tanggal akhir periode tetap membatasi rentang perhitungan.

2. `index.html`
   - Cache-buster modul pembacaan siswa dinaikkan ke `v=54`.
   - CSS khusus mode terang untuk kartu progres habit, teks progres, persentase, petunjuk pengisian, dan tombol pilihan habit.
   - Teks tombol pilihan terpilih dipastikan putih di atas gradien ungu.

3. `Siswa.html`
   - Menambahkan class hook `s7-habit-progress` pada kartu progres untuk konsistensi sumber tampilan.

## Tidak diubah
Database, skema tabel, fungsi SQL, autentikasi, aturan penyimpanan habit, streak, periode, manifest, dan Service Worker.

## Penerapan
Unggah isi folder proyek ini ke branch GitHub yang terhubung ke Vercel. Setelah deployment, lakukan hard refresh atau tutup-buka ulang PWA agar `beesmart-student-read.js?v=54` dimuat.
