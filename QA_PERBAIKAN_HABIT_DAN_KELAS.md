# QA Perbaikan Menu Habit dan Kelas

- JavaScript eksternal: lulus sintaks.
- Inline JavaScript index.html, Siswa.html, WaliKelas.html: lulus sintaks.
- Adapter memuat endpoint `getAdminHabitConfig` dan RPC untuk tambah, ubah nama, simpan opsi gender, serta aktif/nonaktif.
- Pembacaan konfigurasi diarahkan ke schema `beesmart`.
- Kenaikan kelas memakai RPC `public.admin_pindah_kelas_siswa(uuid,uuid)` yang ditemukan pada ekspor database.
- SQL belum dieksekusi PostgreSQL; tidak ada koneksi database live selama pembuatan paket.
- Import JSON membuat habit baru satu per satu; tidak ada perubahan jika ID sudah ada.
- Hapus habit adalah nonaktifkan, bukan DELETE fisik.
