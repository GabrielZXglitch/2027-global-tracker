// Self-unregistering cleanup service worker to replace any legacy service worker
// cached by an older deployment on the same origin.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cacheNames = await caches.keys();
        await Promise.all(cacheNames.map((name) => caches.delete(name)));
      } catch {
        // Ignore cache cleanup errors
      }

      try {
        await self.registration.unregister();
      } catch {
        // Ignore unregister errors
      }

      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) {
        if ('navigate' in client) {
          client.navigate(client.url);
        }
      }
    })()
  );
});
