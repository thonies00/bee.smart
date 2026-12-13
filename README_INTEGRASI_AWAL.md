# BeeSmart — Paket Integrasi Dasar (Tahap 46 + Supabase)

## Isi paket
- Seluruh sumber aplikasi Tahap 25 dipertahankan sebagai basis fitur.
- `index.html` dan `beesmart-teacher-read.js` diambil dari Tahap 46 untuk mempertahankan perbaikan dashboard wali kelas.
- `beesmart-supabase.js` diarahkan ke proyek Supabase BeeSmart `wiujktbztjiupyqqtqr` dengan schema `beesmart`.
- Browser hanya memakai Publishable Key. Jangan menambahkan `service_role`/secret key.

## Penting
Paket ini adalah basis integrasi dan konfigurasi proyek yang benar, BUKAN klaim bahwa seluruh 125 fungsi Apps Script sudah dipindahkan. Sejumlah menu pada sumber Tahap 25 masih memanggil `google.script.run` dan memerlukan implementasi RPC/adapter Supabase sebelum cutover penuh.

## Pemasangan awal
1. Cadangkan repositori GitHub dan deployment yang sedang berjalan.
2. Unggah isi folder ini ke branch kerja, jangan langsung menimpa branch produksi.
3. Jangan jalankan reset data atau SQL destruktif.
4. Setelah deployment preview, uji login siswa/wali kelas, direktori wali kelas, dashboard, dan simpan habit.
5. Menu lain belum boleh dianggap siap produksi sampai pemanggilan Apps Script yang tersisa sudah diganti dan diuji.

## Keamanan
Publishable Key boleh berada di frontend. Keamanan data tetap bergantung pada RLS dan validasi RPC. Jangan pernah menaruh Secret/service_role key di browser.
