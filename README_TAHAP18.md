# BeeSmart Tahap 18 — Adapter Login Supabase

## Tujuan
Tahap ini menghubungkan form login antarmuka BeeSmart asli ke Supabase Auth. Struktur UI dan menu tidak dibangun ulang.

## Isi paket
- `index.html`: UI asli hasil flatten include Apps Script, dengan login/logout dan pemulihan sesi diarahkan ke Supabase Auth.
- `beesmart-supabase.js`: bootstrap client Supabase dari fondasi Tahap 16; validasi placeholder kunci diperbaiki dan session dikembalikan.
- `beesmart-auth-bridge.js`: adapter yang mempertahankan bentuk objek sesi lama (`nama`, `role`, `nisn`, `sessionToken`).
- Komponen HTML asli dan aset maskot dari Tahap 17.

## Akun dan email alias
Login mencoba alias yang memang dipakai saat provisioning akun: `siswa.<username>@login.beesmart.app`, `ortu.<username>@login.beesmart.app`, dan `wali.<username>@login.beesmart.app`. Kata sandi tetap diverifikasi oleh Supabase Auth.

## Keamanan
- Hanya publishable/anon key di browser. Jangan pernah menaruh `service_role` atau secret key di file web.
- RLS harus tetap aktif. Jangan memberi akses tabel `profiles` kepada `anon` hanya untuk mengakali login.
- Resolusi profil menggunakan relasi `auth_user_id` / `auth_user_id_ortu` yang sudah dibuat saat provisioning.
- Jika login berhasil tetapi profil tidak terhubung, adapter sengaja menolak dan menampilkan pesan; tidak membuat profil baru.

## Batas Tahap 18
Ini baru migrasi autentikasi. Pemanggilan data lama lain seperti `getAppSettings`, `getSiswaDashboardData`, `getPublicDashboardFull`, `saveSiswaHabitLog`, laporan, wali kelas, orang tua, presensi, puasa, sedekah, dan reset periode belum semuanya dialihkan dari `google.script.run`. Karena itu paket ini **belum siap menggantikan aplikasi produksi**.

## Uji aman
1. Unggah paket ke repo uji terpisah atau branch baru; jangan timpa deployment Apps Script lama.
2. Buka GitHub Pages dan uji login untuk satu akun siswa, satu orang tua, dan wali kelas.
3. Periksa role dan nama yang tampil, refresh halaman untuk uji pemulihan sesi, lalu logout.
4. Jangan uji simpan habit atau reset periode dari paket ini sampai adapter data tahap berikutnya tersedia.

## Catatan konfigurasi
Project URL dan publishable key mengikuti konfigurasi proyek yang sudah digunakan pada Tahap 16. Jika publishable key proyek telah dirotasi, ganti hanya nilai `SUPABASE_ANON_KEY` pada `beesmart-supabase.js`.
