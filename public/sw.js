// Receives the alerts with the app closed. It does not keep any page or data, so the app is never out of date.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// The page looks here so as not to repeat inside the app what has already arrived as a notification
const RECEIVED = 'vortextips-received';
async function noteReceived(tag) {
  const cache = await caches.open(RECEIVED);
  await cache.put(`/received/${encodeURIComponent(tag)}`, new Response(''));
  const known = await cache.keys();
  await Promise.all(known.slice(0, -100).map((request) => cache.delete(request)));
}

self.addEventListener('push', (event) => {
  let alert = {};
  try {
    alert = event.data.json();
  } catch {
    // An alert must be shown even if its text cannot be read
  }
  if (alert.tag) event.waitUntil(noteReceived(alert.tag).catch(() => undefined));
  event.waitUntil(
    self.registration.showNotification(alert.title || 'VortexTips', {
      body: alert.body || 'Hay novedades en un partido que sigues.',
      tag: alert.tag || 'vortextips',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      data: { url: alert.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windows) => {
      const open = windows[0];
      if (!open) return self.clients.openWindow(url);
      await open.focus();
      open.postMessage({ type: 'open', url });
    })
  );
});
