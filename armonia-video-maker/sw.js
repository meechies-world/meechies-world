/* Armonia — service worker.
   App-shell cache only. It never caches videos, photos or keys.
   The key stays in the browser's localStorage, never in a cache. */
const CACHE = "armonia-video-v1";
const SHELL = [
  "/armonia-video-maker/",
  "/armonia-video-maker/manifest.webmanifest",
  "/img/icon-192.png",
  "/img/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  /* Never cache API calls, uploads or generated video. */
  if (url.hostname.includes("runwayml.com") || event.request.method !== "GET") return;
  if (url.origin !== self.location.origin) return; /* Only the same-origin app shell is cached -- the R2 demo video streams, never cached. */
  if (url.pathname.startsWith("/media/")) return; /* videos stream, not cached */
  event.respondWith(
    caches.match(event.request).then(
      (hit) => hit || fetch(event.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return res;
      })
    )
  );
});
