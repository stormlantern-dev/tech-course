// The course's Service Worker: keeps the files of a build in Cache Storage,
// so a returning visitor downloads them once, not on every visit.
//
// Every file the page loads apart from index.html has a name that changes
// with its content (scripts/build-site.nu: app-<h>/, fonts-<h>/,
// vendor/<name>-<h>/, distros/course-<h>.erofs). Those are served
// cache-first and kept: a name never means other bytes. index.html is
// network-first (a deploy is seen at once), with the cached copy when the
// network fails, so a course that was visited once also starts offline.
//
// The image is read with Range requests (a head read, then the rest;
// NOTES.md, "The image"). The cache holds the whole file; a range is cut
// from it. On a miss the whole file is fetched once, without a Range, and
// every range waits for it.
//
// After a good boot the page sends { type: "keep", dirs: [...] }: the
// names of its build, and the cache drops other builds' files.
//
// GitHub Pages' HTTP cache keeps files for 10 minutes only and every
// deploy changes every ETag (NOTES.md, "How GitHub Pages caches"), so
// without this a visit downloads the ~25 MB (Nushell) or ~90 MB (Go) again.
//
// Tracks whose runtime needs SharedArrayBuffer (Rust: wali.js) must be
// cross-origin isolated, and GitHub Pages cannot send the headers for that.
// build-site.nu sets ISOLATE for them: this worker then adds COOP and COEP
// to every response it serves in its scope, the page's included. COEP is
// "credentialless", so the blog's page counter (a cross-origin script)
// still loads; Safari does not know that value, so it gets "require-corp",
// which blocks the counter but isolates the page.
const ISOLATE = false;
const COEP = /Safari\//.test(self.navigator.userAgent) && !/Chrome\/|Chromium\/|Firefox\//.test(self.navigator.userAgent) ? "require-corp" : "credentialless";
const CACHE = "course-files-v1";
const SCOPE = new URL(self.registration.scope).pathname; // e.g. /lessons/go/
const HASHED = /^(app-[0-9a-f]{12}\/|fonts-[0-9a-f]{12}\/|vendor\/[a-z0-9-]+-[0-9a-f]{12}\/|distros\/[a-z]+-[0-9a-f]{12}\.(erofs|cpio|cpio\.gz)$)/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(SCOPE)) return;
  const rel = url.pathname.slice(SCOPE.length);
  if (HASHED.test(rel)) e.respondWith(hashed(req, url).then(isolate));
  else if (req.mode === "navigate" && (rel === "" || rel === "index.html")) e.respondWith(page(req, url).then(isolate));
  else if (ISOLATE) e.respondWith(fetch(req).then(isolate));
});

// The response with the isolation headers (ISOLATE only).
function isolate(res) {
  if (!ISOLATE || res.type === "opaque" || res.type === "opaqueredirect" || res.status === 0) return res;
  const headers = new Headers(res.headers);
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", COEP);
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

self.addEventListener("message", (e) => {
  if (e.data?.type === "keep" && Array.isArray(e.data.dirs)) e.waitUntil(keepOnly(e.data.dirs));
});

// index.html: the network first, the cached copy without a network.
// Always asked of the server (no-cache: a 304 when nothing changed), not
// the browser's HTTP cache: Pages lets that keep index.html for 10
// minutes, and with an old index.html's files all in this cache, the old
// build would keep booting after a deploy.
async function page(req, url) {
  const key = url.origin + SCOPE;
  try {
    // A reload stays a reload (unconditional), as the browser meant it.
    const res = await fetch(url.href, { cache: req.cache === "reload" ? "reload" : "no-cache", credentials: "same-origin" });
    if (res.ok) (await caches.open(CACHE)).put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await (await caches.open(CACHE)).match(key);
    if (hit) return hit;
    throw err;
  }
}

// One download per file, shared by the requests that wait for it.
const inflight = new Map();
function download(key) {
  let p = inflight.get(key);
  if (!p) {
    p = (async () => {
      const res = await fetch(key, { cache: "no-store" });
      if (res.status !== 200) return res; // e.g. 404 after a deploy: not cached
      const cache = await caches.open(CACHE);
      await cache.put(key, res.clone());
      return (await cache.match(key)) ?? res;
    })().finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  return p;
}

async function hashed(req, url) {
  const key = url.origin + url.pathname; // no query: the name is the version
  const range = req.headers.get("range");
  const cache = await caches.open(CACHE);
  let res = await cache.match(key);
  if (!res) {
    if (!range) {
      // Fill the cache and answer from the same download.
      res = await download(key);
      return res.clone();
    }
    res = await download(key);
    if (res.status !== 200) return res;
  }
  return range ? slice(res.clone(), range) : res;
}

// A 206 answer for "bytes=a-b", "bytes=a-" or "bytes=-n" from a whole file.
async function slice(res, range) {
  const blob = await res.blob();
  const size = blob.size;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m || (m[1] === "" && m[2] === "")) return new Response(blob, { status: 200, headers: res.headers });
  let start = m[1] === "" ? size - Number(m[2]) : Number(m[1]);
  let end = m[1] === "" || m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start < 0) start = 0;
  if (start > end || start >= size) {
    return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
  }
  const headers = new Headers({
    "Content-Type": res.headers.get("Content-Type") ?? "application/octet-stream",
    "Content-Range": `bytes ${start}-${end}/${size}`,
    "Content-Length": String(end - start + 1),
    "Accept-Ranges": "bytes",
  });
  return new Response(blob.slice(start, end + 1), { status: 206, headers });
}

// Drop the files of other builds (kept: this build's directories, the page).
async function keepOnly(dirs) {
  const cache = await caches.open(CACHE);
  const keep = dirs.map((d) => SCOPE + d);
  for (const req of await cache.keys()) {
    const p = new URL(req.url).pathname;
    if (p === SCOPE || !p.startsWith(SCOPE)) continue;
    if (!keep.some((k) => p.startsWith(k))) await cache.delete(req);
  }
  // Earlier versions of this worker's cache.
  for (const name of await caches.keys()) if (name !== CACHE && name.startsWith("course-files-")) await caches.delete(name);
}
