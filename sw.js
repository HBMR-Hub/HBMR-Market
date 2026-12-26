/* HBMR ማርኬት service worker — የገጹን ቅርፊት (app shell) ያስቀምጣል፤ የ Supabase ዳታ ሁልጊዜ ከኔትወርክ ነው */
const VERSION = 'hbmr-v6';
const SHELL = `shell-${VERSION}`;
const IMGS  = `img-${VERSION}`;
const PRECACHE = ['/', '/index.html', '/styles.css', '/config.js', '/js/api.js', '/js/seed.js', '/js/app.js', '/js/dash.js', '/offline.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => ![SHELL, IMGS].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  // Ignore extension / browser-internal schemes; Cache API only accepts HTTP(S) requests.
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.hostname.endsWith('supabase.co') && !url.pathname.includes('/storage/v1/object/public/')) return; // API: always network

  // pages: network first, fall back to cache, then offline page
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(SHELL).then(c => c.put(req, cp)); return r; })
      .catch(() => caches.match(req).then(r => r || caches.match('/index.html') || caches.match('/offline.html'))));
    return;
  }
  // images (product photos): cache first, refresh in background
  if (req.destination === 'image') {
    e.respondWith(caches.open(IMGS).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  // everything else (css/js/fonts): stale-while-revalidate
  e.respondWith(caches.open(SHELL).then(async c => {
    const hit = await c.match(req);
    const net = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
