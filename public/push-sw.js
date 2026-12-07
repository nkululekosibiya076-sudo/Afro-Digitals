/* Afro Digitals Background Web Push Service Worker */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Afro Digitals',
    body: 'New activity in your studio.',
    url: '/?view=notifications',
    tag: 'afro-digitals-alert',
    kind: 'listing',
    badge: '/pwa-192x192.png',
    icon: '/pwa-192x192.png',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          ...payload,
          title: typeof parsed.title === 'string' && parsed.title ? parsed.title : payload.title,
          body: typeof parsed.body === 'string' && parsed.body ? parsed.body : payload.body,
          url:
            typeof parsed.url === 'string' && parsed.url.startsWith('/')
              ? parsed.url
              : '/?view=notifications',
          tag: typeof parsed.tag === 'string' && parsed.tag ? parsed.tag : payload.tag,
          kind: typeof parsed.kind === 'string' ? parsed.kind : payload.kind,
        };
      }
    } catch {
      const text = event.data.text();
      if (text) {
        payload.body = text.slice(0, 200);
      }
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon,
    badge: payload.badge,
    tag: payload.tag,
    renotify: true,
    timestamp: Date.now(),
    vibrate: [140, 60, 140],
    data: {
      url: payload.url,
      kind: payload.kind,
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl =
    event.notification && event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/?view=notifications';
  const targetPath = rawUrl.startsWith('/') ? rawUrl : '/?view=notifications';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'NAVIGATE_FROM_PUSH',
            url: targetPath,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetPath);
      }
      return undefined;
    })
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const oldSub = event.oldSubscription;
        const appKey = oldSub && oldSub.options ? oldSub.options.applicationServerKey : undefined;
        if (!appKey) return;
        const nextSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appKey,
        });
        const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const serialized = nextSub.toJSON();
        for (const client of windowClients) {
          client.postMessage({
            type: 'PUSH_SUBSCRIPTION_ROTATED',
            subscription: serialized,
          });
        }
      } catch {
        // Ignore silent re-subscribe errors if browser revokes push permission
      }
    })()
  );
});
