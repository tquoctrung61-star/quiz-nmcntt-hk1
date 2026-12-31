// Chạy offline cho study.html. Phạm vi đăng ký là "./study" nên không đụng tới quiz ở index.html.
const VERSION = '9912991c';
const CACHE = 'lat-the-' + VERSION;
const FILES = [
  './study.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './jszip.min.js',
  './study/app.js?v=9912991c',
  './study/backup.js?v=9912991c',
  './study/extract.js?v=9912991c',
  './study/fsrs.js?v=9912991c',
  './study/read.js?v=9912991c',
  './study/schedule.js?v=9912991c',
  './study/stats.js?v=9912991c',
  './study/store.js?v=9912991c',
  './study/style.css?v=9912991c',
  './study/text.js?v=9912991c'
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
