# BeeSmart Tahap 75 — audit dan perbaikan inti Admin

## Temuan akar masalah
`BeeSmartGasCompat.call` sebelumnya menunjuk langsung ke `callBackend(method,args)`, padahal UI hasil migrasi memanggil `.call(method, payload)` dengan payload objek/scalar/array. `callBackend` membaca `args[0]`, sehingga payload tidak sampai sebagai argumen pertama. Ini menyebabkan parameter RPC seperti `p_options` hilang dari request dan berpotensi merusak operasi admin lain yang memakai adapter.

## Perbaikan
- Tambahkan wrapper publik yang membungkus satu payload menjadi `[payload]`.
- Pertahankan `google.script.run` yang memang mengirim daftar argumen.
- Pertahankan bulk import sebagai satu payload array (`[rows]`).
- Batasi perubahan CSS tambahan pada editor admin; hapus lapisan kontras global Tahap 74 yang menyasar halaman siswa, orang tua, wali kelas, dan publik.
- Naikkan versi aset dan cache agar berkas baru dimuat.
- Migrasi RPC habit memakai helper otorisasi `public.is_beesmart_admin()` yang didefinisikan pada migrasi Tahap 45.
- Migrasi memperbarui hanya kondisi validasi alasan pada fungsi `save_daily_habits` melalui definisi fungsi aktif, menambahkan mode `required` tanpa menulis ulang aturan streak atau bagian lain.

## Cakupan menu Admin yang diaudit secara statis
- Daftar kelas dan manajemen kelas: pembacaan/CRUD tabel `classes` melalui klien Supabase.
- Manajemen siswa: `getAdminStudentDirectory`, `getAdminClassOptions`, tambah/edit/pindah/nonaktif/aktif kembali, dan impor massal melalui adapter.
- Manajemen guru: RPC `admin_daftar_guru`, `admin_simpan_guru`, `admin_atur_penugasan_guru`, dan `admin_impor_guru_massal`.
- Manajemen akun: Edge Function `beesmart-admin-accounts`.
- Tema dan identitas: metode adapter untuk pengaturan tema/logo/PWA.
- Periode pemantauan: metode adapter untuk daftar, buat/akhiri periode, ekspor dan backup.
- Konfigurasi habit: daftar, tambah, ubah, aktif/nonaktif, impor/ekspor.
- Laporan sekolah: metode adapter untuk rapor dan rekap PDF/Excel.

## Batas verifikasi
Audit ini bersifat statis terhadap paket sumber. Belum ada akses langsung ke project Supabase/Vercel untuk memverifikasi keberadaan RPC, Edge Function, RLS, secrets, atau hasil deployment. Karena itu, tidak ada klaim bahwa seluruh menu telah lulus uji runtime. Tidak ada file read-model siswa/guru/publik yang diubah, tidak ada data yang dihapus, dan tidak ada fungsi streak yang ditulis ulang.
