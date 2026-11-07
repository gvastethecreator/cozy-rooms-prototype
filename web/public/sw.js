// Agents Rooms service worker: only Web Push and the click on its notification. No fetch handler and no cache,
// so every deploy reaches the page at once.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch {}
  const url = typeof d.url === 'string' && d.url.startsWith('/s/') ? d.url : '/';
  e.waitUntil((async () => {
    // A tab of that room in view already shows it.
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (tabs.some(t => t.visibilityState === 'visible' && new URL(t.url).pathname === url)) return;
    // Plain text: notifications do not render HTML. Room text is untrusted and comes cut.
    const text = (v, n) => String(v ?? '').slice(0, n);
    await self.registration.showNotification(text(d.title, 120) || 'Agents Rooms', {
      body: text(d.body, 120),
      tag: text(d.tag, 40) || url,
      data: { url },
      icon: '/assets/logo-192.png',
    });
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data?.url ?? '/';
  e.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = tabs.find(t => new URL(t.url).pathname === url);
    if (open) return open.focus();
    return self.clients.openWindow(url);
  })());
});
