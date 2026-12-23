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
- `getOrangTuaDashboardData`: dimigrasikan pada Tahap 34. Handler mensyaratkan role orang tua, flag `isParent`, dan NISN yang sama dengan profil Auth; data kalender, jurnal, validasi, dan catatan wali dibaca dari Supabase dengan RLS.
- `getSiswaAnalyticsTables`: dimigrasikan pada Tahap 34. Handler hanya mengizinkan siswa membaca NISN miliknya; grafik memasukkan tanggal tanpa pengisian sebagai nol dan breakdown habit dihitung dari hari yang seluruh habit-nya lengkap.
- `resetAllMonitoringData`: tetap sengaja dikunci. Pemanggilan legacy ditangkap adapter dan ditolak dengan pesan eksplisit; tidak diteruskan ke Google Apps Script dan tidak menghapus data. Gunakan RPC reset Supabase yang memerlukan receipt ekspor terverifikasi.

## Catatan keamanan dan akurasi

1. Seluruh handler ekspor memerlukan sesi Supabase dan role wali/admin/guru. Akses data tetap dibatasi RLS.
2. Data siswa di laporan dibangun dari profil ber-role siswa dengan NISN, bukan hanya `status_siswa = Aktif`; siswa tanpa aktivitas tetap mendapat baris laporan.
3. Setoran sedekah dihitung per catatan; tidak ada aturan deduplikasi siswa-bulan yang dapat menghapus setoran terpisah.
4. Filter periode menggunakan `period_id` bila tersedia; fallback rentang tanggal hanya digunakan untuk baris tanpa `period_id`.
5. XLSX memakai SheetJS yang sudah dimuat oleh halaman. PDF memuat jsPDF secara dinamis dari CDN; jika CDN tidak dapat diakses, ekspor PDF akan gagal dengan pesan eksplisit dan tidak mengubah database.
6. Backup dihasilkan dan diunduh pada browser; belum ada upload ke Supabase Storage atau pencatatan receipt backup server. Karena itu reset tetap terkunci.
7. Pengujian lokal hanya mencakup sintaks, bukan transaksi live, hasil RLS, validasi isi file pada aplikasi pembaca, atau kesesuaian angka terhadap seluruh data produksi.

## Tahap 34 — migrasi endpoint dashboard tersisa

- `getOrangTuaDashboardData` sekarang membaca dashboard anak melalui sesi Auth orang tua yang terhubung, bukan menerima NISN bebas. Kalender 30 hari, status habit, jurnal, validasi, catatan wali, dan narasi habit dibentuk dari data Supabase.
- `getSiswaAnalyticsTables` sekarang membaca habit milik siswa sendiri pada periode aktif, mengelompokkan harian/mingguan/bulanan, memasukkan tanggal kosong sebagai skor nol, dan membentuk distribusi jawaban per habit dari hari lengkap.
- Pembacaan periode pada modul siswa dibetulkan dari kolom yang tidak ada (`start_date`) ke kolom skema sebenarnya (`tanggal_mulai`).
- `resetAllMonitoringData` dimasukkan ke daftar endpoint yang ditangkap adapter, tetapi selalu ditolak dengan pesan aman agar pemanggilan lama tidak jatuh kembali ke GAS. Reset hanya boleh melalui RPC Supabase dengan bukti ekspor terverifikasi.

## Kesimpulan

Dua endpoint dashboard yang sebelumnya tertinggal kini memiliki handler Supabase. Satu endpoint destruktif lama sengaja tetap nonaktif dan dicegah agar tidak diteruskan ke Google Apps Script. Tahap 34 belum siap produksi sebelum uji akun siswa/orang tua, pemeriksaan RLS, dan pencocokan angka terhadap database aktual.
