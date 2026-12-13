# Audit Endpoint Google Apps Script — BeeSmart

Tanggal audit: 13 Desember 2026  
Basis: `index.html`, `JavaScript.html`, `WaliKelas.html`, `Siswa.html`, `OrangTua.html`, `DasborPublik.html`, adapter `beesmart-gas-compat.js`, dan sumber Apps Script Tahap 13.

## Ringkasan

Adapter `google.script.run` sudah menjadi jembatan kompatibilitas ke Supabase, tetapi keberadaan pemanggilan UI tidak berarti endpoint sudah dimigrasikan. Endpoint yang belum memiliki handler akan gagal dengan pesan `belum dimigrasikan ke Supabase`.

### Endpoint laporan yang masih belum dimigrasikan

| Endpoint lama | Kebutuhan UI | Status adapter |
|---|---|---|
| `exportMonitoringBackupExcel(token, periodId)` | Backup satu periode atau seluruh data | Belum ada handler |
| `generateSedekahRekapExcel(monthStr)` | Rekap sedekah bulanan XLSX | Belum ada handler |
| `generateSedekahRekapPDF(monthStr)` | Rekap sedekah bulanan PDF | Belum ada handler |
| `generateLaporanKelasExcel()` | Laporan kelas bulanan XLSX | Belum ada handler |
| `generateLaporanKelasPDF()` | Laporan kelas bulanan PDF | Belum ada handler |
| `generateRaporSiswaPDF(nisn, namaSiswa, sessionToken)` | Rapor karakter satu siswa | Belum ada handler |
| `generateRaporSemuaSiswaPDF(sessionToken)` | Rapor karakter seluruh siswa | Belum ada handler |

## Catatan penting tentang backup periode

`getPeriodReportData()` sudah memiliki handler Supabase untuk membaca tabel aktivitas dan membentuk dataset laporan lintas periode. Namun, endpoint tersebut bukan pengganti `exportMonitoringBackupExcel(token, periodId)`: handler backup per periode harus memfilter setiap tabel dengan `period_id` atau rentang tanggal yang benar, lalu menghasilkan workbook XLSX. Jangan mengaktifkan reset periode hanya karena data berhasil dibaca; reset harus tetap mensyaratkan ekspor berhasil dan hasil file dapat diunduh.

## Risiko akurasi data yang harus dijaga

1. Daftar siswa laporan harus bersumber dari seluruh profil ber-role siswa, bukan hanya status `Aktif`, agar alumni/nonaktif yang memiliki riwayat tetap muncul.
2. Rekap sedekah harus menjumlahkan semua catatan yang sah per siswa dan bulan. Jangan melakukan upsert atau deduplikasi berdasarkan siswa-bulan tanpa aturan bisnis yang eksplisit karena dapat menimpa setoran terpisah.
3. Laporan kelas dan rapor harus memakai periode aktif yang sama untuk habit, streak, sedekah, puasa, presensi, dan validasi.
4. Pengambilan data Supabase harus menggunakan pagination dan urutan stabil; jangan menganggap satu query mengembalikan seluruh baris.
5. Rapor semua siswa harus menggunakan daftar siswa lengkap dan menangani siswa yang tidak memiliki aktivitas (tetap tampil dengan nilai nol/keterangan belum ada data), bukan menghilangkan siswa tersebut.
6. Semua endpoint ekspor wajib memeriksa sesi dan peran wali kelas di sisi server/database; jangan mempercayai token atau NISN yang dikirim browser sebagai satu-satunya otorisasi.

## Pengujian sebelum dinyatakan selesai

- Cocokkan jumlah siswa unik di laporan kelas dan rapor semua siswa dengan jumlah profil siswa yang berhak masuk laporan, termasuk siswa nonaktif/alumni sesuai cakupan periode.
- Cocokkan total sedekah hasil rekap dengan penjumlahan langsung `sedekah_logs` pada bulan/periode yang sama.
- Cocokkan jumlah baris setiap sheet backup dengan jumlah baris database setelah filter periode.
- Uji file XLSX dapat dibuka dan setiap sheet berisi header serta seluruh baris.
- Uji PDF satu siswa, PDF seluruh siswa, dan PDF kelas dapat dibuka; pastikan tidak ada siswa yang hilang.
- Uji akses tanpa login dan akun bukan wali kelas harus ditolak.
- Uji kegagalan ekspor tidak membuka tombol reset dan tidak mengubah data.

## Kesimpulan status

**Belum siap dinyatakan selesai.** Tujuh endpoint laporan di atas masih perlu implementasi. Tidak ada klaim bahwa ekspor PDF/XLSX atau backup per periode sudah berfungsi pada Supabase sampai implementasi dan pengujian integrasi selesai.
