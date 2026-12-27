# BeeSmart Tahap 78E — Perapian Manajemen Akun

## Perubahan
1. Menambahkan jarak vertikal konsisten antara pengantar, kartu ringkasan, panel pencarian/filter, status pemuatan, dan daftar akun.
2. Kartu ringkasan menggunakan grid responsif dengan jarak antar-kartu yang eksplisit.
3. Kartu akun memiliki jarak konsisten; elemen tidak lagi menempel pada panel filter atau kartu tetangga.
4. Profil `contoh.siswa` tidak lagi dikecualikan dari Manajemen Akun, daftar siswa Akun Keluarga, atau pencarian profil Edge Function.
5. Ringkasan menampilkan jumlah profil yang terbaca, bukan jumlah profil uji yang dikecualikan.

## Dampak
- Profil contoh sekarang diperlakukan seperti profil siswa lain selama role dan statusnya memenuhi syarat.
- Tidak ada data yang dihapus atau diubah.
- Tidak ada perubahan pada SMART-7, login keluarga, relasi keluarga, atau kebijakan RLS.

## Penerapan
Unggah seluruh proyek ke branch `tahap-25-auth` dan deploy ulang Edge Function `beesmart-admin-accounts` dari folder dalam paket. Tunggu Vercel selesai, lalu lakukan Refresh aplikasi.

## Pemeriksaan lokal
- 21 blok JavaScript inline: lulus `node --check`.
- Edge Function TypeScript: lulus `tsc --noEmit` dengan deklarasi stub Deno/Supabase.
- Belum dilakukan pengujian deployment atau database nyata.
