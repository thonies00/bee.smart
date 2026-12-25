# BeeSmart — Paket Uji Coba Gender, Konfigurasi Habit, dan Reset

## Cakupan kode dalam paket ini
- Profil siswa menyimpan gender PUTRA/PUTRI; form tambah/edit dan template impor mewajibkan gender.
- Direktori siswa menampilkan gender dan menyediakan filter gender.
- Form pengisian habit menampilkan opsi umum ditambah opsi sesuai gender.
- Skor opsi khusus gender dipakai untuk menghitung nilai; skor tidak menjadi syarat streak.
- Opsi khusus gender dengan label yang sama mengesampingkan opsi umum dengan label tersebut.
- Menu konfigurasi habit mendukung tambah habit, ubah nama, ubah opsi JSON per gender, serta aktif/nonaktif.
- Habit dinonaktifkan secara soft-disable; riwayat lama tidak dihapus.
- Reset mode uji coba tidak lagi mewajibkan ekspor/backup dan dapat dijalankan saat periode masih aktif.

## Aturan streak yang dipertahankan
Streak tetap bergantung pada kelengkapan jawaban seluruh habit aktif, penyelesaian tanggungan, dan batas maksimal satu kenaikan per tanggal. Jawaban valid bernilai 0 tetap dianggap sudah diisi. Gender hanya menentukan opsi yang terlihat, bukan aturan streak.

## Penerapan
1. Simpan salinan kode dan database bila masih diperlukan.
2. Jalankan satu kali file `BeeSmart_Migrasi_Gender_Opsi_Habit_Terpadu.sql` di Supabase SQL Editor.
3. Deploy isi folder kode ke branch uji coba.
4. Lengkapi gender profil siswa lama melalui Manajemen Siswa. Jangan mengimpor ulang siswa yang sudah ada.
5. Buka Admin → Konfigurasi Habit untuk mengatur opsi. Setiap opsi harus berbentuk:
   `{ "label": "Berhalangan", "score": 0 }`
6. Uji dengan akun siswa PUTRA dan PUTRI, kemudian uji reset dengan pilihan `keep` terlebih dahulu sebelum mencoba `delete`.

## Perilaku reset
- `keep`: mengakhiri periode aktif dan mempertahankan seluruh data aktivitas serta periode lama. Setelah itu Admin dapat membuat periode baru.
- `delete`: menghapus seluruh data aktivitas, streak, badge streak, arsip streak, dan seluruh periode pemantauan. Profil, akun, kelas, penugasan, konfigurasi habit, serta pengaturan aplikasi tetap dipertahankan.
- Kedua operasi hanya dapat dijalankan oleh Admin dan memerlukan konfirmasi di antarmuka.

## Pemeriksaan yang telah dilakukan
- `node --check` untuk seluruh file JavaScript eksternal: lulus.
- Pemeriksaan sintaks untuk 11 blok JavaScript inline `index.html`, 1 blok `Siswa.html`, dan 1 blok `WaliKelas.html`: lulus.
- Pemeriksaan statis untuk pemanggilan RPC reset, RPC konfigurasi habit, gender, serta predikat kelengkapan streak: lulus.

## Batas verifikasi
- SQL belum dijalankan pada proyek Supabase pengguna; tidak ada koneksi ke database live pada proses pembuatan paket.
- Pemeriksaan SQL dilakukan secara statis, bukan melalui eksekusi PostgreSQL.
- Perbaikan agregasi dashboard publik lintas gender/kelas, grafik, peringkat putra-putri, rata-rata kelas, dan penghapusan kartu "Siswa Perlu Perhatian" belum termasuk dalam paket ini.
- Paket ini mengaktifkan bagian reset dan konfigurasi habit yang sebelumnya terkunci, tetapi belum boleh dianggap sebagai penyelesaian seluruh backlog BeeSmart.
