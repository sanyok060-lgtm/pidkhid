/* Підхід — service worker.
   Кожен деплой: підняти VERSION. Тоді iOS побачить новий sw.js,
   завантажить нову копію файлів і покаже банер оновлення. */
const VERSION = '0.4.4';
const CACHE = 'pidkhid-v' + VERSION;
const ASSETS = [
  './',
  './index.html',
  './diag.html',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './bg/test-bg.jpg',
  './media/keepawake.mp4'
];

self.addEventListener('install', (event) => {
  // Беремо файли з мережі в обхід HTTP-кешу GitHub Pages (max-age=600).
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'reload' })).then((res) => {
            if (!res.ok) throw new Error(url + ' → HTTP ' + res.status);
            return cache.put(url, res);
          })
        )
      )
    )
  );
  // skipWaiting не викликаємо: оновлення застосовується лише з дозволу користувача.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k.startsWith('pidkhid-') && k !== CACHE) // чужі кеші на github.io не чіпаємо
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'SKIP_WAITING') self.skipWaiting();
  if (msg.type === 'GET_VERSION' && event.source) {
    event.source.postMessage({ type: 'VERSION', version: VERSION, cache: CACHE });
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // Офлайн-перше: сторінка завжди відкривається з кешу. diag.html — окрема сторінка діагностики екрана.
    const page = url.pathname.endsWith('/diag.html') ? './diag.html' : './index.html';
    event.respondWith(
      caches.open(CACHE)
        .then((cache) => cache.match(page))
        .then((res) => res || fetch(req))
    );
    return;
  }
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(req, { ignoreSearch: true }))
      .then((res) => res || fetch(req))
  );
});
