// Chạy offline cho study.html. Phạm vi đăng ký là "./study" nên không đụng tới quiz ở index.html.
const VERSION = '64243771';
const CACHE = 'lat-the-' + VERSION;
const FILES = [
  './study.html',
  './manifest.webmanifest',
  './icons/icon.svg',
  './jszip.min.js',
  './pdf.min.js',
  './pdf.worker.min.js',
  './study/app.js?v=64243771',
  './study/backup.js?v=64243771',
  './study/connect.js?v=64243771',
  './study/drive.js?v=64243771',
  './study/extract.js?v=64243771',
  './study/fsrs.js?v=64243771',
  './study/local.js?v=64243771',
  './study/read.js?v=64243771',
  './study/schedule.js?v=64243771',
  './study/stats.js?v=64243771',
  './study/store.js?v=64243771',
  './study/style.css?v=64243771',
  './study/text.js?v=64243771'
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
