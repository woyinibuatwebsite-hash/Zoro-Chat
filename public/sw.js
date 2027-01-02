const CACHE = 'zoro-shell-4'
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      await (
        await caches.open(CACHE)
      ).addAll([
        '/',
        '/app.css',
        '/app.js',
        '/mark.svg',
        '/night.webp',
        '/app192.png',
        '/jakarta.woff2',
        '/grotesk.woff2',
      ])
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('zoro-shell-') && name !== CACHE)
          await caches.delete(name)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (
    u.origin !== self.location.origin ||
    e.request.method !== 'GET' ||
    u.pathname.startsWith('/api/')
  )
    return
  e.respondWith(
    (async () => {
      try {
        const res = await fetch(e.request)
        if (res.ok && u.search === '')
          try {
            await (await caches.open(CACHE)).put(e.request, res.clone())
          } catch {}
        return res
      } catch {
        return (await caches.match(u.pathname)) || Response.error()
      }
    })(),
  )
})
self.addEventListener('push', (e) =>
  e.waitUntil(
    (async () => {
      const tabs = await clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      })
      if (tabs.some((t) => t.visibilityState === 'visible')) return
      let msg = {}
      try {
        msg = e.data?.json() || {}
      } catch {
        msg = { body: e.data?.text() }
      }
      return self.registration.showNotification('KAIZO Chat', {
        body: msg.body || 'Ada pesan baru',
        icon: '/app192.png',
        tag: 'zoro-' + (msg.room || 'info'),
        renotify: true,
        data: { room: msg.room },
      })
    })(),
  ),
)
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    (async () => {
      const target = (await clients.matchAll({ type: 'window' }))[0]
      if (target) {
        await target.focus()
        target.postMessage(e.notification.data)
      } else
        await clients.openWindow(
          '/?r=' + encodeURIComponent(e.notification.data?.room || ''),
        )
    })(),
  )
})
