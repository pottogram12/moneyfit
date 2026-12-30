/* 오프라인 캐시 — 파일을 하나라도 고치면 CACHE 이름을 올려야 새 버전이 전달된다 */
const CACHE = 'moneyfit-v2.4.1';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './fonts/mf-450.woff2', './fonts/mf-700.woff2',
  ...['util', 'holiday', 'term', 'quick', 'store', 'gdrive', 'icons', 'charts', 'xlsx', 'app', 'forms', 'assets', 'filein', 'paste'].map(f => `./js/${f}.js`),
  './img/grain.webp',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('moneyfit') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(hit => hit || fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
