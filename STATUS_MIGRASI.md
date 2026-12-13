# Status Migrasi BeeSmart

## Tahap yang telah tersedia dalam paket
- Tahap 25: Supabase Auth dan pemetaan profil.
- Tahap 27: adapter data operasional tambahan (jurnal, tanggapan orang tua, catatan wali, presensi, puasa, validasi orang tua, notifikasi streak).
- Tahap 28: adapter grafik historis harian, mingguan, bulanan.
- Dashboard siswa, wali kelas, dan publik menggunakan modul baca Supabase pada paket ini.

## Belum dimigrasikan / belum layak diaktifkan
- Ekspor laporan PDF/Excel dan backup periode.
- Reset periode dan pengarsipan historis melalui prosedur Supabase yang aman.
- Sebagian menu pengaturan dan operasi administrasi lama.
- Uji transaksi nyata, uji browser tiga role, serta pemeriksaan constraint unik database.

## Catatan keamanan
- Jangan menaruh `service_role` key di browser.
- Jangan menonaktifkan RLS.
- Jangan menjalankan reset/perubahan massal sebelum ekspor dan backup tervalidasi.
- Tahap ini bukan pernyataan siap produksi.
