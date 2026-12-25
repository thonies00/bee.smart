# BeeSmart — Perbaikan Menu Konfigurasi Habit dan Manajemen Kelas

## Perubahan pada kode
1. Menu Konfigurasi Habit kini menggunakan daftar seluruh habit sebagai tampilan utama, bukan langsung menampilkan formulir tambah dan JSON.
2. Menyediakan tindakan Tambah, Edit, Nonaktifkan/Aktifkan, Hapus (soft-delete), Impor JSON, dan Ekspor JSON.
3. Daftar habit diambil melalui endpoint `getAdminHabitConfig` pada adapter Supabase, membaca tabel `beesmart.habit_config`.
4. Editor mengatur ID, nama, dan opsi jawaban UMUM/PUTRA/PUTRI beserta skor masing-masing.
5. Opsi bernilai 0 tetap merupakan jawaban terisi; aturan streak tetap berdasarkan kelengkapan jawaban.
6. Menu Manajemen Kelas menambahkan tindakan Naikkan Kelas untuk memindahkan semua siswa aktif dari satu kelas ke kelas tujuan menggunakan RPC `admin_pindah_kelas_siswa` yang sudah ada.

## Batasan yang harus diketahui
- Tombol Hapus saat ini merupakan soft-delete (menonaktifkan habit) agar data historis tetap dapat dibaca. Belum ada penghapusan fisik.
- Impor/ekspor konfigurasi habit saat ini menggunakan JSON, bukan XLSX.
- Editor ini belum menampilkan semua atribut konfigurasi lama seperti `has_reason` dan `trigger_condition`; keduanya tetap dipertahankan pada data yang sudah ada, tetapi belum dapat diedit melalui layar ini.
- Kenaikan kelas dilakukan melalui pemanggilan RPC per siswa. Jika ada kegagalan di tengah proses, sebagian siswa dapat sudah berpindah; hasil sukses/gagal ditampilkan setelah proses.
- Fitur dashboard publik lintas kelas, pemisahan ranking putra-putri, rata-rata kelas, grafik, dan penghapusan kartu perhatian belum termasuk dalam pembaruan khusus ini.

## Pemeriksaan
- Seluruh file JavaScript eksternal: lulus `node --check`.
- Semua blok JavaScript inline pada `index.html`, `Siswa.html`, dan `WaliKelas.html`: lulus `node --check`.
- SQL migration: hanya diperiksa secara statis; belum dieksekusi pada database Supabase.
- Belum ada pengujian end-to-end pada deployment atau database live.

## Penerapan
1. Buat branch uji coba dan simpan salinan kode/database sesuai kebutuhan.
2. Jalankan `BeeSmart_Migrasi_Gender_Opsi_Habit_Terpadu.sql` satu kali di Supabase SQL Editor.
3. Deploy isi folder kode dari ZIP.
4. Login sebagai Admin, buka Konfigurasi Habit, lalu muat ulang daftar.
5. Uji tambah/edit/nonaktifkan satu habit uji terlebih dahulu.
6. Uji kenaikan kelas pada beberapa akun uji sebelum memindahkan seluruh kelas.
