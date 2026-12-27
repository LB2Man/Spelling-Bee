// Keeps the library usable without a connection. Pages come from the network first, so a new release or
// rollback shows up on the next visit. Built files have a hash in their name and never change.
const CACHE = 'spelling-bee-v2',
  // The newest page, kept apart until it has loaded its files. A dropped connection or a hotel login page
  // must not replace a copy that works offline.
  NEXT = './?next'
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './bee.svg', './manifest.webmanifest'])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('spelling-bee-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})
// The page lists the files it has loaded, because the first visit starts before this worker does.
self.addEventListener('message', (e) => {
  if (!Array.isArray(e.data?.files)) return
  const wanted = e.data.files.filter((f) => new URL(f).origin === location.origin && new URL(f).pathname.includes('/assets/'))
  e.waitUntil(
    caches.open(CACHE).then(async (c) => {
      const have = (await c.keys()).map((r) => r.url)
      const saved = await Promise.all(wanted.filter((f) => !have.includes(f)).map((f) => c.add(f).then(() => true, () => false)))
      if (saved.includes(false)) return
      const next = await c.match(NEXT)
      if (next) await Promise.all([c.put('./', next), c.delete(NEXT)])
      // Files of earlier releases would only take up space.
      await Promise.all(have.filter((f) => f.includes('/assets/') && !wanted.includes(f)).map((f) => c.delete(f)))
    }),
  )
})
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  // Questions, campaign data and other sites are never cached here.
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            e.waitUntil(caches.open(CACHE).then((c) => c.put(NEXT, copy)))
          }
          return res
        })
        .catch(async () => {
          // The last page never finished loading, or this one would be newer.
          await (await caches.open(CACHE)).delete(NEXT)
          return (await caches.match('./')) || Response.error()
        }),
    )
  } else if (url.pathname.includes('/assets/')) e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)))
  // The icon, manifest and credits keep their names, so a new version has to win.
  else e.respondWith(fetch(e.request).catch(async () => (await caches.match(e.request)) || Response.error()))
})
