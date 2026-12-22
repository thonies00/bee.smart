# BeeSmart — dukungan login username Admin (candidate)

## Perubahan pada paket ini
- Login username kini juga mencoba alias internal `admin.<username>@login.beesmart.app`.
- Dashboard Wali Kelas mengizinkan profil dengan role yang mengandung `admin` atau `wali`.
- Versi cache dua modul terkait dinaikkan agar browser mengambil berkas terbaru.
- Role yang disarankan untuk profil Admin adalah **`Admin Wali`**. Nama ini sengaja mengandung `wali` agar pemeriksaan database/RPC lama yang menggunakan `public.is_wali_kelas()` tetap mengenali Admin tanpa mengubah definisi fungsi database yang belum tersedia di paket sumber. UI tetap mengarahkan akun ke dashboard Wali Kelas, sehingga semua menu Wali Kelas yang sudah ada dapat dipakai.

## Hal yang belum dilakukan dan prasyarat penting
- Paket ini **belum membuat akun Supabase Auth** dan tidak membuat username/password.
- Profil Admin harus dibuat/ditautkan ke satu `auth.users.id` yang benar-benar ada. Jangan memasukkan password ke tabel `profiles`, jangan menaruh service_role key di browser, dan jangan membuat UUID secara manual.
- Username Admin harus unik di `beesmart.profiles.username`; username setiap Wali Kelas juga wajib unik.
- Alias Auth untuk Admin harus persis `admin.<username-lowercase>@login.beesmart.app`.
- Akses Admin ke semua data tetap bergantung pada RLS/RPC yang ada. Role `Admin Wali` kompatibel dengan pemeriksaan lama yang memakai `is_wali_kelas()` hanya jika fungsi tersebut memang menguji role yang mengandung kata `wali`. Periksa definisi aktual sebelum aktivasi.
- Tidak ada SQL database yang diubah oleh paket ini karena definisi `public.is_wali_kelas()` dan kebijakan RLS produksi tidak tersedia dalam berkas sumber. Jangan menganggap Admin sudah memperoleh akses lintas seluruh data sebelum pengujian login dan menu berhasil.

## Pemeriksaan sebelum sosialisasi
1. Pastikan akun Auth Admin sudah dibuat dengan alias di atas dan sudah memiliki password yang diketahui Admin.
2. Tautkan `auth_user_id` profil Admin ke UUID akun Auth tersebut.
3. Pastikan profil memiliki `role='Admin Wali'`, `username` unik, `status_siswa` tidak relevan/kosong.
4. Uji login Admin, dashboard Wali Kelas, daftar siswa, grafik/rata-rata, sedekah, presensi, puasa, validasi, jurnal/catatan, periode, dan ekspor. Uji satu akun Wali Kelas lama setelahnya.
5. Jika salah satu RPC menolak Admin, hentikan aktivasi fitur itu dan audit definisi fungsi/RLS terlebih dahulu. Jangan melonggarkan RLS secara umum.

## Status
Candidate patch frontend, belum diuji terhadap proyek Supabase produksi. Tidak boleh disebut siap produksi sampai akun Auth ditautkan dan pengujian di atas berhasil.
