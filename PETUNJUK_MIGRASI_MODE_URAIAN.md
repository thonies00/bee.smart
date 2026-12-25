# Migrasi mode jawaban uraian

1. Deploy seluruh isi ZIP ke branch uji coba yang benar.
2. Jalankan `BeeSmart_Migrasi_Mode_Uraian_Habit.sql` satu kali di Supabase SQL Editor.
3. Migrasi mengganti RPC tambah/edit habit menjadi versi 4 parameter (parameter keempat `p_has_reason`) dan memuat ulang schema PostgREST.
4. Nilai `has_reason` yang didukung: `false`, `optional`, `required`. Nilai historis `true`, `1`, `ya` tetap dianggap aktif dan dibaca sebagai `required` oleh aplikasi.
5. Migrasi tidak mengubah tabel entri habit, jawaban siswa, skor historis, maupun streak. Kolom `trigger_condition` tidak disentuh.
6. Setelah deploy, bersihkan cache/service worker dan uji Tambah/Edit Habit dengan data uji.

## Perilaku uraian
- Tidak digunakan: tidak ada kolom uraian.
- Opsional: kolom uraian tampil sesuai `trigger_condition`, boleh kosong.
- Wajib: kolom uraian tampil sesuai `trigger_condition`, wajib diisi ketika tampil.
- Uraian tidak memengaruhi skor atau streak.
