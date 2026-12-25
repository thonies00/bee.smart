# Catatan QA — BeeSmart paket uji coba

| Area | Hasil |
|---|---|
| JavaScript eksternal | Lulus `node --check` |
| `index.html` inline JS | 11 blok lulus |
| `Siswa.html` inline JS | 1 blok lulus |
| `WaliKelas.html` inline JS | 1 blok lulus |
| Konflik merge | Tidak ditemukan |
| SQL migration | Pemeriksaan statis; belum dieksekusi PostgreSQL |
| Supabase live | Belum diuji |

Pemeriksaan semantik:
- `save_daily_habits` masih menghitung kelengkapan dari jawaban tidak kosong, bukan nilai.
- Semua habit aktif tetap diwajibkan.
- Opsi gender-spesifik mengesampingkan opsi umum dengan label yang sama.
- Reset test RPC memeriksa `public.is_admin()` dan pilihan `keep`/`delete`.
- Penghapusan dilakukan dari tabel aktivitas anak sebelum `monitoring_periods` untuk mematuhi foreign key RESTRICT.
- Profil, akun, kelas, keanggotaan kelas, penugasan guru, `habit_config`, dan `app_settings` tidak dihapus.
