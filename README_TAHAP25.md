# BeeSmart Tahap 25 — Penguatan Autentikasi Supabase

## Isi pekerjaan
- UI asli hasil flatten Apps Script dipertahankan.
- `beesmart-supabase.js` diperkuat: konfigurasi schema `beesmart`, Supabase Auth, lookup profil terpisah melalui `auth_user_id` dan `auth_user_id_ortu`, validasi status siswa, dan pemulihan sesi.
- `beesmart-auth-bridge.js` membentuk cache profil legacy untuk navigasi UI tanpa menyimpan password atau access token di `ehs_user_session`.
- `index.html` memuat dua skrip dengan query versi `v=25` untuk mengurangi risiko cache lama.
- Tidak ada SQL perubahan data, tidak ada pembuatan akun, tidak ada penghapusan tabel/data, dan tidak ada perubahan RLS.

## Konvensi login
Username dicoba melalui alias akun yang sudah diprovisikan:
- `siswa.<username>@login.beesmart.app`
- `ortu.<username>@login.beesmart.app`
- `wali.<username>@login.beesmart.app`
Password dikirim apa adanya ke Supabase Auth.

## Kolom profil yang dipakai
`id, auth_user_id, auth_user_id_ortu, username, username_ortu, nama, role, nisn, status_siswa, tanggal_mulai_pantau`.
Pastikan nama kolom ini cocok dengan schema proyek. Bila ada kolom berbeda, hentikan uji login dan sesuaikan berdasarkan hasil pemeriksaan schema, jangan menebak.

## Batasan tahap ini
Tahap 25 mengaktifkan dan mengeraskan autentikasi. Ia tidak berarti semua menu telah terhubung: endpoint `google.script.run` selain login masih akan menampilkan pesan belum dimigrasikan sampai adapter fitur dibuat pada tahap berikutnya. Jangan mengganti situs produksi sebelum uji login berhasil.

## Pengujian wajib sebelum dipasang
1. Gunakan branch/URL uji, bukan mengganti situs aktif.
2. Login satu akun siswa yang sudah ada; pastikan role `Siswa`, nama, dan NISN benar.
3. Login akun orang tua yang sudah ada; pastikan role `Orang Tua` dan NISN anak benar.
4. Login akun wali kelas; pastikan navigasi ke tampilan wali kelas.
5. Refresh halaman; sesi harus pulih tanpa login ulang.
6. Logout; sesi Supabase dan cache profil legacy harus terhapus.
7. Coba password salah; tidak boleh membuat cache sesi.
8. Periksa Console/Network untuk error RLS atau kolom tidak ditemukan.

## Keamanan
- Hanya publishable/anon key berada di browser.
- `service_role` tidak digunakan.
- RLS tetap aktif.
- `ehs_user_session` hanya cache tampilan, bukan bukti otorisasi.
- Jangan menaruh password atau token rahasia dalam laporan/screenshot.
