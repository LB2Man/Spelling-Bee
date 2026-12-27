// Keeps the library usable without a connection. Pages come from the network first, so a new release or
// rollback shows up on the next visit. Built files have a hash in their name and never change.
const CACHE = 'spelling-bee-v1'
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
      await Promise.all(wanted.filter((f) => !have.includes(f)).map((f) => c.add(f).catch(() => {})))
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
            e.waitUntil(caches.open(CACHE).then((c) => c.put('./', copy)))
          }
          return res
        })
        .catch(async () => (await caches.match('./')) || Response.error()),
    )
  } else e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)))
})
