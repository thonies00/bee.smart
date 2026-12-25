# QA Revisi Gender dan Konfigurasi Habit

- Semua file JavaScript eksternal: lulus `node --check`.
- Semua blok JavaScript inline pada `index.html`, `Siswa.html`, `WaliKelas.html`: lulus `node --check`.
- Verifikasi statis: gender field wajib, filter gender, gender pada template siswa, validasi impor gender, sheet petunjuk, editor opsi terstruktur, adapter cache v54, route `getAdminHabitConfig`, dan payload RPC gender tersedia.
- Verifikasi statis: duplikasi route `getAdminHabitConfig` di adapter dihapus.
- Verifikasi statis: opsi habit lama tanpa konfigurasi gender dipetakan ke UMUM agar dapat diedit.
- Belum diuji terhadap database Supabase live atau deployment Vercel live.
- RPC yang dipakai untuk konfigurasi habit tetap memerlukan migrasi SQL sebelumnya sudah diterapkan.
