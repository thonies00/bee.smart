# BeeSmart Tahap 44 — Periode, Backup/Reset, dan PWA

## Perubahan
1. Perbaikan RPC pembuatan periode: penghapusan baseline streak memakai `WHERE true`, sehingga tidak lagi mengirim DELETE tanpa klausa WHERE.
2. Riwayat periode memiliki filter **Semua periode / Periode aktif / Arsip-nonaktif**. Periode selesai tetap dapat diekspor satu per satu.
3. Tombol cetak rapor seluruh siswa PDF, rekap sekolah PDF, dan rekap sekolah Excel tersedia pada menu Periode Admin dan pusat laporan Admin.
4. Backup reset dibuat sebagai XLSX, diunduh ke perangkat, lalu salinannya diunggah ke bucket privat `beesmart-backups`. Aplikasi menghitung SHA-256 dan server memeriksa keberadaan objek serta ukuran file sebelum mengeluarkan receipt.
5. Reset dibuka hanya setelah receipt server tersedia dan periode aktif sudah diakhiri. Pilihan **Pertahankan arsip** menyimpan seluruh data periode lama; pilihan **Hapus arsip** menghapus riwayat aktivitas/periode lama. Data master, akun, konfigurasi habit, dan pengaturan aplikasi tidak disentuh.
6. PWA ditambahkan melalui `manifest.webmanifest`, `service-worker.js`, dan ikon fallback 192/512. Ketika logo khusus dimuat dari pengaturan Admin, tautan manifest dan Apple touch icon diperbarui memakai URL logo tersebut.

## Urutan penerapan
1. Buat backup database biasa sebelum migrasi apa pun.
2. Jalankan seluruh isi `TAHAP44_BACKUP_VERIFIED_RESET_AND_PERIOD_FIX.sql` di Supabase SQL Editor sebagai project owner.
3. Pastikan query verifikasi paling bawah menampilkan bucket `beesmart-backups` dan tiga fungsi dengan `authenticated_can_execute = true`.
4. Deploy seluruh isi folder `bee.smart-tahap-25-auth` ke Vercel (jangan hanya mengganti `index.html`). Pastikan `manifest.webmanifest`, `service-worker.js`, `pwa-icon-192.png`, dan `pwa-icon-512.png` berada di root domain.
5. Uji sebagai Admin: buat periode setelah periode aktif diakhiri, filter riwayat, ekspor arsip, cetak PDF/XLSX, ekspor backup, lalu pastikan reset baru aktif setelah unggahan privat dan receipt berhasil.
6. Uji mode **Pertahankan arsip** terlebih dahulu pada lingkungan salinan/staging. Uji **Hapus arsip** hanya setelah file backup dapat dibuka dan diverifikasi secara manual.
7. Uji instalasi PWA dari HTTPS pada Android. Setelah logo Admin diganti, muat ulang aplikasi dan periksa ikon instalasi; beberapa launcher menyimpan cache ikon lama sampai aplikasi dihapus dan dipasang ulang.

## Batas verifikasi
- Pemeriksaan sintaks JavaScript dan integritas ZIP dilakukan lokal.
- Migrasi SQL belum dijalankan ke proyek Supabase sekolah dari lingkungan ini.
- Tidak ada akses transaksi produksi untuk memastikan kebijakan Storage/RLS, PDF, Excel, reset, atau pemasangan PWA berjalan pada domain live. Jangan menjalankan reset produksi sebelum langkah uji di atas lulus.

## Identitas Logo dan Ikon PWA (Pembaruan v13)
- `beesmart-logo.png` adalah logo bawaan resmi dengan latar transparan untuk header dan halaman login.
- `pwa-icon-192.png` dan `pwa-icon-512.png` menggunakan logo resmi pada latar hijau gelap, dengan ruang aman untuk ikon maskable Android.
- `favicon-32.png` dan `favicon-64.png` digunakan sebagai favicon browser.
- Manifest statis dan endpoint `/api/manifest` memakai ikon bawaan tersebut jika Admin belum mengunggah logo khusus.
- Saat Admin mengganti logo, mekanisme sinkronisasi ikon PWA yang sudah ada tetap digunakan.
- Service worker dinaikkan ke cache `beesmart-shell-v2` agar aset ikon baru tidak tertahan cache versi sebelumnya.

Untuk memperbarui GitHub, unggah seluruh isi paket v13. Tidak ada migrasi SQL tambahan khusus penggantian logo ini.

