const CATALOG_CACHE = 'strength-fitness-catalog-cache';
const HISTORY_CACHE = 'strength-fitness-history-cache';
const RUNTIME_CACHE = 'strength-fitness-runtime-v10';

const MAX_CATALOG_ENTRIES = 10;
const MAX_HISTORY_ENTRIES = 20;
const MAX_RUNTIME_ENTRIES = 50;

async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.slice(0, keys.length - maxEntries);
  await Promise.all(excess.map((key) => cache.delete(key)));
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) =>
                (k.startsWith('strength-fitness-runtime-') ||
                  k.startsWith('qowafit-runtime-')) &&
                k !== RUNTIME_CACHE
            )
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
          .then(async (res) => {
            if (res && res.ok) {
              await cache.put(request, res.clone());
              await trimCache(cache, MAX_CATALOG_ENTRIES);
            }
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
          if (res && res.ok) {
            await cache.put(request, res.clone());
            await trimCache(cache, MAX_HISTORY_ENTRIES);
          }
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
    !url.pathname.startsWith('/src/') &&
    !url.pathname.startsWith('/node_modules/') &&
    !url.pathname.startsWith('/api/') &&
    !url.pathname.startsWith('/downloads/') &&
    !url.pathname.startsWith('/.well-known/') &&
    !url.pathname.startsWith('/google') &&
    !url.searchParams.has('v') &&
    !url.searchParams.has('t') &&
    !url.searchParams.has('import') &&
    url.pathname !== '/robots.txt' &&
    url.pathname !== '/sitemap.xml' &&
    !url.pathname.endsWith('.apk')
  ) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then(async (cache) => {
        try {
          const res = await fetch(request);
          if (res && res.ok) {
            await cache.put(request, res.clone());
            await trimCache(cache, MAX_RUNTIME_ENTRIES);
          }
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
  if (event.tag === 'strength-fitness-sync-pending' || event.tag === 'qowafit-sync-pending') {
    event.waitUntil(
      self.clients.matchAll({ includeUncontrolled: true }).then((clients) => {
        clients.forEach((client) =>
          client.postMessage({ type: 'STRENGTH_FITNESS_SYNC_PENDING' })
        );
      })
    );
  }
});
