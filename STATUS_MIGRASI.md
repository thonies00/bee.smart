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


## Tahap 33 — Laporan Supabase dan audit pemanggilan GAS

### Implementasi adapter yang ditambahkan
- `exportMonitoringBackupExcel(token, periodId)`: workbook XLSX dibuat di browser dari data Supabase; jika `periodId` diisi, tabel aktivitas difilter ke periode tersebut. Sheet tetap memiliki header meskipun tidak ada baris pada tabel. Daftar profil siswa menyertakan siswa aktif/nonaktif/alumni yang memiliki NISN.
- `generateSedekahRekapExcel(monthStr)` dan `generateSedekahRekapPDF(monthStr)`: rekap per siswa dengan menjumlahkan semua baris setoran yang tercatat pada bulan tersebut; tidak menggabungkan/menimpa catatan yang berbeda.
- `generateLaporanKelasExcel()` dan `generateLaporanKelasPDF()`: daftar seluruh profil siswa ber-NISN, termasuk yang tidak memiliki aktivitas (nilai nol), beserta ringkasan habit, streak, sedekah, puasa, dan presensi.
- `generateRaporSiswaPDF(nisn, ...)` dan `generateRaporSemuaSiswaPDF(...)`: rapor berbasis periode aktif; rapor seluruh siswa memisahkan halaman per siswa dan tidak membuang siswa tanpa aktivitas.
- `getSiswaDashboardScoreSummary()` memakai modul baca siswa Supabase; `loginUser()` diarahkan ke jembatan Auth Supabase untuk kompatibilitas halaman lama.
- Ekspor XLSX memakai SheetJS yang sudah dimuat pada halaman; PDF memakai jsPDF yang dimuat saat diperlukan.
- Tombol reset legacy tetap dikunci setelah backup browser karena ekspor lokal belum menghasilkan bukti backup server yang dapat diverifikasi oleh RPC reset. Jangan membuka reset sebelum mekanisme receipt/validasi backup disatukan.

### Audit sisa `google.script.run`
Dari 36 nama fungsi Apps Script yang terdeteksi dipanggil oleh halaman, tujuh endpoint laporan kini memiliki handler. `loginUser` dan `getSiswaDashboardScoreSummary` juga sudah diarahkan ke Supabase. Tiga endpoint masih belum dimigrasikan: `getOrangTuaDashboardData`, `getSiswaAnalyticsTables`, dan `resetAllMonitoringData`. `resetAllMonitoringData` sengaja tidak diaktifkan karena berpotensi menghapus data; reset aman yang tersedia adalah jalur RPC `resetMonitoringPeriodHistory` dengan prasyarat ekspor terdaftar. `getOrangTuaDashboardData` memerlukan implementasi pembacaan relasi orang tua-anak yang diverifikasi RLS; `getSiswaAnalyticsTables` memerlukan kontrak data analitik yang sama dengan UI.

### Validasi lokal Tahap 33
- `node --check beesmart-gas-compat.js`: lulus.
- Semua inline script pada `index.html`, `JavaScript.html`, `WaliKelas.html`, `Siswa.html`, `OrangTua.html`, dan `DasborPublik.html`: lulus pemeriksaan sintaks.
- ZIP: lulus `zip -T`.
- Belum diuji terhadap transaksi nyata Supabase, pembukaan file di Excel/Adobe Reader, ataupun hak akses RLS akun sekolah. Tahap ini belum dinyatakan siap produksi.


## Tahap 34 — dashboard orang tua, analitik siswa, dan penguncian reset legacy
- [x] `getOrangTuaDashboardData` diarahkan ke Supabase dengan verifikasi role orang tua, relasi `isParent`, dan NISN anak yang sama dengan profil Auth.
- [x] Kalender 30 hari, ringkasan status habit, validasi, jurnal, narasi habit, dan catatan wali kelas dibaca dari tabel Supabase.
- [x] `getSiswaAnalyticsTables` diarahkan ke Supabase; hanya siswa pemilik data yang dapat membaca analitik.
- [x] Grafik harian/mingguan/bulanan menghitung tanggal tanpa pengisian sebagai nol; distribusi jawaban habit memakai hari yang seluruh habit aktifnya lengkap.
- [x] Perbaikan kolom periode modul siswa dari `start_date` menjadi `tanggal_mulai` sesuai skema tabel `beesmart.monitoring_periods`.
- [x] `resetAllMonitoringData` ditangkap adapter dan ditolak secara eksplisit; pemanggilan legacy tidak diteruskan ke Google Apps Script dan tidak menghapus data.
- [ ] Uji live akun siswa dan orang tua, termasuk RLS dan kecocokan jumlah/isi data dengan database produksi.
- [ ] Reset tetap hanya boleh melalui RPC Supabase dengan receipt backup terverifikasi.

Validasi lokal Tahap 34: `node --check` pada adapter dan modul siswa; pemeriksaan inline script HTML; integritas ZIP. Validasi lokal bukan pengganti uji transaksi Supabase.

## Tahap 35 — pagination grafik dan penguncian reset database

- `getAdvancedChartData` kini membaca `habit_config`, `habit_entries`, dan profil siswa dengan pagination stabil melalui helper `allRows`, bukan query tunggal yang dapat terpotong pada batas hasil Supabase.
- Denominator grafik kelas memakai semua profil ber-role siswa yang memiliki NISN, termasuk nonaktif/alumni, agar konsisten dengan direktori dan laporan. Tanggal tanpa entri tetap bernilai nol.
- `resetMonitoringPeriodHistory` ditolak oleh adapter. Token yang diregistrasikan browser belum membuktikan file backup tersimpan utuh di server.
- Ditambahkan `TAHAP35_KUNCI_RESET_DAN_PAGINATION_GRAFIK.sql` untuk mencabut hak EXECUTE `authenticated` pada RPC reset lama. SQL ini tidak menghapus atau mengubah data aplikasi.
- Reset baru dapat dibuka setelah backup diunggah ke Supabase Storage/server, ukuran/hash/metadata diverifikasi server-side, dan RPC memvalidasi receipt tersebut.

### Batas pengujian
Pemeriksaan lokal mencakup sintaks JavaScript dan integritas ZIP. Belum dilakukan uji transaksi live, RLS produksi, pembandingan jumlah siswa aktual, atau pembukaan hasil XLSX/PDF pada aplikasi pembaca.


## Tahap 43 — tema kontras global, PWA viewport, dan laporan sekolah
- [x] Tema terang global diselaraskan ke palet Admin BeeSmart: putih, mint, emerald, dan hijau tua; teks utility terang dipetakan ke warna tinta kontras, termasuk teks kuning/amber menjadi cokelat tua agar terbaca pada permukaan putih.
- [x] Workspace Admin dengan kartu/panel terang pada mode gelap memaksa teks isi menjadi hijau gelap agar tidak terjadi teks mint pucat di atas kartu putih.
- [x] Header dan footer memakai kaca transparan dengan blur, tint keluarga hijau, dan tanpa garis tepi tegas.
- [x] Viewport menambahkan `viewport-fit=cover`, `100dvh`, safe-area padding, dan penyesuaian mode standalone agar area konten mengikuti tinggi perangkat.
- [x] Bagian 03 Admin kini memiliki tombol cetak rapor seluruh siswa (PDF), rekap capaian sekolah (PDF), dan rekap sekolah (XLSX), terbatas untuk Admin dan memakai periode aktif.
- [x] Rapor gabungan dibuat satu halaman per siswa; capaian rata-rata dan per habit dihitung terhadap seluruh hari kalender dalam periode aktif, termasuk hari tanpa pengisian sebagai 0. Siswa tanpa aktivitas tetap dicantumkan.
- [x] Profil uji `contoh.siswa` dikecualikan dari dataset laporan agar tidak tercetak sebagai siswa sungguhan.
- [x] Tombol Ekspor pada arsip periode dipaksa tetap satu baris.
- [ ] Uji unduhan PDF/XLSX pada browser HP dan laptop, periksa seluruh halaman rapor, dan cocokkan angka dengan data Supabase produksi.
- [ ] Uji mode terang/gelap pada semua role dan perangkat yang dipasang sebagai PWA/standalone.

Validasi lokal Tahap 43: pemeriksaan sintaks adapter dan seluruh inline script HTML, serta integritas ZIP. Tidak ada uji transaksi live Supabase atau rendering browser produksi pada tahap ini.

## Tahap 44 — backup terverifikasi, periode, reset, dan PWA
- [x] Perbaikan fungsi pembuatan periode agar penghapusan baseline streak memiliki klausa `WHERE` eksplisit.
- [x] Filter riwayat periode: semua, aktif, dan arsip/nonaktif; ekspor periode selesai tetap tersedia.
- [x] Tombol cetak rapor seluruh siswa PDF, rekap sekolah PDF, dan rekap Excel ditampilkan di menu Periode Admin.
- [x] Jalur reset baru memakai unggahan XLSX ke bucket Storage privat, metadata ukuran, checksum SHA-256, receipt server, serta syarat tidak ada periode aktif.
- [x] Opsi pertahankan arsip atau hapus arsip; data master, akun, konfigurasi habit, dan pengaturan aplikasi tidak disentuh.
- [x] Manifest PWA same-origin (`api/manifest.js`), service worker, ikon fallback 192/512, serta ikon PNG dinamis dari logo Admin yang disimpan ke `app_settings`.
- [ ] Jalankan `TAHAP44_BACKUP_VERIFIED_RESET_AND_PERIOD_FIX.sql` di Supabase produksi.
- [ ] Uji pembuatan periode, filter arsip, cetak PDF/XLSX, unggah backup privat, reset mode pertahankan, dan reset mode hapus pada staging.
- [ ] Uji instalasi PWA Android dan verifikasi ikon setelah mengganti logo sekolah.

Validasi lokal: `node --check` adapter/service worker, pemeriksaan sintaks seluruh inline script `index.html`, dan integritas ZIP. Belum ada uji transaksi Supabase produksi maupun pengujian browser/installer live.

### Pembaruan Tahap 44 — Logo Resmi PWA (v13)
- Logo resmi yang diberikan Admin digunakan sebagai logo bawaan pada header dan halaman login (`beesmart-logo.png`, transparan).
- Ikon PWA 192×192 dan 512×512 dibuat dari logo yang sama dengan latar hijau gelap dan area aman untuk maskable.
- Favicon 32×32 dan 64×64 ditambahkan.
- Manifest statis dan endpoint manifest menggunakan aset ikon resmi sebagai fallback.
- Service worker cache dinaikkan ke `beesmart-shell-v2`.
- Mekanisme unggah logo Admin tetap dipertahankan untuk mengganti identitas logo dan ikon PWA.
- Validasi lokal: JavaScript service worker dan endpoint manifest lolos `node --check`; manifest lolos validasi JSON; dimensi aset ikon diverifikasi. Pengujian deployment dan instalasi pada perangkat produksi tetap diperlukan.

## Tahap 45 — PWA, otorisasi Admin, dan filter periode kelas

- Manifest PWA menggunakan endpoint same-origin dengan ikon PNG dinamis dari pengaturan Admin.
- Endpoint ikon PWA menyajikan PNG unggahan Admin dan fallback ke logo resmi BeeSmart.
- Service worker tidak lagi menggagalkan instalasi jika satu aset cache gagal; manifest dan ikon dinamis selalu diambil dari jaringan.
- Tombol Instal muncul ketika browser mengirim `beforeinstallprompt`.
- Otorisasi RPC backup, reset, buat periode, dan akhiri periode menggunakan pemeriksaan khusus Admin berdasarkan profil Auth.
- Dashboard pemantauan Admin memiliki dropdown periode; data tabel dan grafik mengikuti periode terpilih dan tetap dibatasi pada kelas yang dipilih.
- Role `Admin` dan `Administrator` dinormalisasi untuk pemeriksaan akses antarmuka.
- Pemeriksaan lokal: sintaks JavaScript inline/eksternal dan struktur manifest. Pengujian Supabase/Vercel produksi tetap diperlukan setelah deployment.
