# BeeSmart — Penyempurnaan lanjutan

## Perubahan
1. Edit konfigurasi habit kini memakai satu RPC atomik `admin_update_habit_config`, sehingga perubahan nama dan opsi gender disimpan dalam satu transaksi database.
2. Ekspor habit menghasilkan JSON dan XLSX. XLSX memiliki sheet `Data Habit` dan `Petunjuk`.
3. Impor habit menerima XLSX dari template atau JSON hasil ekspor BeeSmart. Validasi memeriksa kelompok gender, label, skor (termasuk menolak skor kosong), status aktif, dan duplikasi label dalam kelompok yang sama.
4. Impor hanya menambahkan ID habit baru; ID yang sudah ada dilewati, tidak ditimpa.
5. Kenaikan kelas memuat seluruh keanggotaan aktif secara bertahap (halaman 500 baris), menghindari batas default hasil query. Laporan akhir menampilkan jumlah berhasil dan daftar ID siswa yang gagal.
6. Hapus habit tetap berupa nonaktifkan (soft-delete) untuk menjaga riwayat. Tidak ada penghapusan fisik.

## SQL tambahan
Jalankan file `BeeSmart_Migrasi_Update_Habit_Atomik.sql` satu kali di Supabase SQL Editor. File ini hanya menambahkan/memperbarui RPC edit habit atomik dan grant-nya. Tidak perlu menjalankan ulang migrasi gender sebelumnya jika migrasi itu sudah berhasil diterapkan.

## Catatan operasional
- Kenaikan kelas masih memanggil RPC per siswa. Jika sebagian pemanggilan gagal, siswa lain yang berhasil tidak dibatalkan; daftar kegagalan ditampilkan. Ini bukan transaksi massal tunggal.
- Impor habit bersifat tambah-saja dan tidak mengubah konfigurasi ID yang telah ada.
- Aturan streak tidak berubah: streak didasarkan pada kelengkapan jawaban wajib, bukan skor.
- Perbedaan opsi UMUM/PUTRA/PUTRI hanya memengaruhi pilihan yang terlihat; semua siswa tetap wajib menjawab habit aktif.

## Pemeriksaan
- Seluruh JavaScript eksternal dan blok inline `index.html`, `Siswa.html`, dan `WaliKelas.html` lulus `node --check`.
- Pemeriksaan ini bersifat statis. Belum ada koneksi ke Supabase live atau deployment Vercel live dalam proses ini.
