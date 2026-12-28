// Receives the alerts with the app closed. It does not keep any page or data, so the app is never out of date.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let alert = {};
  try {
    alert = event.data.json();
  } catch {
    // An alert must be shown even if its text cannot be read
  }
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
