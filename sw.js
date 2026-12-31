/* 오프라인 캐시 — 파일을 하나라도 고치면 CACHE 이름을 올려야 새 버전이 전달된다 */
const CACHE = 'moneyfit-v2.5.1';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/app.css', './css/themes.css', './fonts/mf-450.woff2', './fonts/mf-700.woff2',
  ...['lang', 'util', 'holiday', 'term', 'quick', 'store', 'gdrive', 'icons', 'charts', 'xlsx', 'app', 'dates', 'forms', 'assets', 'ways', 'mile', 'filein', 'paste'].map(f => `./js/${f}.js`),
  './img/grain.webp', ...['en', 'ja', 'zh', 'vi'].map(l => `./js/lang/${l}.js`),
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];

// 테마 사진은 버전이 올라가도 다시 받지 않게 따로 모아 둔다. 사진을 바꾸면 파일 이름을 바꾼다. 목록에서 빠진 사진은 지운다. 받지 못해도 설치는 끝나고, 그 자리는 테마 색으로 보인다
const PICS = 'moneyfit-pics-1', PHOTOS = ['tree', 'dawn', 'jeju', 'rock', 'reed', 'mount', 'han', 'dusk', 'sunset', 'sky', 'sea', 'river', 'pond', 'bamboo', 'bird', 'walk', 'eave', 'hanok', 'moon', 'star', 'snow'].flatMap(n => [`./img/t-${n}.webp`, `./img/h-${n}.webp`]);
const pics = () => caches.open(PICS).then(c => c.keys().then(ks => Promise.all(ks.filter(r => !PHOTOS.includes('./img/' + r.url.split('/').pop())).map(r => c.delete(r)))).then(() => c)).then(c => Promise.all(PHOTOS.map(u => c.match(u).then(hit => hit || c.add(u).catch(() => {})))));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('moneyfit') && k !== CACHE && k !== PICS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'pics') e.waitUntil(pics()); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(req, { ignoreSearch: true })).then(hit => hit || (/\/img\/[th]-/.test(req.url) ? caches.open(PICS).then(c => c.match(req, { ignoreSearch: true })) : null)).then(hit => hit || fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
