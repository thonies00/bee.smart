# BeeSmart Tahap 75 — perbaikan inti administrasi

## Perubahan yang dibuat
1. Memperbaiki kontrak `BeeSmartGasCompat.call(method, payload)`: payload objek, scalar, atau array sekarang dibungkus menjadi argumen pertama yang diharapkan adapter. Jalur lama `google.script.run` tetap memakai daftar argumen aslinya.
2. Memperbaiki RPC konfigurasi habit dengan fungsi v2 yang menerima kelima parameter, termasuk `p_options` dan `p_trigger_condition`.
3. Menggunakan helper otorisasi Admin yang konsisten (`is_beesmart_admin`).
4. Mempertahankan implementasi `save_daily_habits`; migrasi hanya menambahkan nilai `required` ke kondisi validasi alasan. Tidak mengganti perhitungan skor/streak.
5. Menghapus tambahan CSS global Tahap 74 yang sebelumnya menarget halaman siswa, orang tua, wali kelas, dan publik. Perbaikan editor tetap dibatasi ke `#viewAdmin`.
6. Memperbarui versi aset/cache ke Tahap 75.

## Menu Admin yang masuk audit statis
- Daftar kelas dan Manajemen kelas
- Manajemen siswa (baca, tambah, ubah, pindah, nonaktif/aktif kembali, impor)
- Manajemen guru dan penugasan Wali Kelas
- Manajemen akun (Edge Function `beesmart-admin-accounts`)
- Tema dan identitas sekolah
- Periode pemantauan, arsip, ekspor dan backup
- Konfigurasi habit, aktif/nonaktif, impor/ekspor
- Laporan sekolah PDF/Excel

## Penerapan
1. Buat commit/backup branch `tahap-25-auth`.
2. Jalankan satu kali `BeeSmart_Tahap75_Admin_Core.sql` di SQL Editor Supabase. File ini tidak menghapus data. Jika fungsi dasar `save_daily_habits` tidak ditemukan atau bentuk validasinya berbeda, migrasi akan berhenti dengan error dan transaksi dibatalkan, bukan menebak atau menimpa fungsi tersebut.
3. Unggah seluruh isi folder proyek ke branch `tahap-25-auth` dan deploy sebagai Vercel Preview.
4. Uji semua modul Admin pada Preview sebelum mempromosikan deployment.

## Batas verifikasi
Pemeriksaan lokal mencakup sintaks JavaScript, konsistensi pemanggilan adapter, isi paket, dan bahwa modul read siswa/guru/publik tidak berubah. Audit statis tidak dapat membuktikan RPC, RLS, Edge Function, secrets, atau deployment Supabase/Vercel aktif. Menu yang memerlukan layanan tersebut tetap perlu uji runtime pada Preview. Tidak ada reset, penghapusan data, atau perubahan modul read-model siswa/guru/publik.
