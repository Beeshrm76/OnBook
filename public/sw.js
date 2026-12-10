const CACHE_NAME = 'onbook-pwa-v3';
const APP_SHELL_URLS = [
  './',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './onbook-offline.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_URLS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept Vite dev HMR / module graph internals so live reloads work seamlessly
  if (
    url.pathname.startsWith('/@vite/') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/@fs/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  // Navigation requests (opening installed desktop/browser app shortcut):
  // Try network first; when server is stopped/offline, serve prebuilt standalone app shell
  // so OnBook works offline on the exact same origin & IndexedDB data.
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok) {
            return networkRes;
          }
        } catch {
          // Server unreachable / offline -> fall through to cached offline shell
        }
        const standaloneShell = await caches.match(
          new URL('./onbook-offline.html', self.location.href).href
        );
        if (standaloneShell) return standaloneShell;
        const cachedRoot = await caches.match(
          new URL('./', self.location.href).href
        );
        if (cachedRoot) return cachedRoot;
        return new Response('OnBook is offline. Open while server is running once to cache.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })()
    );
    return;
  }

  // Static public assets & compiled bundles: network-first with cache fallback
  event.respondWith(
    (async () => {
      try {
        const networkRes = await fetch(request);
        if (networkRes && networkRes.ok && url.protocol.startsWith('http')) {
          const cache = await caches.open(CACHE_NAME);
          void cache.put(request, networkRes.clone());
        }
        return networkRes;
      } catch {
        const cached = await caches.match(request);
        if (cached) return cached;
        return new Response('', { status: 504 });
      }
    })()
  );
});
