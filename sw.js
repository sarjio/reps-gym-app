// Lets Reps open without internet. Pages: newest from the network, the saved copy when offline.
// Change the number when a file in vendor/, fonts/ or icons/ changes.
const CACHE = 'reps-v3';
const FILES = ['/', '/manifest.webmanifest', '/vendor/react.production.min.js', '/vendor/react-dom.production.min.js', '/vendor/babel.min.js', '/vendor/body3d.js', '/vendor/figure3d.js',
  '/fonts/bricolage-grotesque-var.woff2', '/fonts/familjen-grotesk-var.woff2', '/icons/apple-touch-icon.png', '/icons/icon-192.png', '/icons/icon-512.png',
  '/examples/4-day-split.csv', '/examples/5-day-split.csv', '/examples/starter-programme.csv'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('reps-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;   // backups and chat are never cached
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { if (r.ok && u.pathname === '/') { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put('/', copy))); } return r; }).catch(() => caches.match('/')));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request)));
});
