// Keeps the app working without a connection. Change VERSION whenever you change a file.
const VERSION = 'roomshift-14';
const SHELL = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', ...['app', 'books', 'catalog', 'engine', 'news', 'plan', 'prompt', 'live', 'geo', 'path', 'scan', 'coach', 'brain', 'seg', 'classes', 'objects', 'outline', 'furniture', 'rooms', 'decor', 'furniture-more', 'variants', 'recognise', 'vocab', 'crops', 'naming', 'ideas', 'idea-list', 'place'].map(f => `js/${f}.js`), 'vendor/ort/ort.wasm.min.mjs', 'vendor/ort/ort-wasm-simd-threaded.mjs'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('roomshift-') && n !== VERSION && n !== 'roomshift-models').map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(fetch(e.request).then(r => {
    if (!r.ok || r.redirected || r.headers.has('cross-origin-embedder-policy')) return r; // hosts that ignore the _headers file: add the same two headers here
    const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); return new Response(r.body, { status: r.status, headers: h });
  }).then(r => { if (r.ok) { const k = r.clone(); caches.open(VERSION).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
