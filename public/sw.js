// switch: offline cache. The game is fully client side, only the Nostr relays (websockets, not seen here) need the network.
// The cache name comes from the registration url (?v=<build>): a new build installs a new worker and drops the old cache.
const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev'
const CACHE = `switch-${VERSION}`
// Pages warmed on install, with the scripts, styles and fonts they use
const PAGES = ['/', '/g', '/r', '/custom', '/community', '/leaderboard', '/replay', '/daily']

const isAsset = (url) => url.pathname.startsWith('/_next/static/')

// The files a document refers to: tags of an html page, url(...) of a stylesheet (relative to it), and for a script the chunks
// it loads later ("static/chunks/x.js"). Next has no precache manifest to ask, so the references are read from the files.
function refsOf(path, text) {
  const out = []
  if (path.endsWith('.css')) {
    for (const m of text.matchAll(/url\(["']?([^)"']+)["']?\)/g)) {
      if (!m[1].startsWith('data:')) out.push(new URL(m[1], self.location.origin + path).pathname)
    }
  } else if (path.endsWith('.js')) {
    for (const m of text.matchAll(/["'](static\/(?:chunks|media)\/[\w.~-]+\.(?:js|css|woff2))["']/g)) out.push('/_next/' + m[1])
  } else {
    for (const m of text.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) out.push(m[1])
  }
  return out.filter((p) => p.startsWith('/_next/static/'))
}

async function warm() {
  const cache = await caches.open(CACHE)
  const queue = ['/manifest.webmanifest', '/icon-192.png']
  await Promise.all(PAGES.map(async (path) => {
    try {
      const res = await fetch(path)
      if (!res.ok || res.redirected) return
      await cache.put(path, res.clone())
      queue.push(...refsOf(path, await res.text()))
    } catch { /* offline during install: the first visits fill the cache */ }
  }))
  const seen = new Set()
  while (queue.length) {
    const path = queue.shift()
    if (seen.has(path)) continue
    seen.add(path)
    try {
      let res = await cache.match(path)
      if (!res) {
        res = await fetch(path)
        if (!res.ok) continue
        await cache.put(path, res.clone())
      }
      if (/\.(js|css)$/.test(path)) queue.push(...refsOf(path, await res.text()))
    } catch {}
  }
}

self.addEventListener('install', (e) => {
  // No skipWaiting: the page asks for it, so a new version never replaces the code of a game in progress
  e.waitUntil(warm())
})

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('switch-') && k !== CACHE) await caches.delete(k)
    await self.clients.claim()
  })())
})

self.addEventListener('message', (e) => { if (e.data === 'skip-waiting') self.skipWaiting() })

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return // analytics, relays: straight to the network

  // Hashed files never change: the cache wins
  if (isAsset(url)) {
    e.respondWith((async () => {
      const hit = await caches.match(req)
      if (hit) return hit
      const res = await fetch(req)
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone())
      return res
    })())
    return
  }

  // Pages: the network first (fresh deploys), the cached shell when it fails. /g?s=a and /g?s=b are the same html.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req)
        if (res.ok && !res.redirected) (await caches.open(CACHE)).put(url.pathname, res.clone())
        return res
      } catch {
        return (await caches.match(url.pathname)) || Response.error()
      }
    })())
    return
  }

  // Client navigation (RSC) is left alone: when it fails Next reloads the page, which the rule above answers
  if (req.headers.get('rsc')) return

  // Manifest, icons: the network first, the cache as the fallback
  e.respondWith((async () => {
    try {
      const res = await fetch(req)
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone())
      return res
    } catch {
      return (await caches.match(req)) || Response.error()
    }
  })())
})
