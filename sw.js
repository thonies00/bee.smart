/* BeeSmart Tahap 73 — network-first untuk aset aplikasi agar deployment baru benar-benar termuat. */
const CACHE_NAME = 'beesmart-network-first-v102';
const APP_SHELL = ['./','./index.html','./manifest.json?v=3','./beesmart-logo.png','./app-icon-v3-192.png','./app-icon-v3-512.svg','./app-icon-v3-1024.png'];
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
    const rows = Array.isArray(data.unreadNotifications) ? data.unreadNotifications : [];
    const unread = new Map();
    rows.forEach(row => {
      const id = String(row && row.notificationId || '');
      if (id) unread.set(id, row);
    });
    event.waitUntil((async () => {
      const notifications = await self.registration.getNotifications();
      const present = new Set();
      notifications.forEach(notification => {
        const storedId = notification.data && notification.data.notificationId ? String(notification.data.notificationId) : '';
        if (!storedId) return; // Do not touch unrelated/system notifications.
        if (!unread.has(storedId)) notification.close();
        else present.add(storedId);
      });
      // A previous Service Worker may have closed an alert on tap before the message
      // was actually read. Recreate every missing alert from the authoritative unread inbox.
      let restored = 0;
      for (const [id, row] of unread.entries()) {
        if (present.has(id)) continue;
        // Bound restoration to avoid flooding an OS tray after a very long absence.
        if (restored >= 100) break;
        const rawBody = String(row.body || '');
        const body = rawBody.length > 150 ? rawBody.slice(0,147).trimEnd() + '...' : rawBody;
        try {
          await self.registration.showNotification(String(row.title || 'Notifikasi BeeSmart').slice(0,100), {
            body,
            icon: './beesmart-logo.png',
            badge: './beesmart-logo.png',
            tag: 'beesmart-' + id,
            renotify: false,
            data: { url: './', notificationId: id }
          });
          restored++;
        } catch (error) {
          console.warn('[BeeSmart SW] Notifikasi unread tidak dapat dipulihkan:', error);
        }
      }
    })());
  }
});

// BeeSmart v58.4 — keep inbox and floating Push behavior separate; inbox alerts remain synchronized.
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
  // Keep the OS alert until the app opens the matching inbox item and the server
  // confirms it was read. Navigate an existing window with a durable query handoff;
  // a one-time postMessage can be lost while the app is still initializing.
  event.waitUntil((async () => {
    let target = './';
    const notificationId = event.notification.data && event.notification.data.notificationId || null;
    if (!notificationId) event.notification.close();
    try {
      const parsed = new URL(event.notification.data && event.notification.data.url || './', self.location.origin);
      if (parsed.origin === self.location.origin) {
        if (notificationId) parsed.searchParams.set('bs-notification', String(notificationId));
        target = parsed.href;
      }
    } catch (_) {}
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const client = windows.find(candidate => {
      try { return new URL(candidate.url).origin === self.location.origin; }
      catch (_) { return false; }
    });
    if (client) {
      await client.focus();
      if (typeof client.navigate === 'function') {
        try {
          // Navigate for both types: inbox pushes carry bs-notification, while
          // floating reminders carry an action URL such as ?bs-action=habit.
          const navigated = await client.navigate(target);
          if (navigated) return;
        } catch (error) {
          console.warn('[BeeSmart SW] Navigasi push gagal:', error);
        }
      }
      if (notificationId && 'postMessage' in client) {
        client.postMessage({ type: 'BEESMART_NOTIFICATION_OPEN', notificationId: String(notificationId) });
        return;
      }
      // If an existing window cannot be navigated, open the actual action URL
      // instead of merely focusing the current screen.
      return self.clients.openWindow(target);
    }
    return self.clients.openWindow(target);
  })());
});
