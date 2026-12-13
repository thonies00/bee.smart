# BeeSmart — Migrasi Terpadu Langkah 2

## Isi perubahan
- Melengkapi tiga adapter yang dirujuk oleh `index.html` tetapi tidak ikut pada paket Langkah 1: `beesmart-student-read.js`, `beesmart-public-read.js`, dan `beesmart-gas-compat.js`.
- Mempertahankan Supabase project `wiujktbztjiupyqqtqr`, schema `beesmart`, dan baseline UI Tahap 46.
- Memperbaiki adapter wali kelas agar tidak menganggap status profil kosong sebagai siswa aktif.
- Menghentikan dashboard jika ditemukan lebih dari satu periode aktif agar rekap tidak mencampur periode.
- Memperbaiki alias `jurnalList` agar tidak mengalami deklarasi mandiri yang menyebabkan temporal-dead-zone.
- Memperbarui cache-buster script menjadi v47.

## Batasan
Paket ini memperbaiki dan melengkapi jalur adapter baca yang tersedia. Ini BELUM memigrasikan seluruh 125 fungsi Apps Script. Fungsi yang belum memiliki implementasi Supabase tetap harus dipindahkan sebelum Apps Script dapat dihentikan.

## Pemasangan
Unggah seluruh isi folder ini ke root branch `tahap-25-auth`, timpa file yang sama, dan tambahkan file JS baru. Jangan menghapus Apps Script atau menjalankan reset periode.

## Uji minimum setelah deploy
1. Login siswa, wali kelas, dan orang tua.
2. Buka dashboard tiap peran.
3. Pastikan daftar siswa dan totalnya sesuai data `profiles` aktif.
4. Pastikan hanya ada satu periode aktif.
5. Bandingkan rekap habit, sedekah, jurnal, presensi, dan puasa dengan tabel `beesmart` untuk periode yang sama.
