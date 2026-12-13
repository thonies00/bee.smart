# BeeSmart — Tahap 17: Persiapan UI Asli untuk Migrasi Supabase

## Isi paket
- `index.html`: halaman Index.html asli dengan include Apps Script diratakan menjadi satu HTML agar dapat disajikan sebagai berkas statis.
- Berkas HTML komponen asli dan aset maskot disertakan untuk audit/perbandingan.

## Status penting
Paket ini **belum merupakan aplikasi migrasi siap produksi**. UI dan markup asli dipertahankan, tetapi pemanggilan `google.script.run` masih bergantung pada Apps Script sehingga fitur data/login belum berfungsi di hosting statis. Jangan mengganti situs GitHub Pages yang sedang dipakai dengan paket ini dulu.

## Temuan teknis yang sudah diverifikasi
1. `Index.html` memuat `DasborPublik`, `Siswa`, `WaliKelas`, `OrangTua`, `Login`, dan `JavaScript` melalui `include()`.
2. `loginUser(username,password)` lama membaca sheet `USERS`, lalu membuat token sesi Apps Script. Supabase tidak boleh menerima password plaintext dari tabel profil; login baru harus memakai Supabase Auth.
3. RPC penyimpanan habit yang tersedia adalah `public.save_daily_habits(p_tanggal date, p_habits jsonb, p_reasons jsonb default '{}'::jsonb)`. Pemanggilan harus menuju schema `public` dengan urutan parameter tersebut, bukan `beesmart.save_daily_habits`.
4. Migrasi awal menyatakan password plaintext memang tidak diimpor ke `beesmart.profiles`. Akun Auth yang sudah dibuat harus dipakai, bukan dibuat ulang.
5. `google.script.run` muncul di seluruh modul utama; diperlukan adapter kompatibilitas dan implementasi backend per kelompok fitur sebelum UI ini dipasang ke GitHub Pages.

## Urutan implementasi aman berikutnya
A. Adapter autentikasi Supabase Auth dan pemetaan username/role ke email akun yang sudah ada.
B. Adapter fungsi baca konfigurasi + dashboard siswa + penyimpanan habit (RPC).
C. Dashboard publik dan wali kelas.
D. Orang tua, jurnal, validasi, sedekah, puasa, presensi.
E. Ekspor, arsip, reset periode; wajib diuji dengan backup dan aturan retensi data.

Jangan menaruh `service_role` key di HTML/JavaScript. Browser hanya boleh memakai publishable/anon key; operasi istimewa harus melalui RPC/Edge Function yang tervalidasi.

## Tahap 27 — Adapter data operasional tambahan

Perubahan pada tahap ini:
- Adapter Supabase untuk `saveSiswaJournal`, `saveParentJournalResponse`, `saveTeacherNote`, `saveBatchPresensi`, `saveBatchPuasa`, `updatePuasaStatus`, `saveParentValidation`, dan `clearStreakNotif`.
- Jurnal siswa diperbarui per pasangan siswa + tanggal aktif tanpa menimpa kolom jurnal lain.
- Tanggapan orang tua hanya memperbarui kolom tanggapan pada jurnal anak yang terhubung ke akun orang tua.
- Presensi dan puasa diperbarui berdasarkan periode + siswa + tanggal (serta jenis puasa), sehingga pengiriman ulang tidak menambah baris ganda pada pasangan yang sama.
- Validasi orang tua menggunakan pasangan periode + siswa + tanggal; status validasi dikembalikan terpisah dari status keberhasilan API.
- Perbaikan pemanggilan objek Supabase pada adapter dan perhitungan akhir bulan untuk pencatatan sedekah.

### Langkah database wajib sebelum mengaktifkan Tahap 27
1. Buka Supabase SQL Editor.
2. Jalankan seluruh isi `TAHAP27_RLS_JOURNAL_NOTIF.sql`.
3. Pastikan query selesai tanpa error.

SQL tersebut memberi izin terbatas berbasis kolom untuk siswa mengubah bagian jurnal miliknya dan orang tua mengubah kolom tanggapan saja. Pembersihan notifikasi streak dilakukan melalui RPC yang memeriksa kepemilikan siswa/wali kelas; bukan membuka UPDATE langsung pada tabel `streak_status`.

### Batas verifikasi
Pemeriksaan pada paket ini mencakup pemeriksaan sintaks JavaScript dan pencocokan struktur/payload terhadap sumber Apps Script serta skema Supabase yang tersedia. Belum dilakukan uji transaksi langsung pada proyek Supabase atau pengujian akun siswa/orang tua/wali kelas di browser. Karena itu paket ini belum boleh dianggap rilis produksi sampai SQL Tahap 27 dijalankan dan skenario tiap role diuji.

## Tahap 28 — Grafik historis lintas peran

- `getAdvancedChartData(timeframe, habitId, nisnFilter, namaFilter)` kini membaca `habit_entries`, `habit_config`, `profiles`, dan periode aktif dari Supabase.
- Mendukung grafik `HARIAN`, `MINGGUAN`, dan `BULANAN`, baik skor keseluruhan maupun satu habit.
- Filter siswa digunakan untuk grafik siswa, orang tua, dan wali kelas; grafik kelas membagi skor dengan jumlah siswa aktif.
- Grafik dibatasi pada periode aktif dan tanggal sampai hari ini WIB.
- Tidak mengubah data dan tidak memerlukan SQL tambahan.

### Batas verifikasi Tahap 28
Pemeriksaan sintaks JavaScript berhasil. Rumus agregasi diselaraskan dengan `getAdvancedChartData` Apps Script asli (skor label, skala habit, rata-rata per siswa, dan pengelompokan waktu). Belum dilakukan uji visual langsung di browser atau uji query dengan akun nyata. Karena itu, verifikasi hasil grafik tetap harus dilakukan pada tiga jenis akun sebelum rilis.


## Tahap 29 — ekspor dan reset riwayat periode
1. Buka Supabase SQL Editor pada proyek BeeSmart.
2. Jalankan seluruh isi `TAHAP29_EKSPOR_RESET_PERIODE.sql` satu kali.
3. Pastikan `beesmart-gas-compat.js` terbaru dan `WaliKelas.html` dari paket yang sama terunggah.
4. Login sebagai wali kelas, buka menu **Periode & Reset**, lalu uji **Akhiri Periode** (jika ada periode aktif).
5. Ekspor seluruh laporan XLSX. Periksa sheet dan pastikan file benar-benar tersimpan di perangkat.
6. Reset hanya dilakukan setelah file diverifikasi. Reset mempertahankan data master siswa, konfigurasi habit, dan pengaturan aplikasi.

Catatan: SQL/RPC Tahap 29 belum diuji langsung pada database produksi. Jangan jalankan reset produksi sebelum uji ekspor dan reset pada salinan/staging berhasil.

### Tahap 30 — Perbaikan ketepatan ekspor
Ekspor seluruh riwayat kini tetap menyertakan siswa nonaktif/alumni dan memakai pagination dengan tie-breaker `id`. Hal ini mencegah hilangnya riwayat siswa lama dari laporan sebelum reset. Pemeriksaan JavaScript dilakukan secara statis; uji database produksi tetap diperlukan.


## Tahap 31 — Direktori seluruh siswa
- Dashboard wali kelas tidak lagi membuang profil siswa hanya karena `status_siswa` bukan Aktif.
- Profil siswa aktif dan nonaktif/alumni ditampilkan; status profil disertakan sebagai `statusSiswa`.
- Fallback pembacaan `profiles` memakai pagination 1.000 baris dan pengurutan stabil nama + NISN.
- Jalankan `TAHAP31_DIREKTORI_SEMUA_SISWA.sql` di Supabase SQL Editor untuk memperbarui RPC direktori agar tidak hanya mengembalikan siswa aktif.
- SQL menampilkan diagnostik jumlah siswa aktif, nonaktif, dan total profil yang memiliki NISN serta nama.


## Tahap 33 — Ekspor laporan dan audit GAS

Pembaruan ini menambahkan handler Supabase untuk backup XLSX seluruh/periode, rekap sedekah XLSX/PDF, laporan kelas XLSX/PDF, dan rapor karakter PDF per siswa/seluruh siswa. Data siswa ber-NISN termasuk nonaktif/alumni tetap dicantumkan. XLSX memakai SheetJS; PDF memakai jsPDF CDN yang dimuat saat diperlukan.

Periksa `AUDIT_GOOGLE_APPS_SCRIPT_TAHAP33.md` dan `STATUS_MIGRASI.md` untuk daftar endpoint yang masih belum dimigrasikan. Reset legacy tetap dikunci karena backup browser belum memiliki receipt server yang diverifikasi RPC.


## Tahap 34
Endpoint `getOrangTuaDashboardData` dan `getSiswaAnalyticsTables` kini ditangani Supabase. `resetAllMonitoringData` sengaja diblokir oleh adapter agar tidak menjalankan reset lama melalui Google Apps Script. Pastikan berkas `beesmart-student-read.js`, `beesmart-gas-compat.js`, dan `index.html` diunggah bersama karena versi query string aset sudah dinaikkan. Jangan mengaktifkan reset sampai receipt ekspor server telah diuji.

## Tahap 35 — pembaruan penting

1. Grafik kelas menggunakan pagination untuk mencegah pemotongan hasil pada batas default Supabase.
2. Denominator grafik kelas mencakup seluruh profil siswa ber-NISN, termasuk status nonaktif/alumni.
3. Reset riwayat dikunci pada adapter dan perlu menjalankan `TAHAP35_KUNCI_RESET_DAN_PAGINATION_GRAFIK.sql` di Supabase SQL Editor. SQL hanya mencabut hak eksekusi RPC reset lama; tidak menghapus data.
4. Jangan mengaktifkan reset sebelum backup benar-benar disimpan dan diverifikasi di sisi server.
