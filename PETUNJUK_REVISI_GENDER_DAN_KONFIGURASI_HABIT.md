# Revisi BeeSmart: Jenis Kelamin Siswa dan Konfigurasi Habit

## Perbaikan Manajemen Siswa
- Form tambah/edit siswa kini memiliki pilihan Jenis Kelamin wajib: PUTRA atau PUTRI.
- Direktori siswa menampilkan jenis kelamin.
- Filter direktori menambahkan pilihan Semua, Putra, Putri, dan Belum diatur.
- Template impor siswa diperbarui dengan kolom Jenis Kelamin dan sheet Petunjuk.
- Impor memvalidasi PUTRA/PUTRI dan mengirim nilai gender ke RPC `admin_impor_siswa_massal_v2`.
- Edit siswa mengirim `gender` ke RPC `admin_edit_siswa_v2`.
- Profil yang belum memiliki gender tidak diberi nilai otomatis; Admin harus melengkapinya melalui Edit.

## Perbaikan Konfigurasi Habit
- Cache-busting adapter dinaikkan dari v53 ke v54 agar Vercel/browser tidak memakai adapter lama yang memunculkan pesan endpoint belum dimigrasikan.
- Duplikasi cabang `getAdminHabitConfig` dihapus.
- Habit lama yang belum memiliki opsi gender dimuat sebagai opsi UMUM, agar tidak tampil kosong saat diedit.
- Editor opsi tidak lagi menggunakan JSON mentah. Admin memilih kelompok UMUM/PUTRA/PUTRI, lalu menambah, mengubah, atau menghapus baris jawaban dan skor.
- Template impor habit berupa XLSX dengan sheet `Data Habit` dan `Petunjuk`.
- Impor menerima satu baris per opsi jawaban, mengelompokkan berdasarkan ID habit, dan hanya menambahkan ID baru.
- Ekspor konfigurasi tetap tersedia dalam JSON.

## Aturan yang dipertahankan
- Semua siswa tetap wajib menjawab setiap habit aktif.
- Opsi gender hanya mengatur jawaban yang terlihat oleh siswa sesuai gender.
- Skor tidak memengaruhi streak. Streak ditentukan oleh kelengkapan jawaban, bukan skor.
- Jawaban bernilai 0 tetap dihitung sebagai jawaban yang sudah diisi.

## Penerapan
1. Deploy ZIP ini ke branch uji coba yang benar.
2. Pastikan file `index.html` dan `beesmart-gas-compat.js` sama-sama berasal dari ZIP ini.
3. Muat ulang aplikasi dengan bersihkan cache/service worker bila masih menampilkan versi lama.
4. Di Manajemen Siswa, edit profil dengan gender kosong dan lengkapi.
5. Unduh template impor siswa/habit dan periksa sheet Petunjuk sebelum mengimpor.
6. Uji perubahan pada data uji terlebih dahulu.
