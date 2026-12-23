// L'app s'ouvre aussi hors connexion. Les données ne passent jamais par ici.
const CACHE = 'ledger-2f7cfc417fb4', FILES = ["./","core.js","app.js","style.css","core-shim.js","ops.js","github.js","main.js","manifest.webmanifest","icon.png","vendor/lightweight-charts.js","vendor/sql-wasm.js","vendor/sql-wasm-browser.wasm"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('ledger-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method === 'GET' && u.origin === location.origin) e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
