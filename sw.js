/* BeeSmart PWA — cache-first shell with background revalidation.
 * Dokumen aplikasi ditampilkan dari cache lebih dahulu agar refresh tidak menunggu jaringan.
 * Data dinamis/API tetap selalu melewati jaringan.
 */
const CACHE_NAME = 'beesmart-app-shell-v79';
const APP_SHELL = ['./', './index.html', './manifest.json', './beesmart-logo.png', './app-icon.png'];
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
    await Promise.all(names
      .filter(name => name.startsWith('beesmart-') && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.method !== 'GET') return;
  // API, RPC, autentikasi, storage, dan endpoint dinamis tidak boleh masuk cache.
  if (/^\/(?:rest|auth|storage|functions)(?:\/|$)/i.test(url.pathname)) return;
  const isNavigation = request.mode === 'navigate';
  if (!isNavigation && !STATIC_EXT.test(url.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cacheKey = isNavigation ? './index.html' : request;
    const cached = await cache.match(cacheKey);

    const refresh = fetch(request, { cache: 'no-store' }).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        return cache.put(cacheKey, copy).then(() => response);
      }
      return response;
    });

    // Refresh aplikasi: tampilkan shell tersimpan segera; perbarui cache tanpa menahan layar.
    if (cached) {
      event.waitUntil(refresh.catch(() => undefined));
      return cached;
    }

    try { return await refresh; }
    catch (_) { return (await cache.match(cacheKey)) || Response.error(); }
  })());
});
