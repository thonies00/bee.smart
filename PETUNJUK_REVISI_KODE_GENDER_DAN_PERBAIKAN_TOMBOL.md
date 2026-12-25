# BeeSmart — Perbaikan kontrol dan kode gender opsi habit

## Perbaikan yang dilakukan
1. Halaman Tema & Identitas tidak lagi menyisakan tulisan "Memuat halaman…" di atas panel. Placeholder dibersihkan sebelum panel dipindahkan ke area modul.
2. Saat modul Tema dibuka, pengaturan mode, warna, dan URL logo dimuat kembali dari `getAppSettings`.
3. Penyebab utama tombol Edit/gender dan kontrol inline tidak berjalan adalah deklarasi `let adminHabitEditingOptions` yang ganda pada blok JavaScript. Deklarasi ganda ini membuat seluruh blok script gagal diparse. Deklarasi duplikat dihapus; semua JavaScript eksternal dan inline sekarang lulus pemeriksaan sintaks.
4. Versi cache adapter dinaikkan ke `v55`.
5. Editor habit sekarang menggunakan satu daftar jawaban terpadu. Setiap baris berisi teks jawaban dan skor.
6. Awalan `P:` berarti opsi khusus PUTRI; `L:` berarti opsi khusus PUTRA; tanpa awalan berarti UMUM.
7. Data tersimpan tetap dinormalisasi menjadi kelompok `UMUM`, `PUTRA`, `PUTRI` di database agar siswa hanya melihat opsi yang sesuai gender.
8. Impor XLSX menerima format baru berbasis kode P:/L: dan tetap menerima format lama yang memiliki kolom Kelompok Gender.
9. Template XLSX kini memberi contoh lima pilihan untuk satu habit, termasuk opsi umum dan opsi khusus gender. Sheet Petunjuk menjelaskan satu baris = satu pilihan.
10. Ekspor XLSX dan JSON tersedia; XLSX menggunakan format kode P:/L: dan memiliki sheet Petunjuk.

## Contoh format
| ID Habit | Nama Habit | Jawaban | Skor | Aktif |
|---|---|---|---:|---|
| H_SHALAT | Shalat | Ya | 10 | YA |
| H_SHALAT | Shalat | Tidak | 0 | YA |
| H_SHALAT | Shalat | Telat | 5 | YA |
| H_SHALAT | Shalat | P: Tidak karena haid | 10 | YA |
| H_SHALAT | Shalat | L: Opsi khusus putra | 8 | YA |

Tanpa kode berarti umum. `P:` hanya putri. `L:` hanya putra. Semua siswa tetap wajib menjawab habit aktif. Skor tidak memengaruhi streak.

## Penerapan
Deploy seluruh isi ZIP ke branch uji coba. Tidak ada SQL tambahan untuk format P:/L: karena kode dipetakan di aplikasi menjadi JSON gender yang sudah dipakai skema database. Pastikan RPC `admin_update_habit_config` dari migrasi atomik sebelumnya sudah tersedia jika ingin mengedit habit.
