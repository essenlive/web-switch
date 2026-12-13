import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createHash } from 'node:crypto'

// The service worker is generated at build time: it needs the list of hashed files Next emitted in .next/static.
export const dynamic = 'force-static'

// Pages visited with a query string match their prerendered shell (see ignoreSearch in the worker)
const PAGES = ['/', '/g', '/r', '/custom', '/leaderboard', '/community', '/replay', '/solver', '/daily', '/manifest.webmanifest']

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap(f => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

function staticFiles(): string[] {
  const root = join(process.cwd(), '.next', 'static')
  try {
    return walk(root).map(p => '/_next/static/' + relative(root, p).split('\\').join('/')).filter(u => !u.endsWith('.map')).sort()
  } catch { return [] } // dev: nothing to precache
}

const WORKER = `
const VERSION = '__VERSION__'
const PAGES = __PAGES__
const ASSETS = __ASSETS__
const SHELL = 'switch-shell-' + VERSION
const RUNTIME = 'switch-runtime'

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(SHELL)
    // one failing file (a page that needs the network) must not prevent the install
    await Promise.all([...PAGES, ...ASSETS].map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('switch-shell-') && k !== SHELL) await caches.delete(k)
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return // relays (wss) and analytics are never cached: they stay best effort
  if (url.pathname === '/sw.js') return
  // hashed assets never change: cache first
  if (url.pathname.startsWith('/_next/static/')) { e.respondWith(cacheFirst(req)); return }
  // pages and data: fresh when online, last copy when not
  e.respondWith(networkFirst(req, url))
})

async function cacheFirst(req) {
  const hit = await caches.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok) (await caches.open(RUNTIME)).put(req, res.clone())
  return res
}

async function networkFirst(req, url) {
  const isPage = req.mode === 'navigate'
  try {
    const res = await fetch(req)
    if (res.ok && (isPage || req.headers.get('RSC'))) (await caches.open(RUNTIME)).put(isPage ? new Request(url.origin + url.pathname) : req, res.clone())
    return res
  } catch (err) {
    const hit = await caches.match(isPage ? new Request(url.origin + url.pathname) : req, { ignoreSearch: false })
    if (hit) return hit
    if (isPage) { const home = await caches.match('/'); if (home) return home }
    throw err
  }
}
`

export function GET() {
  const assets = staticFiles()
  const version = createHash('sha1').update([...PAGES, ...assets].join('\n')).digest('hex').slice(0, 12)
  const body = WORKER.replace('__VERSION__', version).replace('__PAGES__', JSON.stringify(PAGES)).replace('__ASSETS__', JSON.stringify(assets))
  return new Response(body, { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-cache, max-age=0' } })
}
