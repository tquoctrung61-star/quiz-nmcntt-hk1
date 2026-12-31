// Chạy offline cho study.html. Phạm vi đăng ký là "./study" nên không đụng tới quiz ở index.html.
const VERSION = '6abe6d95';
const CACHE = 'lat-the-' + VERSION;
const FILES = [
  './study.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './jszip.min.js',
  './study/app.js?v=6abe6d95',
  './study/backup.js?v=6abe6d95',
  './study/extract.js?v=6abe6d95',
  './study/fsrs.js?v=6abe6d95',
  './study/read.js?v=6abe6d95',
  './study/schedule.js?v=6abe6d95',
  './study/stats.js?v=6abe6d95',
  './study/store.js?v=6abe6d95',
  './study/style.css?v=6abe6d95',
  './study/text.js?v=6abe6d95',
  './study/fonts/be-vietnam-pro-latin-400-normal.woff2',
  './study/fonts/be-vietnam-pro-latin-600-normal.woff2',
  './study/fonts/be-vietnam-pro-vietnamese-400-normal.woff2',
  './study/fonts/be-vietnam-pro-vietnamese-600-normal.woff2',
  './study/fonts/phudu-latin-wght-normal.woff2',
  './study/fonts/phudu-vietnamese-wght-normal.woff2'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))),
  );
});
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((n) => n.startsWith('lat-the-') && n !== CACHE).map((n) => caches.delete(n)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
async function fresh(request) {
  const response = await fetch(request);
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // trang: lấy bản mới trước, mất mạng mới dùng bản đã lưu; file khác: có sẵn thì dùng luôn
  e.respondWith(
    request.mode === 'navigate'
      ? fresh(request).catch(() => caches.match('./study.html', { ignoreSearch: true }))
      : caches.match(request).then((hit) => hit || fresh(request)),
  );
});
