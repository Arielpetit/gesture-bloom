// Gesture Bloom service worker.
// - App shell: network-first, so new deploys show up; cached copy when offline.
// - Hashed assets, MediaPipe runtime, images: cache-first (they never change under the same URL).
// - Audio/video are never touched: media elements use Range requests, and a cached
//   full (200) reply to a Range request makes Safari/iOS refuse to play the song.
const VERSION = 'v2'; // bump to drop old caches (v1 could hold mp3s)
const SHELL = `shell-${VERSION}`;
const STATIC = `static-${VERSION}`;
const PRECACHE = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // Songs saved by the page (src/lib/songCache.ts) live in "music-*" caches: keep them.
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, STATIC].includes(k) && !k.startsWith('music-')).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isStatic = (url) =>
  url.pathname.startsWith('/assets/') ||
  url.pathname.startsWith('/mediapipe/') ||
  /\.(png|jpe?g|webp|svg|woff2?)$/.test(url.pathname);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  // Let the browser stream media straight from the network.
  if (req.destination === 'audio' || req.destination === 'video' || req.headers.has('range')) return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin && isStatic(url)) {
    event.respondWith(
      caches.match(req).then((hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.status === 200) {
            const copy = res.clone();
            caches.open(STATIC).then((c) => c.put(req, copy));
          }
          return res;
        }),
      ),
    );
    return;
  }

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put('/', copy));
          return res;
        })
        .catch(() => caches.match('/')),
    );
  }
});
