# BeeSmart Tahap 37 — Akurasi Dashboard dan Diagnostik Login

## Temuan dari hasil SQL pengguna

RPC `beesmart_public_dashboard` telah mengembalikan `totalSiswa: 29`, daftar skor 29 siswa, daftar streak 29 siswa, dan daftar belum lengkap 29 siswa. `sudahMengisi: 0` dan `belumMengisi: 29` sesuai dengan data tanggal acuan pada hasil tersebut. `totalSedekah: 0` memang benar menurut konfirmasi pengguna.

Namun hasil CSV menunjukkan kolom hasil RPC bernama `hasil_dashboard_publik`, berisi JSON sebagai string. Modul sebelumnya membaca `data.status` langsung. Perbedaan bentuk ini menyebabkan dashboard gagal memetakan data meskipun 29 siswa sudah tersedia.

## Perubahan Tahap 37

1. `beesmart-public-read.js` menormalisasi respons RPC langsung, JSON string, array satu baris, dan wrapper `hasil_dashboard_publik`.
2. Nilai kartu publik divalidasi dan dibatasi agar `belumMengisi = totalSiswa - sudahMengisi`.
3. Ditambahkan RPC `public.beesmart_public_dashboard_charts()` untuk grafik agregat harian (30 hari), mingguan (12 minggu), bulanan (maksimal 6 bulan), dan distribusi pilihan habit.
4. Grafik kelas menggunakan seluruh profil siswa aktif ber-NISN sebagai denominator. Siswa tanpa pengisian mendapat skor 0 pada tanggal tersebut.
5. `beesmart-supabase.js` kini menerima email langsung jika kolom login diisi alamat email, selain username. Pesan kegagalan login diarahkan ke pemeriksaan pemetaan akun, bukan klaim akun tidak aktif.
6. Teks daftar belum lengkap tidak lagi menampilkan `undefined hari` bila RPC tidak mengirim `missedDaysOverall`.
7. `TAHAP37_DIAGNOSTIK_AKUN_AUTH.sql` memeriksa jumlah profil, relasi `auth.users`, alias email, akun orang tua, dan duplikasi username/NISN. Query read-only.

## Langkah pemasangan

1. Jalankan `TAHAP37_GRAFIK_PUBLIK_AKURAT.sql` pada SQL Editor proyek Supabase yang sama dengan URL dalam `beesmart-supabase.js`.
2. Jalankan `TAHAP37_DIAGNOSTIK_AKUN_AUTH.sql` dan simpan hasilnya. Jangan mengirim password, access token, atau service role key.
3. Unggah seluruh isi ZIP Tahap 37 ke branch GitHub Pages `tahap-25-auth`, timpa file yang sama.
4. Uji dashboard publik dengan hard refresh.
5. Uji login dengan satu akun siswa, satu akun orang tua, dan satu akun wali. Jika gagal, cocokkan alias Auth dan relasi profil menggunakan hasil diagnostik. Jangan membuat ulang akun sebelum hasil tersebut diperiksa.

## Keamanan dan batas pengujian

- SQL grafik hanya mengembalikan agregat, bukan nama/NISN.
- SQL diagnostik membaca `auth.users`; jalankan hanya di SQL Editor Supabase sebagai administrator proyek. Hasilnya mengandung identitas akun, jadi samarkan sebelum dibagikan.
- Tidak ada data siswa, password, atau akun yang diubah oleh paket ini.
- Rekap sedekah tetap 0 sebagaimana dikonfirmasi pengguna; tidak dibuat angka buatan.
- Login belum dapat dijamin berhasil dari sisi kode saja karena hasil SQL pemetaan `auth.users` belum tersedia. Diagnostik ini menentukan apakah masalahnya alias email, akun Auth yang belum dibuat, atau profil yang belum tertaut.
- SQL belum dieksekusi pada proyek produksi oleh asisten. Uji sintaks lokal tidak menggantikan pengujian SQL live.
