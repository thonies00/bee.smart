# Status Migrasi BeeSmart

## Tahap yang telah tersedia dalam paket
- Tahap 25: Supabase Auth dan pemetaan profil.
- Tahap 27: adapter data operasional tambahan (jurnal, tanggapan orang tua, catatan wali, presensi, puasa, validasi orang tua, notifikasi streak).
- Tahap 28: adapter grafik historis harian, mingguan, bulanan.
- Tahap 29: alur ekspor seluruh riwayat periode ke XLSX di browser, registrasi bukti ekspor, akhir periode, pembuatan periode baru, dan reset riwayat melalui RPC Supabase yang dibatasi untuk wali kelas.
- Dashboard siswa, wali kelas, dan publik menggunakan modul baca Supabase pada paket ini.

## Belum dimigrasikan / belum layak diaktifkan
- Ekspor PDF/Excel laporan bulanan, rapor siswa, dan backup per-periode selain workbook ekspor seluruh riwayat.
- Uji runtime RPC Tahap 29 dan verifikasi constraint/foreign key pada proyek Supabase sekolah.
- Sebagian menu pengaturan dan operasi administrasi lama.
- Uji transaksi nyata, uji browser tiga role, serta pemeriksaan constraint unik database.

## Catatan keamanan
- Jangan menaruh `service_role` key di browser.
- Jangan menonaktifkan RLS.
- Jangan menjalankan reset/perubahan massal sebelum ekspor dan backup tervalidasi.
- Tahap ini bukan pernyataan siap produksi.

## Tahap 29 — prasyarat dan batas pengujian
- Jalankan `TAHAP29_EKSPOR_RESET_PERIODE.sql` satu kali di SQL Editor Supabase sebelum memakai menu Periode & Reset.
- Workbook mengambil seluruh baris tabel aktivitas melalui pagination 1.000 baris, bukan hanya halaman pertama. Sheet mencakup habit, presensi, puasa, sedekah, validasi, jurnal, catatan wali, status streak, arsip streak, daftar siswa, konfigurasi habit, dan periode.
- Reset mensyaratkan periode tidak berstatus AKTIF serta penanda ekspor wali kelas yang belum kedaluwarsa (30 menit). Reset menghapus tabel aktivitas, status streak, arsip streak, dan daftar periode; mempertahankan `profiles`, `habit_config`, `app_settings`.
- Akhir periode mengarsipkan status streak; periode baru membuat baseline streak 0 untuk siswa aktif.
- Pengujian lokal hanya memeriksa sintaks JavaScript dan integritas paket. SQL/RPC belum dieksekusi pada proyek Supabase; lakukan ekspor percobaan dan periksa file sebelum mengizinkan reset produksi.

## Tahap 30 — Ketepatan ekspor historis
- Laporan lintas periode kini memasukkan seluruh profil siswa, termasuk siswa nonaktif/alumni, agar riwayat lama tidak hilang dari ekspor.
- Pagination laporan memakai pengurutan sekunder berdasarkan `id` untuk hasil yang stabil saat banyak baris memiliki tanggal sama.
- Validasi statis: `node --check beesmart-gas-compat.js` berhasil.
- Belum dilakukan uji transaksi langsung terhadap Supabase produksi. Ekspor per-periode individual dan PDF laporan kelas/siswa masih perlu migrasi terpisah.


### Tahap 31 — Kelengkapan direktori siswa
- [x] Filter status aktif di pembacaan direktori wali kelas dihapus.
- [x] Siswa nonaktif/alumni dengan NISN dan nama tetap masuk daftar.
- [x] Status profil ditambahkan ke objek siswa sebagai `statusSiswa`.
- [x] Fallback query profil memakai pagination 1.000 baris.
- [ ] Jalankan SQL Tahap 31 di Supabase.
- [ ] Cocokkan hasil diagnostik SQL dengan jumlah profil siswa yang diharapkan; belum dapat diverifikasi tanpa akses langsung ke database.


## Audit endpoint laporan — 13 Desember 2026

Audit lanjutan menemukan tujuh endpoint laporan yang masih dipanggil UI tetapi belum memiliki handler di `beesmart-gas-compat.js`: `exportMonitoringBackupExcel`, `generateSedekahRekapExcel`, `generateSedekahRekapPDF`, `generateLaporanKelasExcel`, `generateLaporanKelasPDF`, `generateRaporSiswaPDF`, dan `generateRaporSemuaSiswaPDF`. Karena itu, fitur-fitur tersebut belum dapat dinyatakan termigrasi/berfungsi. Rincian dan kriteria uji ada di `AUDIT_ENDPOINT_GOOGLE_APPS_SCRIPT.md`. Jangan menjalankan reset produksi sebelum backup XLSX benar-benar dibuat, diunduh, dan diverifikasi.
