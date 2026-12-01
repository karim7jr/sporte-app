const CATALOG_CACHE = 'qowafit-catalog-cache';
const HISTORY_CACHE = 'qowafit-history-cache';
const RUNTIME_CACHE = 'qowafit-runtime-v6';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('qowafit-runtime-') && k !== RUNTIME_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.pathname === '/offline-api/catalog.json') {
    event.respondWith(
      caches.open(CATALOG_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((res) => {
            if (res && res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  if (url.pathname === '/offline-api/history.json') {
    event.respondWith(
      caches.open(HISTORY_CACHE).then(async (cache) => {
        try {
          const res = await fetch(request);
          if (res && res.ok) cache.put(request, res.clone());
          return res;
        } catch {
          const cached = await cache.match(request);
          return cached || new Response('{"sessions":[]}', { status: 200 });
        }
      })
    );
    return;
  }

  if (
    url.origin === self.location.origin &&
    !url.pathname.startsWith('/@') &&
    !url.pathname.startsWith('/__') &&
    !url.pathname.startsWith('/downloads/') &&
    !url.pathname.endsWith('.apk')
  ) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then(async (cache) => {
        try {
          const res = await fetch(request);
          if (res && res.ok) cache.put(request, res.clone());
          return res;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          if (request.mode === 'navigate') {
            const shell = await cache.match('/');
            if (shell) return shell;
          }
          return Response.error();
        }
      })
    );
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === 'qowafit-sync-pending') {
    event.waitUntil(
      self.clients.matchAll({ includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) =>
          client.postMessage({ type: 'QOWAFIT_SYNC_PENDING' })
        );
      })
    );
  }
});
