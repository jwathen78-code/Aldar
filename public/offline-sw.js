/* Aldar static UI cache only. Never cache /api, credentials or user content. */
const CACHE = 'aldar-ui-v1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/aldar-mark.svg'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(
    names.filter(name => name.startsWith('aldar-ui-') && name !== CACHE)
      .map(name => caches.delete(name))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/api') || req.headers.has('authorization')) return;
  const destinations = new Set(['document', 'script', 'style', 'image', 'font', 'manifest']);
  if (!destinations.has(req.destination)) return;
  const shell = url.pathname === '/' || url.pathname === '/index.html';
  const publicAsset = /^\/(assets|src\/assets)\//.test(url.pathname) ||
    url.pathname === '/manifest.webmanifest' || url.pathname === '/aldar-mark.svg';
  // Future private GET routes, files and user data MUST NOT be cached.
  if (!shell && !publicAsset) return;
  if (req.destination === 'document' && shell) {
    event.respondWith(fetch(req).then(response => {
      if (response.ok && response.type === 'basic') {
        const copy = response.clone();
        void caches.open(CACHE).then(cache => cache.put(req, copy));
      }
      return response;
    }).catch(async () => (await caches.match(req)) ||
      (await caches.match('/index.html')) ||
      Response.error()));
    return;
  }
  event.respondWith(caches.match(req).then(cached => cached || fetch(req).then(response => {
    if (response.ok && response.type === 'basic') {
      const copy = response.clone();
      void caches.open(CACHE).then(cache => cache.put(req, copy));
    }
    return response;
  })));
});
