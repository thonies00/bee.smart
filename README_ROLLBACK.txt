BEESMART — PERCOBAAN IKON LOGO UTAMA (REVERSIBLE)

FILE YANG DIUNGGAH KE ROOT REPOSITORY GITHUB:
- index.html
- manifest.json
- sw.js
- app-icon-v2-192.png
- app-icon-v2-512.png

APA YANG DIUBAH:
1. Ikon manifest PWA menggunakan beesmart-logo.png sebagai sumber gambar, tanpa bidang hitam.
2. Apple touch icon diarahkan ke ikon 512 baru.
3. Manifest diberi query v=2 agar browser meminta konfigurasi ikon baru.
4. Cache Service Worker dinaikkan dari v87 ke v88 dan pre-cache dua ikon baru.
5. Push notification tetap memakai beesmart-logo.png dan seluruh handler notificationclick/refresh dipertahankan.
6. Warna tema/splash dan logika aplikasi lain tidak diubah.

ROLLBACK:
Jika ikon tidak bagus, unggah kembali file dalam folder ROLLBACK ke root GitHub: index.html, manifest.json, sw.js.
File app-icon.png lama tidak dihapus atau ditimpa. File app-icon-v2-*.png boleh dibiarkan; setelah rollback ia tidak lagi digunakan.

CATATAN:
Gunakan branch dan repository yang sama dengan deployment BeeSmart aktif. Ini merupakan patch berbasis snapshot index terbaru yang tersedia di percakapan; bukan pembacaan langsung branch GitHub.
