/* BeeSmart PWA service worker — Tahap 45 */
const CACHE_NAME = 'beesmart-shell-v3';
const SHELL = ['/', '/manifest.webmanifest', '/beesmart-logo.png', '/favicon-32.png', '/favicon-64.png', '/pwa-icon-192.png', '/pwa-icon-512.png'];
self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE_NAME);
    // Cache aset secara terpisah agar satu endpoint yang gagal tidak membatalkan instalasi SW.
    await Promise.all(SHELL.map(async url=>{try{const response=await fetch(url,{cache:'reload'});if(response.ok)await cache.put(url,response);}catch(_){}}));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('beesmart-shell-')&&key!==CACHE_NAME).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  if(url.pathname==='/api/manifest'||url.pathname==='/api/pwa-icon-192'||url.pathname==='/api/pwa-icon-512'){event.respondWith(fetch(request));return;}
  if(request.mode==='navigate'){
    event.respondWith((async()=>{
      try{const response=await fetch(request);if(response&&response.ok){const cache=await caches.open(CACHE_NAME);await cache.put('/',response.clone());}return response;}
      catch(_){return (await caches.match(request))||(await caches.match('/'))||Response.error();}
    })());
    return;
  }
  event.respondWith((async()=>{
    const cached=await caches.match(request);if(cached)return cached;
    try{return await fetch(request);}catch(_){return Response.error();}
  })());
});
