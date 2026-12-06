// Service worker: makes the site installable, keeps phone notifications working,
// powers offline music — songs a listener plays (or saves from the Offline
// shelf) are stored on the device and keep playing with no internet — and keeps
// the site frame on the device (the device-saved skeleton): the HTML shell and
// every version-stamped script, stylesheet and shell-art image is served cache-first from a
// skeleton cache named for the current build stamp, so a return visit downloads
// only a tiny version check plus live data. Files without a version stamp still
// come from the network first, and /api and media are never cached by the
// skeleton. A new build is picked up on the visitor's next natural load — the
// skeleton never forces a reload and never swaps code under an open page.
// Offline strengthening (2026-10-31): the key station art and the standalone
// app pages are precached into the shell cache at install, so they open with
// no connection even before an online visit pulls them in; unstamped
// same-origin images outside the skeleton live in a bounded
// stale-while-revalidate cache; and an offline navigation that hits nothing
// cached lands on the device frame or a branded offline page instead of a
// browser error. /api is still never intercepted, and saved songs are
// untouched.
const MUSIC = "mw-music"; // stable name on purpose: updates must never wipe saved songs
const PACK = "mw-pack"; // stable name on purpose: the offline station/TV pack lives here; updates must never wipe it either
const STAGE = "mw-music-stage"; // songs downloaded while they play wait here until the next time they start (see mediaStrategy)
const STAGE_MAX_ENTRIES = 8;
const MEDIA_SAVE_MAX = 12 * 1024 * 1024; // nothing larger is ever saved on the device (TV episodes are ~20 MB and are streamed, never stored)
const SHELL = "mw-shell-v3";
const IMAGES = "mw-images-v1"; // bounded runtime cache for unstamped same-origin images
const IMG_MAX_ENTRIES = 150; // oldest entries are evicted past this count
const IMG_MAX_ITEM = 6 * 1024 * 1024; // a single image larger than this is never stored
const KIDSTHUMBS = "mw-kidsthumbs-v1"; // bounded runtime cache for the kids app's YouTube thumbnails (cross-origin i.ytimg.com)
const KTHUMB_MAX_ENTRIES = 40; // the trending shelf ships 30 pictures; a little slack, oldest evicted past the cap
const KTHUMB_MAX_ITEM = 512 * 1024; // a video thumbnail is tens of KB; anything bigger is never stored
// --- device-saved skeleton (2026-10-30): see the skeleton section below ---
const SKEL_PREFIX = "mw-skeleton-"; // + build stamp = one generation of the frame
const SKEL_META = "mw-frame-meta"; // one JSON record naming the live generations (named outside the mw-skeleton- prefix on purpose: generation pruning must never match it)
const SKEL_HTML_KEY = "/"; // canonical key the shell HTML is stored under
const SKEL_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // backstop: re-baseline the shell weekly
// Precache the frame essentials a first visit has not pulled in yet: the
// standalone app pages and the key station art (the radio posters are
// referenced unstamped by the booth and the kids art unstamped by the kids
// app, so the skeleton rule alone cannot guarantee them on the device).
// Best-effort per file: one bad URL never fails the install, and anything
// already stored is left exactly as it is.
const PRECACHE = ["/", "/kids-app/", "/radio-app/", "/ai-app/", "/apps/",
  "/book-app/", "/books-app/", "/dating-app/", "/fans-app/", "/games-app/",
  "/jobs-app/", "/legal-app/", "/live-app/", "/shop-app/", "/studio-app/",
  "/tv-app/", "/world-app/",
  "/img/radio-promo.jpg", "/img/radio-promo-640.webp", "/img/radio-promo-1080.webp",
  "/img/kids-art-640.webp",
  "/img/tv-poster.jpg?v=1793629856", "/img/tv-poster-640.webp?v=1793629856", "/img/tv-poster-1080.webp?v=1793629856",
  // (the stamped poster URLs above name the copies the shell itself
  // references; their stamp moves with the shell stamp sweep, like every
  // stamped reference in index.html)
  "/img/icon-192.png", "/img/apple-touch-icon.png"];
async function precacheShell() {
  try {
    const cache = await caches.open(SHELL);
    await Promise.all(PRECACHE.map(async (p) => {
      const u = new URL(p, self.location.origin).href;
      try { if (await cache.match(u)) return; } catch (_) {}
      try {
        const r = await fetch(u, { cache: "no-cache" });
        if (r.ok) await cache.put(u, r);
      } catch (_) {}
    }));
  } catch (_) {}
}

// --- install-time skeleton seeding (2026-11-02): begin ---
// The skeleton generation for the current build used to fill only as the
// visitor's own loads trickled through the worker, so an interrupted
// first visit (or a generation the browser trimmed under storage
// pressure) left the next visit fetching shell files the frame should
// already hold. At install, seed the CURRENT build's generation with the
// stamped shell scripts and stylesheets the shell itself references.
// The build stamp is read from version.json at runtime (skelBuildCheck,
// the same derivation the generation naming uses) and only references
// carrying exactly that stamp are seeded, so nothing here can rot or
// pull a neighbouring build's files. This only ADDS files to the
// generation the site is already serving: it never writes the meta
// record, never prunes a generation and never stores the shell HTML
// (skelNavStrategy owns the frame and its rollover), so a page already
// open keeps running exactly what it loaded. Best-effort per file,
// exactly like precacheShell: one bad URL never fails the install, and
// anything already stored is left exactly as it is.
async function skelSeedGeneration() {
  let build = null;
  try { build = await skelBuildCheck(); } catch (_) { return; }
  let html = "";
  try {
    const r = await fetch("/", { cache: "no-cache" });
    if (!r.ok) return;
    html = await r.text();
  } catch (_) { return; }
  const urls = new Set();
  const re = /(?:src|href)="((?:\/)?(?:js|css)\/[^"]+\?v=(\d+))"/g;
  let m;
  while ((m = re.exec(html))) { if (m[2] === build) urls.add(new URL(m[1], self.location.origin).href); }
  if (!urls.size) return;
  try {
    const cache = await caches.open(SKEL_PREFIX + build);
    await Promise.all([...urls].map(async (u) => {
      try { if (await cache.match(u)) return; } catch (_) {}
      try {
        const r = await fetch(u, { cache: "no-cache" });
        if (r.ok) await cache.put(u, r);
      } catch (_) {}
    }));
  } catch (_) {}
}
// --- install-time skeleton seeding: end ---
// --- offline pack (2026-11-13): begin ---
// The station and the TV channel keep playing with no internet because
// their content is downloaded to the device ahead of time into mw-pack
// (filled by the pack manager in js/app-core.js from
// /lifeline/offline-pack.json). This cache is never versioned and never
// pruned by activation: it is the device's copy of Malik's content, and
// it only changes when the pack manager diffs a new manifest. The
// lifeline JSONs the offline players read live here too, so the grid
// and the dayparts are always on the device: the lineup, the dayparts
// and the web pool are served stale-while-revalidate, the pack manifest
// itself is network-first (the manager's diff must never chase a stale
// copy), and media the pack holds is served pack-first (fetch handler).
const PACK_JSONS_SWR = ["/lifeline/tv-lineup.json", "/lifeline/radio-dayparts.json"];
const PACK_JSON_NETFIRST = "/lifeline/offline-pack.json";
async function precachePackJsons() {
  try {
    const cache = await caches.open(PACK);
    const all = PACK_JSONS_SWR.concat([PACK_JSON_NETFIRST]);
    await Promise.all(all.map(async (p) => {
      const u = new URL(p, self.location.origin).href;
      try { if (await cache.match(u)) return; } catch (_) {}
      try {
        const r = await fetch(u, { cache: "no-cache" });
        if (r.ok) await cache.put(u, r);
      } catch (_) {}
    }));
  } catch (_) {}
}
async function lifelineJsonStrategy(e) {
  const cache = await caches.open(PACK);
  const url = e.request.url;
  if (new URL(url).pathname === PACK_JSON_NETFIRST) {
    // the pack manifest: the fresh copy wins, the stored copy is the fallback
    try {
      const net = await fetch(e.request);
      if (net.ok) { e.waitUntil(cache.put(url, net.clone())); return net; }
      throw new Error("manifest " + net.status);
    } catch (_) {
      const hit = await cache.match(url);
      if (hit) return hit;
      throw new Error("offline manifest");
    }
  }
  const hit = await cache.match(url);
  const refresh = (async () => {
    try {
      const net = await fetch(e.request);
      if (net.ok) e.waitUntil(cache.put(url, net.clone()));
      return net;
    } catch (_) { return null; }
  })();
  if (hit) { e.waitUntil(refresh); return hit; }
  const net = await refresh;
  if (net) return net;
  throw new Error("offline lifeline json");
}
async function packMediaStrategy(e) {
  // A file the pack downloaded is served from the pack: whole, from one
  // place (the one-source rule mediaStrategy documents), with the same
  // range synthesis saved songs get, so seeking works offline too.
  // Anything the pack does not hold falls through to the existing media
  // behavior, untouched.
  const url = e.request.url;
  const range = e.request.headers.get("range");
  try {
    const pack = await caches.open(PACK);
    const hit = await pack.match(url);
    if (hit) {
      if (range) return rangeResponse(await hit.blob(), range);
      return hit;
    }
  } catch (_) {}
  return mediaStrategy(e);
}
// --- offline pack: end ---
self.addEventListener("install", (e) => e.waitUntil((async () => { await precacheShell(); await precachePackJsons(); await skelSeedGeneration(); await self.skipWaiting(); })()));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  const keep = new Set([MUSIC, STAGE, SHELL, SKEL_META, IMAGES, KIDSTHUMBS, PACK]);
  const meta = await skelMetaRead();
  const metaKnown = !!(meta && meta.build);
  if (metaKnown) { keep.add(SKEL_PREFIX + meta.build); if (meta.prev) keep.add(SKEL_PREFIX + meta.prev); }
  const keys = await caches.keys();
  // skeleton caches are pruned only when the meta record says which
  // generations are current; unknown skeleton state fails safe and keeps them
  await Promise.all(keys.filter((k) => !keep.has(k) && (metaKnown || k.indexOf(SKEL_PREFIX) !== 0)).map((k) => caches.delete(k)));
  await self.clients.claim(); try{const cs=await self.clients.matchAll({type:"window",includeUncontrolled:true}); cs.forEach(c=>{try{c.postMessage({type:"MW_NEW_BUILD"})}catch(_){}});}catch(_){}
})()));

function rangeResponse(blob, range) {
  const type = blob.type || "audio/mpeg";
  const m = /bytes=(\d*)-(\d*)/.exec(range || "");
  if (!m) return new Response(blob, { headers: { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Length": String(blob.size) } });
  const start = m[1] ? +m[1] : 0;
  const end = m[2] ? Math.min(+m[2], blob.size - 1) : blob.size - 1;
  if (start >= blob.size) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + blob.size } });
  const chunk = blob.slice(start, end + 1);
  return new Response(chunk, { status: 206, headers: { "Content-Type": type, "Accept-Ranges": "bytes", "Content-Range": "bytes " + start + "-" + end + "/" + blob.size, "Content-Length": String(chunk.size) } });
}

async function trimMusic(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length > 60) for (const k of keys.slice(0, keys.length - 60)) await cache.delete(k);
  } catch (_) {}
}

// A file that is playing must keep coming from ONE place. Chrome treats a
// stream whose first bytes came from the network and whose later bytes come
// from a copy this worker built as a broken stream and stops the player
// (PIPELINE_ERROR_READ, reproduced 2026-11-11: every MW TV episode file and
// any song a listener joined part-way through). So a song that is downloaded
// in the background while it plays is parked in STAGE, and only moved into
// the saved-songs cache the next time that song STARTS (a request with no
// range, or a range from byte 0). A stream already running never changes
// source. Files over MEDIA_SAVE_MAX are streamed only: before this, each
// range request for a ~20 MB TV episode started another full download of
// it and stored it in the saved-songs cache.
const stageBusy = new Set(); // urls with a background download in flight (per worker life)
async function stageSong(url) {
  if (stageBusy.has(url)) return;
  stageBusy.add(url);
  try {
    const stage = await caches.open(STAGE);
    if (await stage.match(url)) return;
    const full = await fetch(url);
    if (!full.ok || full.status !== 200) return;
    const len = +full.headers.get("content-length") || 0;
    if (!len || len > MEDIA_SAVE_MAX) return;
    await stage.put(url, full);
    const keys = await stage.keys();
    if (keys.length > STAGE_MAX_ENTRIES) for (const k of keys.slice(0, keys.length - STAGE_MAX_ENTRIES)) await stage.delete(k);
  } catch (_) {} finally { stageBusy.delete(url); }
}
async function promoteStaged(url, cache) {
  try {
    const stage = await caches.open(STAGE);
    const staged = await stage.match(url);
    if (!staged) return;
    await cache.put(url, staged);
    await stage.delete(url);
    await trimMusic(cache);
  } catch (_) {}
}

async function mediaStrategy(e) {
  const url = e.request.url;
  const range = e.request.headers.get("range");
  const cache = await caches.open(MUSIC);
  const atStart = !range || /^bytes=0-/.test(range);
  if (atStart) await promoteStaged(url, cache);
  const hit = await cache.match(url);
  if (hit) {
    if (range) return rangeResponse(await hit.blob(), range);
    return hit;
  }
  try {
    const net = await fetch(e.request);
    if (net.ok && !range) {
      const len = +net.headers.get("content-length") || 0;
      if (!len || len < MEDIA_SAVE_MAX) e.waitUntil(cache.put(url, net.clone()).then(() => trimMusic(cache)));
    } else if (net.ok && range) {
      // the player asked for a range: quietly fetch the whole song for
      // next time — into STAGE, never into the stream that is playing
      const m = /\/(\d+)\s*$/.exec(net.headers.get("content-range") || "");
      const total = m ? +m[1] : 0;
      const conn = (typeof navigator!=="undefined" && navigator.connection) || null;
      const slow = conn && (conn.saveData || /^(slow-2g|2g|3g)$/.test(conn.effectiveType||""));
      if (total && total <= MEDIA_SAVE_MAX && !slow) e.waitUntil(stageSong(url));
    }
    return net;
  } catch (_) {
    return new Response("", { status: 504, statusText: "Offline and not saved" });
  }
}

function offlinePage() {
  const html = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\">" +
    "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
    "<title>Meechie's World — Offline</title>" +
    "<style>body{margin:0;background:#0b0b0d;color:#e9e2d0;font-family:Georgia,'Times New Roman',serif;display:flex;min-height:100vh;align-items:center;justify-content:center;text-align:center;padding:24px;box-sizing:border-box}" +
    ".c{max-width:420px}h1{color:#d4af37;letter-spacing:.14em;font-size:22px;margin:0 0 6px}p{line-height:1.55;color:#bdb49c}a{display:inline-block;margin-top:16px;padding:11px 22px;border:1px solid #d4af37;border-radius:999px;color:#d4af37;text-decoration:none;letter-spacing:.08em}</style></head>" +
    "<body><div class=\"c\"><div style=\"font-size:44px\">👑</div><h1>MEECHIE'S WORLD</h1>" +
    "<p>You are offline right now. The site lives on this device — your saved songs still play — and everything live comes back the moment you reconnect.</p>" +
    "<a href=\"/\">TRY AGAIN</a></div></body></html>";
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function navStrategy(e) {
  const cache = await caches.open(SHELL);
  try {
    const net = await fetch(e.request);
    if (net.ok) e.waitUntil(cache.put(e.request.url, net.clone()));
    return net;
  } catch (_) {
    const hit = await cache.match(e.request.url);
    if (hit) return hit;
    // a navigation away to another site is not ours to answer for
    if (new URL(e.request.url).origin !== self.location.origin) throw new Error("offline");
    const skel = await skelHtmlLookup(await skelMetaRead());
    if (skel) return skel;
    const root = await cache.match(self.location.origin + "/");
    if (root) return root;
    return offlinePage();
  }
}

async function shellStrategy(e) {
  const cache = await caches.open(SHELL);
  try {
    const net = await fetch(e.request);
    if (net.ok) e.waitUntil(cache.put(e.request.url, net.clone()));
    return net;
  } catch (_) {
    const hit = await cache.match(e.request.url);
    if (hit) return hit;
    throw new Error("offline");
  }
}

// --- bounded runtime image cache: begin ---
// Unstamped same-origin images outside the skeleton (book and shop art,
// promo stills) are served stale-while-revalidate from a bounded cache:
// instant repeat views and an offline copy, with a hard entry cap, a
// per-item size cap and oldest-first eviction, so this cache can never
// grow without limit. The key station art is NOT served from here: it
// stays network-first (shellStrategy) and precached, so a new poster is
// never held back by a stale copy.
function isKeyArt(pathname) {
  const b = pathname.slice(pathname.lastIndexOf("/") + 1);
  return b.indexOf("radio-promo") === 0 || b.indexOf("tv-poster") === 0 || b === "kids-art.jpg";
}

async function trimImages(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length > IMG_MAX_ENTRIES) for (const k of keys.slice(0, keys.length - IMG_MAX_ENTRIES)) await cache.delete(k);
  } catch (_) {}
}

async function imageStrategy(e) {
  const cache = await caches.open(IMAGES);
  const hit = await cache.match(e.request.url);
  const refresh = (async () => {
    try {
      const net = await fetch(e.request);
      if (net.ok) {
        const len = +net.headers.get("content-length") || 0;
        if (!len || len <= IMG_MAX_ITEM) e.waitUntil(cache.put(e.request.url, net.clone()).then(() => trimImages(cache)));
      }
      return net;
    } catch (_) { return null; }
  })();
  if (hit) { e.waitUntil(refresh); return hit; }
  const net = await refresh;
  if (net) return net;
  throw new Error("offline image");
}
// --- bounded runtime image cache: end ---

// --- kids thumbnails: begin ---
// The kids app's pictures live on i.ytimg.com (cross-origin), so the
// same-origin image cache above can never hold them. This cache-first
// store keeps the trending shelf's 30 thumbnails (and any other kids
// video picture the app shows) on the device, so the shelf still
// browses with no signal. Strictly bounded: hard entry cap with
// oldest-first eviction and a per-item size cap. ONLY i.ytimg.com
// image requests are ever routed here — no other cross-origin traffic
// is intercepted, and /api stays untouched as everywhere in this file.
async function trimKthumbs(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length > KTHUMB_MAX_ENTRIES) for (const k of keys.slice(0, keys.length - KTHUMB_MAX_ENTRIES)) await cache.delete(k);
  } catch (_) {}
}

async function kthumbStrategy(e) {
  const cache = await caches.open(KIDSTHUMBS);
  const hit = await cache.match(e.request.url);
  const refresh = (async () => {
    try {
      const net = await fetch(e.request);
      if (net.ok || net.type === "opaque") {
        const len = +net.headers.get("content-length") || 0;
        if (!len || len <= KTHUMB_MAX_ITEM) e.waitUntil(cache.put(e.request.url, net.clone()).then(() => trimKthumbs(cache)));
      }
      return net;
    } catch (_) { return null; }
  })();
  if (hit) { e.waitUntil(refresh); return hit; }
  const net = await refresh;
  if (net) return net;
  throw new Error("offline thumbnail");
}
// --- kids thumbnails: end ---

// --- device-saved skeleton: begin ---
// The frame (HTML shell + version-stamped scripts, styles and shell art) lives on the
// device in a cache named mw-skeleton-<build>. The build stamp comes from
// version.json, whose build field always equals the js/dj.js?v= stamp in
// the shell (the invariant the site monitor enforces), so a cached frame
// is served only while it is exactly the frame the site is serving now.
async function skelMetaRead() {
  try {
    const c = await caches.open(SKEL_META);
    const r = await c.match("/__meta__");
    if (!r) return null;
    return await r.json();
  } catch (_) { return null; }
}

async function skelMetaWrite(meta) {
  try {
    const c = await caches.open(SKEL_META);
    await c.put("/__meta__", new Response(JSON.stringify(meta), { headers: { "Content-Type": "application/json" } }));
  } catch (_) {}
}

async function skelBuildCheck() {
  // the tiny version check: version.json is 41 bytes and served no-store
  const r = await fetch("/version.json", { cache: "no-store" });
  if (!r.ok) throw new Error("version check " + r.status);
  const v = await r.json();
  const b = v && v.build != null ? String(v.build) : "";
  if (!b) throw new Error("version check: no build stamp");
  return b;
}

async function skelGens(meta) {
  // the generations to consult, newest first: the meta record is the hint,
  // the caches actually on the device are the ground truth (if the meta
  // record is ever lost, the surviving generations are still found)
  const names = [];
  if (meta && meta.build) names.push(SKEL_PREFIX + meta.build);
  if (meta && meta.prev && meta.prev !== meta.build) names.push(SKEL_PREFIX + meta.prev);
  try {
    const keys = await caches.keys();
    const found = keys.filter((k) => k.indexOf(SKEL_PREFIX) === 0).sort().reverse();
    for (let i = 0; i < found.length && names.length < 3; i++) if (names.indexOf(found[i]) < 0) names.push(found[i]);
  } catch (_) {}
  return names;
}

async function skelHtmlLookup(meta) {
  const names = await skelGens(meta);
  for (let i = 0; i < names.length; i++) {
    try {
      const c = await caches.open(names[i]);
      const hit = await c.match(SKEL_HTML_KEY);
      if (hit) return hit;
    } catch (_) {}
  }
  return null;
}

async function skelStoreHtml(build, response, prevMeta) {
  const cache = await caches.open(SKEL_PREFIX + build);
  await cache.put(SKEL_HTML_KEY, response);
  let prev = null;
  if (prevMeta && prevMeta.build && prevMeta.build !== build) prev = prevMeta.build;
  else if (prevMeta && prevMeta.prev && prevMeta.prev !== build) prev = prevMeta.prev;
  const keys0 = await caches.keys();
  if (!prev) {
    // the meta record was lost somewhere along the way: the newest
    // surviving generation stays on as the previous one, not the bin
    const others = keys0.filter((k) => k.indexOf(SKEL_PREFIX) === 0 && k !== SKEL_PREFIX + build).sort().reverse();
    if (others.length) prev = others[0].slice(SKEL_PREFIX.length);
  }
  await skelMetaWrite({ build: build, prev: prev, htmlAt: Date.now() });
  // the old skeleton is discarded: keep the new generation and one previous
  // (a page opened before the update may still ask the previous generation
  // for a stamped file, and it must get the copy its own frame referenced)
  const keep = new Set([SKEL_PREFIX + build]);
  if (prev) keep.add(SKEL_PREFIX + prev);
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.indexOf(SKEL_PREFIX) === 0 && !keep.has(k)).map((k) => caches.delete(k)));
}

async function skelOfflineNav(e) {
  const cache = await caches.open(SHELL);
  return (await cache.match(e.request.url)) || (await cache.match(self.location.origin + "/")) || offlinePage();
}

async function skelNavStrategy(e) {
  const meta = await skelMetaRead();
  let build = null;
  try { build = await skelBuildCheck(); } catch (_) { build = null; }
  if (build && meta && meta.build === build) {
    const cached = await skelHtmlLookup(meta);
    if (cached && Date.now() - (meta.htmlAt || 0) < SKEL_MAX_AGE) return cached; // frame served from the device
    if (cached) {
      // weekly backstop: re-baseline once from the network, else keep the copy
      try {
        const net = await fetch(e.request);
        if (net.ok) { e.waitUntil(skelStoreHtml(build, net.clone(), meta)); return net; }
      } catch (_) {}
      return cached;
    }
    try {
      const net = await fetch(e.request);
      if (net.ok) e.waitUntil(skelStoreHtml(build, net.clone(), meta));
      return net;
    } catch (_) { return skelOfflineNav(e); }
  }
  if (build) {
    // a new build is out (or the first skeleton visit): the fresh frame is
    // fetched on this natural load and the generation rolls over; pages
    // already open keep running exactly what they loaded
    try {
      const net = await fetch(e.request);
      if (net.ok) { e.waitUntil(skelStoreHtml(build, net.clone(), meta)); return net; }
      const cached = await skelHtmlLookup(meta);
      if (cached) return cached;
      return net;
    } catch (_) {
      const cached = await skelHtmlLookup(meta);
      if (cached) return cached;
      return skelOfflineNav(e);
    }
  }
  // no signal for the version check: the device frame if there is one,
  // otherwise the pre-skeleton navigation behavior
  const cached = await skelHtmlLookup(meta);
  if (cached) return cached;
  return navStrategy(e);
}

function skelStamped(url) {
  // only files the site versions with a ?v= stamp may be served cache-first;
  // a stamped URL never changes under its stamp (the site serves /js and
  // /css as immutable, and stamped shell art under /img joins them under
  // the same invariant), so the exact URL is the version key. Unstamped
  // /img still goes network-first in the fetch handler below: member
  // photos and other changing images are never frozen by this rule
  if (url.origin !== self.location.origin) return false;
  if (url.pathname.indexOf("/js/") !== 0 && url.pathname.indexOf("/css/") !== 0 && url.pathname.indexOf("/img/") !== 0 && url.pathname.indexOf("/fonts/") !== 0) return false;
  const v = url.searchParams.get("v");
  return !!v && /^\d+$/.test(v);
}

async function skelAssetStrategy(e) {
  const meta = await skelMetaRead();
  const gens = await skelGens(meta);
  if (!gens.length) return shellStrategy(e); // no generation yet: pre-skeleton behavior
  for (let i = 0; i < gens.length; i++) {
    try {
      const c = await caches.open(gens[i]);
      const hit = await c.match(e.request.url);
      if (hit) {
        if (i > 0) e.waitUntil((async () => { try { const cur = await caches.open(gens[0]); await cur.put(e.request.url, hit.clone()); } catch (_) {} })());
        return hit;
      }
    } catch (_) {}
  }
  // legacy bridge: copies the pre-skeleton worker saved in SHELL stay usable
  try {
    const legacy = await caches.open(SHELL);
    const hit = await legacy.match(e.request.url);
    if (hit) return hit;
  } catch (_) {}
  const net = await fetch(e.request);
  if (net.ok) e.waitUntil((async () => { try { const c = await caches.open(gens[0]); await c.put(e.request.url, net.clone()); } catch (_) {} })());
  return net;
}
// --- device-saved skeleton: end ---

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  let url;
  try { url = new URL(e.request.url); } catch (_) { return; }
  // live data is never intercepted and never cached: it goes straight to
  // the network, exactly as it always has
  if (url.origin === self.location.origin && url.pathname.indexOf("/api/") === 0) return;
  const isMedia = e.request.destination === "audio" || e.request.destination === "video" || e.request.headers.get("x-mw-save") === "1" || url.pathname.indexOf("/m/") === 0;
  if (isMedia) {
    if (url.origin === self.location.origin && (url.pathname.indexOf("/media/") === 0 || url.pathname.indexOf("/lifeline/audio/") === 0)) { e.respondWith(packMediaStrategy(e)); return; }
    e.respondWith(mediaStrategy(e)); return;
  }
  if (url.origin === self.location.origin && (PACK_JSONS_SWR.indexOf(url.pathname) >= 0 || url.pathname === PACK_JSON_NETFIRST)) { e.respondWith(lifelineJsonStrategy(e)); return; }
  if (e.request.mode === "navigate") {
    if (url.origin === self.location.origin && (url.pathname === "/" || url.pathname === "/index.html")) e.respondWith(skelNavStrategy(e));
    else e.respondWith(navStrategy(e));
    return;
  }
  if (skelStamped(url)) { e.respondWith(skelAssetStrategy(e)); return; }
  if (e.request.destination === "image" && url.hostname === "i.ytimg.com") { e.respondWith(kthumbStrategy(e)); return; }
  if (e.request.destination === "image" && url.origin === self.location.origin && !e.request.headers.get("range") &&
      (url.pathname.indexOf("/img/") === 0 || url.pathname.indexOf("/media/") === 0) && !isKeyArt(url.pathname)) { e.respondWith(imageStrategy(e)); return; }
  if (url.origin === self.location.origin && (url.pathname.indexOf("/js/") === 0 || url.pathname.indexOf("/img/") === 0 || /\.(css|webmanifest)$/.test(url.pathname))) e.respondWith(shellStrategy(e));
});
// phone notifications (see js/push.js and functions/api/push.js)
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil(self.registration.showNotification(d.title || "Meechie's World", { body: d.body || "You have something new", icon: "/img/icon-192.png", badge: "/img/icon-192.png", tag: d.tag || "mw", renotify: true, data: { url: d.url || "/" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) if (c.url.startsWith(self.location.origin)) { c.focus(); return c.navigate ? c.navigate(url) : null; }
    return self.clients.openWindow(url);
  }));
});
