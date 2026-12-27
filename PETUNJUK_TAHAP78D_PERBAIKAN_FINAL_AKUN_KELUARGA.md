# BeeSmart Tahap 78D — Perbaikan Akun Keluarga dan Filter Akun

## Koreksi yang dikerjakan
1. Filter Akun Siswa/Guru/Admin ditata ulang dalam satu panel yang rapi dengan label di atas setiap kontrol: pencarian, kelas siswa, dan status akun.
2. Pencarian tetap menyaring nama, NISN, username, peran, dan kelas.
3. Filter kelas menangani siswa yang memiliki lebih dari satu label kelas.
4. Filter kelas mengambil nama kelas dari seluruh nilai kelas siswa, bukan hanya satu string gabungan.
5. Filter tidak ditampilkan pada halaman Akun Keluarga.
6. Dropdown anak pertama dan tambah anak menampilkan pesan yang jelas bila tidak ada siswa aktif yang belum terhubung.
7. Jika Edge Function menjawab `Aksi tidak dikenal`, halaman sekarang menjelaskan secara spesifik bahwa Edge Function yang aktif belum mengenali `family_list`, dan mengosongkan status dropdown agar tidak terus menampilkan `Memuat siswa...`.
8. Daftar profil dan relasi keluarga dibaca dengan paginasi 1.000 baris per permintaan agar tidak terpotong oleh batas maksimum hasil PostgREST.
9. Respons `family_list` mengembalikan diagnostik jumlah siswa aktif, akun keluarga, relasi, dan penempatan kelas.

## File penting
- `index.html`: UI dan pencarian/filter.
- `supabase/functions/beesmart-admin-accounts/index.ts`: aksi keluarga dan pembacaan data dengan paginasi.
- `BeeSmart_Tahap78C_Perbaikan_Akses_Direktori_Akun.sql`: SQL hak akses yang harus sudah diterapkan. Tidak ada SQL baru pada 78D.

## PENTING: pesan "Aksi tidak dikenal"
Kode sumber pada paket ini memiliki aksi `family_list`. Jika aplikasi masih menampilkan `Aksi tidak dikenal`, berarti Supabase sedang menjalankan versi Edge Function yang berbeda/lebih lama dari file dalam paket. Mengubah atau mengunggah `index.html` ke Vercel saja TIDAK memperbarui Edge Function.

Deploy ulang Edge Function ke proyek Supabase yang sama:
```bash
supabase functions deploy beesmart-admin-accounts --project-ref PROJECT_REF
```
Pastikan direktori yang dideploy adalah:
`supabase/functions/beesmart-admin-accounts/`
dan file di dalamnya adalah `index.ts` dari paket ini.

Setelah deployment:
1. Buka Supabase Dashboard > Edge Functions > beesmart-admin-accounts dan pastikan deployment terbaru berhasil.
2. Unggah/commit proyek ke branch `tahap-25-auth`, tunggu Vercel selesai.
3. Keluar dan login ulang sebagai Admin, lalu buka Manajemen Akun > Akun Keluarga.
4. Jika masih gagal, salin pesan lengkap pada panel merah. Jangan kirim API key, service role key, token, atau password.

## Uji yang harus lulus
- Akun Siswa: cari berdasarkan nama, NISN, username.
- Akun Siswa: pilih kelas tertentu dan pastikan daftar menyusut sesuai kelas.
- Akun Keluarga: daftar keluarga tampil tanpa error `Aksi tidak dikenal`.
- Dropdown Anak pertama dan Tambahkan anak berisi siswa aktif yang belum terhubung.
- Buat akun keluarga uji, kemudian pastikan login orang tua dan pemilihan anak bekerja.

## Batas pengujian
Pemeriksaan statis lokal dilakukan untuk JavaScript inline dan TypeScript Edge Function. Tidak ada deployment ke Supabase/Vercel atau pengujian langsung menggunakan sesi Auth produksi dari lingkungan ini. Tidak ada data siswa, relasi, akun, atau riwayat yang dihapus/diubah oleh pembuatan paket.
