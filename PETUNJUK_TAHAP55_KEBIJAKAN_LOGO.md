# BeeSmart Tahap 55 — Kebijakan Logo Platform

- `beesmart-logo.png` adalah identitas utama untuk header/login dan favicon/manifest desktop.
- Android splash dan ikon instalasi HP memakai aset tetap `pwa-icon-512.png` (serta `pwa-icon-192.png` untuk ukuran launcher yang direkomendasikan Android). Keduanya tidak disinkronkan dari unggahan logo Admin.
- `manifest.webmanifest` tetap menjadi manifest Android; `manifest-desktop.webmanifest` dipakai pada desktop melalui pemilihan platform di `<head>`.
- Logo Admin hanya mengubah logo di dalam aplikasi (header/login/preview), tidak mengubah ikon PWA atau splash.
- Latar splash tetap hitam melalui `background_color` pada manifest Android.

Catatan: browser/OS tetap menentukan kapan dan bagaimana splash screen dirender. Manifest desktop terpisah dipilih oleh user-agent saat halaman dimuat.
