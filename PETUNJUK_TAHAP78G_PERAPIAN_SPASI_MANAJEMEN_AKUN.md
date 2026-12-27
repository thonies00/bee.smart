# BeeSmart Tahap 78G — Perbaikan Jarak Manajemen Akun

## Fokus perubahan
Memperbaiki jarak visual pada halaman Akun Siswa/Guru/Admin:
- Memisahkan panel pengantar, empat kartu ringkasan, panel pencarian/filter, status, dan daftar kartu akun dengan jarak vertikal konsisten.
- Memberi jarak horizontal/vertikal nyata antar empat kartu ringkasan.
- Memberi jarak antar kolom pencarian, filter kelas, dan status akun.
- Menyamakan radius dan bayangan kartu agar batas tiap komponen terbaca jelas.
- Layout responsif: ringkasan menjadi dua kolom pada layar lebih sempit; filter menjadi satu kolom.

Perubahan menggunakan selector CSS spesifik pada modul Manajemen Akun untuk menghindari benturan dengan aturan grid global dashboard. Tidak mengubah data, fungsi login, Edge Function, SQL, filter Akun Keluarga, maupun SMART-7.

## Penerapan
Unggah seluruh isi ZIP ke branch `tahap-25-auth`, tunggu Vercel selesai, lalu Refresh aplikasi. Tidak perlu deploy Edge Function dan tidak perlu menjalankan SQL.

## Pemeriksaan lokal
21 blok JavaScript inline lulus `node --check`. CSS perlu diverifikasi secara visual setelah deployment karena hasil akhir dipengaruhi ukuran jendela dan CSS yang dimuat browser.
