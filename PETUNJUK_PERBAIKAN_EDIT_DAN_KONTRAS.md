# BeeSmart — Perbaikan tombol Edit/Simpan dan kontras

## Temuan akar masalah
- Renderer daftar habit menyisipkan `JSON.stringify(id)` (string berpetik ganda) ke atribut HTML `onclick` yang juga memakai petik ganda. Ini menghasilkan atribut HTML terpotong seperti `onclick="editAdminHabit("HABIT_1")"`, sehingga klik Edit/Nonaktifkan/Hapus tidak memanggil fungsi.
- Formulir manajemen siswa menggunakan jalur `google.script.run` kompatibilitas. Jalur ini diganti dengan pemanggilan Promise langsung ke `BeeSmartGasCompat.call`, sehingga kegagalan ditampilkan pada area status dan tidak diam.
- Simpan habit kini menampilkan status proses/berhasil/gagal di halaman, bukan hanya alert.

## Perubahan
1. Atribut tombol habit memakai literal JavaScript yang di-escape dengan aman.
2. Edit, aktif/nonaktif, dan hapus habit memanggil handler dengan ID yang utuh.
3. Simpan siswa menggunakan adapter Supabase langsung, validasi gender, dan menampilkan status.
4. Simpan habit mempertahankan editor bila gagal dan menampilkan penyebab pada area status.
5. Lapisan kontras tambahan diterapkan pada tampilan utama semua peran; kartu terang di tema gelap memakai teks gelap, dan teks muted pada kartu terang tidak lagi pucat.
6. Baris opsi jawaban habit memakai permukaan terang dan teks gelap agar dapat diedit dengan jelas.

## Batas verifikasi
Pemeriksaan sintaks dan struktur HTML dilakukan secara lokal. Koneksi live ke proyek Supabase/Vercel tidak tersedia dari sesi ini, sehingga hasil RPC, hak akses, dan kontras visual aktual pada semua perangkat tetap perlu diverifikasi setelah deploy. Jika RPC SQL belum dipasang, sekarang kegagalannya akan terlihat pada status formulir, bukan diam.
