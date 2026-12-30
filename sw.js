/* BeeSmart Tahap 73 — network-first untuk aset aplikasi agar deployment baru benar-benar termuat. */
const CACHE_NAME = 'beesmart-network-first-v81-13';
const APP_SHELL = ['./','./index.html','./manifest.json','./beesmart-logo.png','./app-icon.png'];
const STATIC_EXT = /\.(?:html?|js|css|json|webmanifest|png|jpe?g|webp|svg|ico|woff2?|ttf)$/i;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('beesmart-') && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.method !== 'GET') return;
  // Do not cache API/RPC responses or dynamic endpoints.
  if (url.pathname.startsWith('/rest/') || url.pathname.startsWith('/auth/') || url.pathname.startsWith('/storage/') || url.pathname.startsWith('/functions/')) return;
  const isNavigation = request.mode === 'navigate';
  if (!isNavigation && !STATIC_EXT.test(url.pathname)) return;
  event.respondWith((async () => {
    try {
      const fresh = await fetch(request, { cache: 'no-store' });
      if (fresh && fresh.ok) {
        const cache = await caches.open(CACHE_NAME);
        const key = isNavigation ? './index.html' : request;
        await cache.put(key, fresh.clone());
      }
      return fresh;
    } catch (error) {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(isNavigation ? './index.html' : request)) || Response.error();
    }
  })());
});
