# BeeSmart Tahap 56 — Ikon PWA Utuh

- Sumber gambar: `beesmart-logo.png` (383 × 383 px, RGBA), dipertahankan tanpa perubahan.
- `pwa-icon-512.png` dibuat dari seluruh kanvas sumber dengan penskalaan seragam 383 → 512 px; tidak ada crop, tidak ada pemotongan ruang transparan, dan latar transparan dikompositkan ke hitam.
- `pwa-icon-192.png` adalah turunan ukuran standar 192 px untuk perangkat/launcher yang memintanya; sumbernya tetap ikon 512 px yang sama.
- Android manifest hanya mendeklarasikan ikon dengan purpose `any`; tidak mendeklarasikan `maskable` agar sistem tidak diminta melakukan pemotongan ke safe-zone maskable.
- `beesmart-logo.png` untuk logo di dalam aplikasi dan desktop tetap tidak diubah.
- `background_color` splash Android tetap hitam. Cache service worker dinaikkan agar ikon baru diambil.

Catatan: Android/browser tetap menentukan skala akhir splash dan launcher. Penskalaan tampilan oleh sistem operasi tidak mengubah file sumber PNG.
