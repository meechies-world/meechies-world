/* Armonia — service worker.
   App-shell cache only. It never caches videos, photos or keys.
   The key stays in the browser's localStorage, never in a cache. */
const CACHE = "armonia-video-v2";
/* All pages on this site share ONE cache store, so only ever delete our own
   old "armonia-video-*" caches -- never the main site's radio/TV packs. */
const OWN = "armonia-video-";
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
      Promise.all(keys.filter((k) => k.indexOf(OWN) === 0 && k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  /* Never cache API calls, uploads or generated video. */
  if (url.hostname.includes("runwayml.com") || event.request.method !== "GET") return;
  if (url.origin !== self.location.origin) return; /* Only the same-origin app shell is cached -- the R2 demo video streams, never cached. */
  if (url.pathname.startsWith("/media/")) return; /* videos stream, not cached */
  const save = (res) => {
    if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((cache) => cache.put(event.request, copy)); }
    return res;
  };
  /* The page itself: network first so updates reach phones; saved copy only when offline. */
  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).then(save).catch(() =>
      caches.match(event.request).then((hit) => hit || caches.match("/armonia-video-maker/"))));
    return;
  }
  event.respondWith(
    caches.match(event.request).then((hit) => hit || fetch(event.request).then(save))
  );
});
