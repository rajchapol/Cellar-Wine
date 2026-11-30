/* Cellar & Vine — offline support.
   The game is a single page, so the service worker keeps a copy of it, its
   icons and the Google Fonts it uses. The page itself is fetched network-first
   (a new version shows up on the next launch while online) and falls back to
   the saved copy when there is no connection. Bump CACHE on each release so
   old copies are cleared. */
const CACHE = 'cellar-vine-5.9.1';
const CORE = [
  './',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('cellar-vine-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (req.mode === 'navigate' || (sameOrigin && /\/(index\.html)?$/.test(url.pathname))) {
    e.respondWith(pageNetworkFirst(req));
  } else if (sameOrigin || FONT_HOSTS.includes(url.hostname)) {
    e.respondWith(cacheFirst(req));
  }
});

// The page: try the network for up to 4 seconds, keep the fresh copy, else use the saved one.
async function pageNetworkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 4000);
    // a navigation Request can't be re-created with options, so fetch by URL
    const res = await fetch(req.url, { signal: ctl.signal, credentials: 'same-origin', cache: 'no-cache' });
    clearTimeout(timer);
    if (res.ok) await cache.put('./', res.clone());
    return res;
  } catch (err) {
    const saved = await cache.match('./');
    return saved || Response.error();
  }
}

// Icons, manifest and fonts rarely change: serve the saved copy, fetch once if missing.
async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
    return res;
  } catch (err) {
    return Response.error();
  }
}
