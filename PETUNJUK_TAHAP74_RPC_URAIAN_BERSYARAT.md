# BeeSmart Tahap 74 — RPC dan uraian bersyarat

## Perubahan
- Menambahkan endpoint RPC baru `admin_create_habit_config_v2` dan `admin_update_habit_config_v2` agar tidak bergantung pada overload lama `admin_update_habit_config` yang menimbulkan konflik schema cache.
- Menyimpan `trigger_condition` sesuai jawaban pemicu yang dipilih pada editor habit.
- Editor menyediakan pilihan jawaban pemicu; default otomatis memilih opsi berlabel “Tidak” bila tersedia.
- Pada formulir siswa, uraian tampil hanya saat jawaban terpilih cocok dengan pemicu. Mengubah jawaban menjauh dari pemicu menyembunyikan dan mengosongkan uraian.
- Menambahkan lapisan kontras lintas halaman untuk tema terang/gelap dan menaikkan versi modul utama.

## Urutan penerapan
1. Cadangkan branch `tahap-25-auth` terlebih dahulu.
2. Jalankan satu kali SQL `BeeSmart_Tahap74_RPC_Uraian_Bersyarat.sql` di Supabase SQL Editor. SQL ini membuat fungsi v2 baru; tidak menghapus data dan tidak mengganti fungsi RPC lama.
3. Unggah seluruh isi folder `bee.smart-tahap-25-auth` ke branch `tahap-25-auth`.
4. Deploy Vercel Preview. Buka dengan tab privat/refresh penuh.
5. Uji edit konfigurasi satu habit yang sudah ada, pilih “Tidak” sebagai pemicu, simpan, lalu periksa tampilan formulir siswa.

## Batas verifikasi
Paket ini diperiksa secara statis. Belum ada koneksi langsung ke proyek Supabase/Vercel untuk menguji hak akses, skema aktual, atau perilaku browser live. SQL mengasumsikan kolom `beesmart.habit_config.trigger_condition` sudah tersedia sebagaimana dirujuk oleh kode pembaca yang ada di paket. Jika kolom tersebut belum ada, hentikan dan periksa migrasi skema sebelum menjalankan SQL.
