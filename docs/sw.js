// Installed web app: always the newest files when online, the last ones seen when not.
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const key = url.origin + url.pathname;              // one copy, whatever the room code
  e.respondWith(caches.open('floatie').then(async cache => {
    try {
      const got = await fetch(e.request, { cache: 'no-cache' });
      if (got.ok) cache.put(key, got.clone());
      return got;
    } catch (err) {
      return (await cache.match(key)) || Promise.reject(err);
    }
  }));
});

// Invites and friend requests while the game is closed (sent by tools/notify).
self.addEventListener('push', e => {
  const n = e.data.json();
  e.waitUntil(self.registration.showNotification(n.title, { body: n.body, tag: n.tag, icon: 'icon-192.png', data: n.room || '' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const room = e.notification.data, url = new URL(room ? './?room=' + room : './', self.registration.scope).href;
  e.waitUntil(clients.matchAll({ type: 'window' }).then(all => {
    // A game already open just comes forward: it shows the invite itself.
    return all[0] ? all[0].focus() : clients.openWindow(url);
  }));
});
