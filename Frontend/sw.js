/* ═══════════════════════════════════════════════════════════════════
   Service Worker — Offline Caching  (v2)
   ═══════════════════════════════════════════════════════════════════ */

const CACHE_NAME = 'guesthouse-v3'
const SHELL_FILES = [
  '/',
  '/index.html',
  '/css/style.css',
  '/js/i18n.js',
  '/js/api.js',
  '/js/utils.js',
  '/js/app.js',
  '/js/dashboard.js',
  '/js/rooms.js',
  '/js/checkin.js',
  '/js/checkout.js',
  '/js/meals.js',
  '/js/arrivals.js',
  '/js/revenue.js',
  '/js/history.js',
  '/js/settings.js',
  '/manifest.json',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap',
]

// Install: cache app shell
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL_FILES))
  )
  self.skipWaiting()
})

// Activate: clean up ALL old caches
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    )
  )
  self.clients.claim()
})

// Fetch: network-first for everything (guarantees fresh files)
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)

  // Always network-first for API calls
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request).catch(() => new Response(
        JSON.stringify({ error: 'Offline — no network connection.' }),
        { headers: { 'Content-Type': 'application/json' } }
      ))
    )
    return
  }

  // Network-first for all other requests (ensures updates are picked up)
  event.respondWith(
    fetch(event.request)
      .then(response => {
        if (event.request.method === 'GET' && response.status === 200) {
          const clone = response.clone()
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone))
        }
        return response
      })
      .catch(() => caches.match(event.request))
  )
})
