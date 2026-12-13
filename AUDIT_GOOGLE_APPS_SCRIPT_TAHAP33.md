# Audit Google Apps Script — Tahap 33

Tanggal: 13 Desember 2026. Basis pemeriksaan: file HTML yang dipaketkan (`index.html`, `JavaScript.html`, `WaliKelas.html`, `Siswa.html`, `OrangTua.html`, `DasborPublik.html`), adapter Supabase, modul Auth, modul baca siswa/wali/publik, serta sumber Apps Script Tahap 13.

## Endpoint laporan yang kini memiliki handler Supabase

| Endpoint | Implementasi | Catatan cakupan |
|---|---|---|
| `exportMonitoringBackupExcel(token, periodId)` | XLSX browser dari Supabase | `periodId` mengisolasi tabel aktivitas; tanpa ID mengambil seluruh data. Sheet profil menyertakan siswa nonaktif/alumni. |
| `generateSedekahRekapExcel(monthStr)` | XLSX browser | Menjumlahkan semua baris sedekah per NISN dan bulan; tidak melakukan deduplikasi siswa-bulan. |
| `generateSedekahRekapPDF(monthStr)` | PDF jsPDF | Isi dan total sama dengan rekap Excel. |
| `generateLaporanKelasExcel()` | XLSX browser | Semua profil siswa ber-NISN tetap ditampilkan, termasuk yang belum memiliki catatan. |
| `generateLaporanKelasPDF()` | PDF jsPDF | Ringkasan seluruh siswa dan indikator habit/aktivitas. |
| `generateRaporSiswaPDF(nisn, nama, sessionToken)` | PDF jsPDF | NISN diverifikasi terhadap direktori siswa yang dapat dibaca wali kelas; token lama tidak dipakai sebagai otorisasi. |
| `generateRaporSemuaSiswaPDF(sessionToken)` | PDF jsPDF | Semua profil siswa ber-NISN; halaman dipisahkan per siswa. |

## Endpoint non-laporan yang terdeteksi di halaman

- `loginUser`: kompatibilitas lama diarahkan ke `BeeSmartAuth.login`; alur utama halaman sudah memakai Supabase Auth langsung.
- `getSiswaDashboardScoreSummary`: handler Supabase ditambahkan melalui `BeeSmartStudentRead.getDashboard()`.
- `getOrangTuaDashboardData`: belum dimigrasikan. Belum ada modul baca orang tua khusus di paket ini; jangan mengganti dengan query generik karena relasi akun orang tua ke anak dan RLS harus dipastikan.
- `getSiswaAnalyticsTables`: belum dimigrasikan. Kontrak tabel analitik (termasuk rata-rata kelas) belum disediakan oleh modul baca siswa saat ini.
- `resetAllMonitoringData`: tidak dimigrasikan dan tetap dikunci. Jangan mengaktifkan reset berbasis backup browser; RPC reset harus memverifikasi receipt backup server yang benar-benar dapat dibuktikan.

## Catatan keamanan dan akurasi

1. Seluruh handler ekspor memerlukan sesi Supabase dan role wali/admin/guru. Akses data tetap dibatasi RLS.
2. Data siswa di laporan dibangun dari profil ber-role siswa dengan NISN, bukan hanya `status_siswa = Aktif`; siswa tanpa aktivitas tetap mendapat baris laporan.
3. Setoran sedekah dihitung per catatan; tidak ada aturan deduplikasi siswa-bulan yang dapat menghapus setoran terpisah.
4. Filter periode menggunakan `period_id` bila tersedia; fallback rentang tanggal hanya digunakan untuk baris tanpa `period_id`.
5. XLSX memakai SheetJS yang sudah dimuat oleh halaman. PDF memuat jsPDF secara dinamis dari CDN; jika CDN tidak dapat diakses, ekspor PDF akan gagal dengan pesan eksplisit dan tidak mengubah database.
6. Backup dihasilkan dan diunduh pada browser; belum ada upload ke Supabase Storage atau pencatatan receipt backup server. Karena itu reset tetap terkunci.
7. Pengujian lokal hanya mencakup sintaks, bukan transaksi live, hasil RLS, validasi isi file pada aplikasi pembaca, atau kesesuaian angka terhadap seluruh data produksi.

## Kesimpulan

Tujuh endpoint laporan sudah memiliki implementasi adapter, tetapi tahap ini belum siap produksi sebelum uji integrasi dengan tiga role, pemeriksaan jumlah baris dan total, serta validasi file hasil ekspor dilakukan pada proyek Supabase sekolah. Tiga endpoint sisa di atas masih memerlukan migrasi terpisah.
