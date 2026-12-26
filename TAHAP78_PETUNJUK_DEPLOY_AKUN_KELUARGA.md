# BeeSmart Tahap 78 — Integrasi Akun Keluarga

## Cakupan perubahan
- Login akun orang tua memprioritaskan `beesmart.parent_accounts` dan mengambil daftar anak melalui RPC `public.parent_get_my_children()`.
- Profil siswa, wali kelas, dan admin tetap memakai pemetaan `profiles.auth_user_id`.
- Pemetaan orang tua lama melalui `profiles.auth_user_id_ortu` tetap menjadi fallback.
- Dashboard orang tua, pergantian anak, grafik, tanggapan jurnal, dan validasi memakai NISN anak terpilih.
- Setiap akses anak pada dashboard/grafik/tindakan orang tua diverifikasi melalui `public.parent_can_access_student()`; kebijakan RLS tetap menjadi lapisan perlindungan data.
- Admin mendapat manajemen akun keluarga: buat akun, hubungkan/putuskan anak, aktif/nonaktifkan akun, dan reset kata sandi.
- Relasi anak diputus dengan menonaktifkan relasi; profil, akun, dan riwayat siswa tidak dihapus.
- Tombol Refresh desktop dan tombol kembali modul Admin dari revisi sebelumnya dipertahankan.
- Profil uji `contoh.siswa` tetap dikecualikan dari daftar akun keluarga.

## Langkah penerapan
1. Pastikan migrasi tabel, RPC, fungsi `public.bisa_akses_siswa(text)`, serta tiga kebijakan RLS jurnal/validasi yang sudah dijalankan sebelumnya tetap ada.
2. Jalankan sekali `BeeSmart_Tahap78_Akses_Lencana_Orang_Tua.sql` pada SQL Editor Supabase. Ini hanya menambah kebijakan SELECT untuk lencana anak yang terhubung.
3. Deploy Edge Function `beesmart-admin-accounts` dari folder `supabase/functions/beesmart-admin-accounts` menggunakan secret Supabase yang sudah tersimpan pada proyek. Jangan menaruh service-role key di file frontend atau Git.
4. Commit seluruh isi folder proyek ini ke branch `tahap-25-auth`, bukan `main`.
5. Setelah hosting selesai diperbarui, uji login siswa, wali kelas, admin, akun orang tua lama, dan akun keluarga baru. Uji juga pergantian anak, grafik, tanggapan jurnal, validasi, reset password, dan penonaktifan akun.
6. Untuk uji keluarga baru, buat akun melalui Admin dan gunakan akun uji dengan dua profil siswa yang memang berhak berada dalam satu keluarga.

## Batas verifikasi
Pemeriksaan yang sudah dilakukan pada paket lokal:
- Semua file JavaScript eksternal lolos `node --check`.
- 12 blok JavaScript inline pada `index.html` lolos `node --check`.
- Edge Function lolos pemeriksaan sintaks TypeScript dengan deklarasi stub untuk API Deno/Supabase.
- Referensi aset lokal statis diperiksa; dua referensi `${src}` merupakan template dinamis.

Belum dilakukan dari lingkungan ini:
- Eksekusi Edge Function pada runtime Deno/Supabase.
- Pengujian login dengan sesi Auth nyata.
- Pengujian RLS memakai akun orang tua nyata.
- Deployment ke Supabase, GitHub, atau Vercel.

Karena itu, paket ini adalah hasil integrasi dan pemeriksaan statis lokal, bukan klaim bahwa deployment atau uji end-to-end sudah berhasil.
