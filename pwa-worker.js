/* Rhema: cachea únicamente recursos públicos del paquete estático.
   No cachea solicitudes a Supabase ni datos de usuario. */
importScripts('./pwa-assets.js');
const CACHE_NAME = 'rhema-' + self.RHEMA_CACHE_VERSION;
const STATIC_ASSETS = self.RHEMA_STATIC_ASSETS;
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME)
    .then((cache) => cache.addAll(STATIC_ASSETS))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((key) =>
      key.startsWith('rhema-') && key !== CACHE_NAME)
      .map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME)
            .then((cache) => cache.put('./index.html', copy)));
        }
        return response;
      })
      .catch(() => caches.match('./index.html')));
    return;
  }
  event.respondWith(caches.match(event.request)
    .then((cached) => cached || fetch(event.request)));
});
