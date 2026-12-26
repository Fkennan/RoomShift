// Keeps the app working without a connection. Change VERSION whenever you change a file.
const VERSION = 'roomshift-16';
const SHELL = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', ...['app', 'books', 'catalog', 'engine', 'news', 'plan', 'prompt', 'live', 'geo', 'path', 'scan', 'coach', 'brain', 'seg', 'classes', 'objects', 'outline', 'furniture', 'rooms', 'decor', 'furniture-more', 'variants', 'recognise', 'vocab', 'crops', 'naming', 'ideas', 'idea-list', 'place', 'shell', 'ring', 'fix', 'marks', 'editor', 'scanfix', 'keep', 'build3d', 'builder'].map(f => `js/${f}.js`), 'vendor/three/three.js', 'fonts/caslon.woff2', 'fonts/hanken-400.woff2', 'fonts/hanken-500.woff2', 'fonts/hanken-600.woff2', 'vendor/ort/ort.wasm.min.mjs', 'vendor/ort/ort-wasm-simd-threaded.mjs'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('roomshift-') && n !== VERSION && n !== 'roomshift-models').map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  // the 3D pictures and models only change with VERSION, so once here they are never fetched again
  const kept = u.origin === location.origin && u.pathname.includes('/assets/3d/') ? caches.open(VERSION).then(c => c.match(e.request)) : Promise.resolve();
  if (u.origin === location.origin) e.respondWith(kept.then(k => k || fetch(e.request, e.request.mode === 'navigate' ? undefined : { cache: 'no-cache' }).then(r => { // no-cache: never mix files of two versions
    if (!r.ok || r.redirected || r.headers.has('cross-origin-embedder-policy')) return r; // hosts that ignore the _headers file: add the same two headers here
    const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); return new Response(r.body, { status: r.status, headers: h });
  }).then(r => { if (r.ok) { const k = r.clone(); caches.open(VERSION).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))))); 
});
