# BeeSmart — Paket Integrasi Terpadu Langkah 1

## Isi paket
- Frontend/index dan adapter pembacaan wali kelas dari Tahap 46 (baseline yang telah dikonfirmasi bekerja).
- Berkas autentikasi dan bridge Supabase dari Tahap 25.
- Konfigurasi Supabase diarahkan ke project ref `wiujktbztjiupyqqtqr` dengan schema `beesmart`.
- Publishable key menggunakan nilai yang diberikan pemilik proyek; tidak ada service_role key.

## Penting
Paket ini adalah baseline integrasi yang dikoreksi, bukan klaim bahwa seluruh 125 fungsi Apps Script sudah dimigrasikan. Jangan mematikan Apps Script atau melakukan reset data.

## Verifikasi sebelum unggah
1. Pastikan file berada di root branch `tahap-25-auth`.
2. Pastikan `index.html`, `beesmart-supabase.js`, `beesmart-auth-bridge.js`, `beesmart-teacher-read.js`, serta seluruh HTML pendukung berada di root.
3. Setelah deploy, periksa login, direktori wali kelas, dan dashboard sebelum melanjutkan migrasi write-path.

## Konfigurasi
- Supabase URL: `https://wiujktbztjiupyqqtqr.supabase.co`
- Schema: `beesmart`
- Zona waktu: `Asia/Jakarta`
- Kunci browser: publishable key (bukan secret/service_role).
