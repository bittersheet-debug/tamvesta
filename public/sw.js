const CACHE_NAME = 'tamvesta-shell-v2';
const CORE_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/tamvesta_mascot.jpg',
  '/assets/tamvesta_app_icon.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  if (url.origin !== self.location.origin) {
    return;
  }

  // Never intercept SSE stream or music audio streaming
  if (url.pathname.startsWith('/api/realtime/stream') || url.pathname.startsWith('/api/music/audio/')) {
    return;
  }

  // API requests: strict network handling (never fake success on mutations offline)
  if (url.pathname.startsWith('/api/')) {
    if (req.method !== 'GET') {
      event.respondWith(
        fetch(req).catch(
          () =>
            new Response(
              JSON.stringify({
                error: 'Koneksi internet diperlukan untuk menyimpan atau memverifikasi data.',
                offline: true,
              }),
              {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
              }
            )
        )
      );
      return;
    }

    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && (url.pathname === '/api/music/catalog' || url.pathname === '/api/health')) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cached = await caches.match(req);
          if (cached) return cached;
          return new Response(
            JSON.stringify({ error: 'Sedang offline. Menampilkan data cache lokal.', offline: true }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' },
            }
          );
        })
    );
    return;
  }

  // Navigation requests (SPA): network-first with cached index.html fallback for clean offline boot
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('/index.html', copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => (await caches.match('/index.html')) || (await caches.match('/')))
    );
    return;
  }

  // Static JS/CSS/Image assets: stale-while-revalidate
  if (req.method === 'GET') {
    event.respondWith(
      caches.match(req).then((cached) => {
        const fetched = fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || fetched;
      })
    );
  }
});

// Native Background Web Push Handler
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Notifikasi TAMVESTA',
    body: 'Ada pembaruan baru di Perguruan Tamansiswa Batam.',
    tag: 'tamvesta-push',
    linkType: 'none',
    linkId: '',
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    }
  } catch {
    try {
      if (event.data) {
        payload.body = event.data.text();
      }
    } catch {}
  }

  const options = {
    body: payload.body,
    icon: '/assets/tamvesta_mascot.jpg',
    badge: '/assets/tamvesta_app_icon.jpg',
    tag: payload.tag || 'tamvesta-push',
    renotify: true,
    vibrate: [180, 90, 180],
    data: {
      linkType: payload.linkType || 'none',
      linkId: payload.linkId || '',
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'tamvesta_push_navigate',
            linkType: data.linkType,
            linkId: data.linkId,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
    })
  );
});
