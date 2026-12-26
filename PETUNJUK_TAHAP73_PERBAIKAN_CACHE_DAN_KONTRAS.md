# BeeSmart Tahap 73 — penyegaran kode dan kontras editor habit

## Yang diubah
1. Versi URL enam modul JavaScript di `index.html` dinaikkan ke `v=73` agar browser meminta berkas baru, bukan salinan lama.
2. `sw.js` memakai strategi network-first untuk HTML/CSS/JS/aset statis, dengan fallback cache hanya saat offline. Endpoint API/RPC tidak di-cache. Cache lama berawalan `beesmart-` dibersihkan saat aktivasi.
3. Editor konfigurasi habit Admin diberi aturan kontras eksplisit: permukaan putih, teks hijau gelap, input putih dengan teks gelap, placeholder terbaca, tombol simpan hijau dengan teks putih. Ukuran input pada HP minimal 16px.
4. Adapter RPC dalam paket tetap memakai empat parameter `p_habit_id`, `p_label`, `p_options`, `p_has_reason`, sesuai migrasi `BeeSmart_Migrasi_Mode_Uraian_Habit.sql`. Tidak ada perubahan logika habit, skor, streak, atau data.

## Penerapan
- Unggah isi folder `bee.smart-tahap-25-auth` ke branch `tahap-25-auth` dan deploy Preview terlebih dahulu.
- Pastikan deployment Preview memakai commit terbaru. Buka ulang halaman setelah deployment selesai.
- Uji editor habit: buka Edit habit, ubah label atau opsi, simpan, lalu muat ulang daftar untuk memastikan perubahan tersimpan.
- Jika masih muncul pesan yang meminta tiga parameter `p_habit_id, p_has_reason, p_label`, berarti JavaScript aktif masih bukan modul `beesmart-gas-compat.js` versi paket ini atau domain Preview tidak memakai commit tersebut. Jangan mengulang migrasi SQL secara membabi buta.

## Batas verifikasi
Paket diperiksa secara lokal untuk sintaks JavaScript dan integritas ZIP. Belum ada akses langsung ke proyek Supabase/Vercel untuk membuktikan hasil deployment live. Perubahan ini tidak mengklaim RPC telah diuji pada database produksi.
