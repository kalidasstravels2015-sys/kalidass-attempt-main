// KT Ops (/admin/) Lightweight App-Shell Service Worker
// Cache-first for immutable Astro JS/CSS/font bundles; network-first for /admin/ HTML; network-only for /api/*

const CACHE_NAME = 'kt-ops-shell-v1';
const APP_SHELL_URLS = [
  '/admin/',
  '/admin-manifest.webmanifest',
  '/fonts/plus-jakarta-sans-latin.woff2',
  '/images/icon-192.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_URLS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache live API calls (Supabase dispatch/drivers/quotes must stay fresh)
  if (url.pathname.startsWith('/api/')) return;

  // Immutable hashed bundles & local fonts: Cache-first for instant <200ms Android startup
  if (
    url.pathname.startsWith('/_astro/') ||
    url.pathname.startsWith('/fonts/') ||
    url.pathname.startsWith('/images/icon-')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // /admin/ HTML shell: Stale-while-revalidate (opens instantly from cache, updates in background)
  if (url.pathname === '/admin' || url.pathname === '/admin/') {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});
