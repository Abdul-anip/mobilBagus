/* MOBILBAGUS Admin PWA Service Worker (Prototype — ready for future VAPID push) */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Network pass-through keeps PWA installable without stale-cache issues during prototype iteration.
self.addEventListener('fetch', () => {});

function sanitizeAdminUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/admin/leads';
  const trimmed = rawUrl.trim();
  if (trimmed === '/admin' || (trimmed.startsWith('/admin/') && !trimmed.startsWith('//'))) {
    return trimmed;
  }
  return '/admin/leads';
}

// Ready for future server-side VAPID Web Push payloads.
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Pesan Baru — MOBILBAGUS Admin',
    body: 'Ada pesan pelanggan baru masuk ke dashboard admin.',
    url: '/admin/leads',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text();
    }
  }

  const targetUrl = sanitizeAdminUrl((payload.data && payload.data.url) || payload.url);

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || '/icons/icon-192.png',
      badge: payload.badge || '/icons/icon-192.png',
      tag: payload.tag,
      data: { url: targetUrl },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizeAdminUrl(event.notification.data && event.notification.data.url);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
