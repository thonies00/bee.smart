/* BeeSmart Tahap 72 — perbaikan cache agar deployment terbaru selalu dimuat.
 * Strategi network-first untuk aset aplikasi; cache hanya menjadi fallback offline.
 */
const CACHE_NAME = 'beesmart-network-first-v72';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './beesmart-logo.png',
  './app-icon.png'
];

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
    await Promise.all(
      names.filter(name => name.startsWith('beesmart-') && name !== CACHE_NAME).map(name => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  // Jangan mengintervensi request eksternal, non-GET, atau endpoint data dinamis.
  if (url.origin !== self.location.origin || request.method !== 'GET') return;
  const isNavigation = request.mode === 'navigate';
  const isStaticAsset = /\.(?:html?|js|mjs|css|json|webmanifest|svg|png|jpe?g|webp|gif|ico|woff2?|ttf|otf)$/i.test(url.pathname);
  if (!isNavigation && !isStaticAsset) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      // no-store melewati HTTP cache browser sehingga aset deployment baru diminta.
      const fresh = await fetch(request, { cache: 'no-store' });
      if (fresh && fresh.ok && fresh.type !== 'opaque') {
        await cache.put(request, fresh.clone());
      }
      return fresh;
    } catch (error) {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (isNavigation) {
        return (await caches.match('./index.html')) || Response.error();
      }
      return Response.error();
    }
  })());
});
