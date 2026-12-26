# BeeSmart — Audit dan Perbaikan Cache Tahap 72

## Perubahan pada paket ini
- `sw.js` dinaikkan ke cache `beesmart-network-first-v72`.
- Aset aplikasi same-origin (HTML, JS, CSS, JSON, manifest, gambar, dan font) menggunakan strategi network-first.
- Fetch memakai `cache: 'no-store'` agar tidak mengambil salinan lama dari HTTP cache browser.
- Cache lama dengan awalan `beesmart-` dibersihkan saat service worker baru aktif; cache aplikasi lain pada origin yang sama tidak disentuh.
- Cache tetap menjadi fallback ketika perangkat offline.
- Request non-GET, lintas origin, dan endpoint dinamis tidak diintervensi.

## Mengapa diperlukan
Versi sebelumnya memakai cache-first untuk aset selain navigasi dan ikon. Ketika URL script tetap memakai query versi yang sama, browser dapat terus menerima JavaScript lama dari Cache Storage walaupun deployment baru sudah tersedia. Perubahan cache name saja belum cukup jika strategi fetch tetap cache-first.

## Batas verifikasi
Perbaikan ini mengatasi jalur cache service worker. Paket ini tidak membuktikan deployment Vercel, hak akses Supabase/RLS, atau RPC SQL berhasil. Simpan habit, tema, dan pengelolaan siswa tetap harus diuji pada preview deployment dan proyek Supabase yang benar.

## Langkah penerapan aman
1. Cadangkan branch dan deployment yang sedang berjalan.
2. Terapkan isi ZIP ini pada branch uji `tahap-25-auth` melalui commit terpisah.
3. Deploy preview Vercel.
4. Buka DevTools/Application/Service Workers dan pastikan worker `sw.js` aktif serta cache `beesmart-network-first-v72` terbentuk.
5. Uji ulang warna, simpan habit, dan direktori siswa. Periksa Console dan Network bila gagal.
6. Jangan jalankan reset data atau SQL destruktif sebagai bagian dari pengujian cache.
