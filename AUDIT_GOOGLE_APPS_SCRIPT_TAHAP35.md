# Audit lanjutan Google Apps Script — Tahap 35

Tanggal: 13 Desember 2026.

## Perubahan Tahap 35

- `getAdvancedChartData`: pembacaan data menggunakan pagination 1.000 baris per halaman untuk konfigurasi habit, entri habit, dan profil siswa. Grafik agregat kelas menghitung semua profil ber-role siswa dengan NISN, termasuk nonaktif/alumni. Nilai hari tanpa pengisian tetap nol.
- `resetMonitoringPeriodHistory`: adapter sekarang menolak operasi dan tidak memanggil RPC reset.
- SQL tambahan mencabut hak EXECUTE `authenticated` pada `public.beesmart_reset_period_history(text)`. Jalankan file `TAHAP35_KUNCI_RESET_DAN_PAGINATION_GRAFIK.sql`.

## Endpoint yang masih sengaja dikunci

| Endpoint | Status | Alasan |
|---|---|---|
| `resetAllMonitoringData` | Ditolak | Reset massal lama tidak boleh diteruskan ke Apps Script. |
| `resetMonitoringPeriodHistory` | Ditolak | RPC sebelumnya hanya memeriksa token buatan browser, bukan bukti backup server-side. |

## Catatan verifikasi ekspor

Ekspor XLSX masih dibuat di browser. Registrasi token ke tabel `period_report_exports` tidak membuktikan file benar-benar tersimpan, utuh, atau dapat dibuka. Karena itu, tombol reset tidak boleh diaktifkan berdasarkan registrasi token saja. Implementasi aman berikutnya memerlukan upload ke Supabase Storage atau endpoint server, verifikasi ukuran/hash, dan receipt yang terikat ke user serta periode.

## Audit cakupan

Daftar inventaris UI dan status endpoint tetap merujuk `AUDIT_GOOGLE_APPS_SCRIPT_TAHAP34.md` dan `AUDIT_ENDPOINT_GOOGLE_APPS_SCRIPT.md`. Tahap 35 tidak mengklaim bahwa seluruh pemanggilan `google.script.run` telah dihapus: lapisan kompatibilitas masih dipertahankan untuk menjaga UI lama, dan setiap nama endpoint harus tetap memiliki handler atau penolakan eksplisit.

## Batas pengujian

Pemeriksaan lokal saja: `node --check` untuk adapter dan skrip inline HTML, serta tes integritas ZIP. Tidak ada klaim uji langsung Supabase, RLS, atau rekonsiliasi angka produksi.
