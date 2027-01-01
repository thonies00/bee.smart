/* BeeSmart Tahap 73 — network-first untuk aset aplikasi agar deployment baru benar-benar termuat. */
const CACHE_NAME = 'beesmart-network-first-v93';
const APP_SHELL = ['./','./index.html','./manifest.json?v=2','./beesmart-logo.png','./app-icon-v2-192.png','./app-icon-v2-512.png'];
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


// Close the matching Android/browser notification when the same inbox item is read inside BeeSmart.
self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type === 'BEESMART_NOTIFICATION_DISMISS' && data.notificationId) {
    const notificationId = String(data.notificationId);
    event.waitUntil(self.registration.getNotifications().then(notifications => {
      notifications.forEach(notification => {
        const storedId = notification.data && notification.data.notificationId ? String(notification.data.notificationId) : '';
        if (storedId === notificationId) notification.close();
      });
    }));
    return;
  }
  if (data.type === 'BEESMART_NOTIFICATION_SYNC') {
    const unread = new Set((Array.isArray(data.unreadNotificationIds) ? data.unreadNotificationIds : []).map(String));
    event.waitUntil(self.registration.getNotifications().then(notifications => {
      notifications.forEach(notification => {
        const storedId = notification.data && notification.data.notificationId ? String(notification.data.notificationId) : '';
        // Do not touch unrelated/system notifications. Close only BeeSmart notices
        // whose server-side inbox item is no longer unread on this account.
        if (storedId && !unread.has(storedId)) notification.close();
      });
    }));
  }
});

// BeeSmart v58 — compact Push preview, in-app dismiss sync and 48-hour expiry cleanup.
self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch (_) { data = { body: event.data ? event.data.text() : '' }; }
    const title = String(data.title || 'Notifikasi BeeSmart').slice(0, 100);
    const rawBody = String(data.body || data.message || '');
    const body = rawBody.length > 150 ? rawBody.slice(0, 147).trimEnd() + '...' : rawBody;
    const target = String(data.url || './');
    let safeUrl = './';
    try {
      const parsed = new URL(target, self.location.origin);
      if (parsed.origin === self.location.origin) safeUrl = parsed.href;
    } catch (_) {}
    await self.registration.showNotification(title, {
      body,
      icon: './beesmart-logo.png',
      badge: './beesmart-logo.png',
      tag: data.tag ? String(data.tag).slice(0, 100) : 'beesmart-notification',
      renotify: false,
      data: { url: safeUrl, notificationId: data.notificationId || null }
    });
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    windows.forEach(client => client.postMessage({ type: 'BEESMART_NOTIFICATION_REFRESH' }));
  })());
});

self.addEventListener('notificationclick', event => {
  // Keep the OS notification until the app confirms the inbox item was read.
  // If launch/open fails, the unread alert therefore remains available to retry.
  event.waitUntil((async () => {
    let target = './';
    const notificationId = event.notification.data && event.notification.data.notificationId || null;
    try {
      const parsed = new URL(event.notification.data && event.notification.data.url || './', self.location.origin);
      if (parsed.origin === self.location.origin) {
        if (notificationId) parsed.searchParams.set('bs-notification', String(notificationId));
        target = parsed.href;
      }
    } catch (_) {}
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) {
        await client.focus();
        if (notificationId && 'postMessage' in client) client.postMessage({ type: 'BEESMART_NOTIFICATION_OPEN', notificationId: String(notificationId) });
        return;
      }
    }
    return self.clients.openWindow(target);
  })());
});
