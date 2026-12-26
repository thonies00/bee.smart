# BeeSmart Tahap 76 — Perbaikan Edit Identitas Siswa

## Perubahan
- Saat mode edit identitas, dropdown kelas disembunyikan dan atribut `required` dinonaktifkan.
- Saat formulir direset/kembali ke mode tambah, dropdown kelas ditampilkan dan `required` diaktifkan kembali.
- Tidak ada perubahan SQL, RPC, tabel, data, atau modul siswa/wali kelas/publik.

## Alasan
Browser melakukan validasi native terhadap dropdown kelas yang tersembunyi tetapi masih `required`. Validasi tersebut menghentikan submit sebelum `saveAdminStudent()` berjalan.

## Penerapan
Ganti isi proyek pada branch `tahap-25-auth` dengan isi ZIP ini, lalu deploy Preview Vercel. Uji edit identitas satu siswa dan pastikan perubahan tetap tampil setelah direktori dimuat ulang.
