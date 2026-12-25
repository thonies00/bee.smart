/* BeeSmart Tahap 71 — uji pengambilan app-icon tanpa cache lama */
const CACHE_NAME = 'beesmart-final-splash-icons-v73';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './beesmart-logo.png',
  './app-icon.png',
  './app-icon-hd.png',
  './pwa-icon-192.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Pre-cache shell; app-icon juga akan diminta ulang dari jaringan saat dipakai.
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.method !== 'GET') return;

  // Uji khusus: jangan layani ikon PWA dari cache lama.
  if (url.pathname.endsWith('/app-icon.png')) {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request, { cache: 'reload' });
        if (fresh.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, fresh.clone());
        }
        return fresh;
      } catch (error) {
        return (await caches.match(request)) || Response.error();
      }
    })());
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request, { cache: 'no-store' });
        const cache = await caches.open(CACHE_NAME);
        cache.put('./index.html', fresh.clone());
        return fresh;
      } catch (error) {
        return (await caches.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) (await caches.open(CACHE_NAME)).put(request, response.clone());
      return response;
    } catch (error) {
      return Response.error();
    }
  })());
});
