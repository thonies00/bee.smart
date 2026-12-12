# BeeSmart — Tahap 17: Persiapan UI Asli untuk Migrasi Supabase

## Isi paket
- `index.html`: halaman Index.html asli dengan include Apps Script diratakan menjadi satu HTML agar dapat disajikan sebagai berkas statis.
- Berkas HTML komponen asli dan aset maskot disertakan untuk audit/perbandingan.

## Status penting
Paket ini **belum merupakan aplikasi migrasi siap produksi**. UI dan markup asli dipertahankan, tetapi pemanggilan `google.script.run` masih bergantung pada Apps Script sehingga fitur data/login belum berfungsi di hosting statis. Jangan mengganti situs GitHub Pages yang sedang dipakai dengan paket ini dulu.

## Temuan teknis yang sudah diverifikasi
1. `Index.html` memuat `DasborPublik`, `Siswa`, `WaliKelas`, `OrangTua`, `Login`, dan `JavaScript` melalui `include()`.
2. `loginUser(username,password)` lama membaca sheet `USERS`, lalu membuat token sesi Apps Script. Supabase tidak boleh menerima password plaintext dari tabel profil; login baru harus memakai Supabase Auth.
3. RPC penyimpanan habit yang tersedia adalah `public.save_daily_habits(p_tanggal date, p_habits jsonb, p_reasons jsonb default '{}'::jsonb)`. Pemanggilan harus menuju schema `public` dengan urutan parameter tersebut, bukan `beesmart.save_daily_habits`.
4. Migrasi awal menyatakan password plaintext memang tidak diimpor ke `beesmart.profiles`. Akun Auth yang sudah dibuat harus dipakai, bukan dibuat ulang.
5. `google.script.run` muncul di seluruh modul utama; diperlukan adapter kompatibilitas dan implementasi backend per kelompok fitur sebelum UI ini dipasang ke GitHub Pages.

## Urutan implementasi aman berikutnya
A. Adapter autentikasi Supabase Auth dan pemetaan username/role ke email akun yang sudah ada.
B. Adapter fungsi baca konfigurasi + dashboard siswa + penyimpanan habit (RPC).
C. Dashboard publik dan wali kelas.
D. Orang tua, jurnal, validasi, sedekah, puasa, presensi.
E. Ekspor, arsip, reset periode; wajib diuji dengan backup dan aturan retensi data.

Jangan menaruh `service_role` key di HTML/JavaScript. Browser hanya boleh memakai publishable/anon key; operasi istimewa harus melalui RPC/Edge Function yang tervalidasi.
