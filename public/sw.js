// Hand-written service worker: app shell + today's queue for offline review.
// Caches only GET requests. Mutations (Server Actions are POSTs) and every other /api route go to the network untouched.
const VERSION = "v1";
const SHELL = `shell-${VERSION}`; // pages, manifest, icons
const STATIC = `static-${VERSION}`; // hashed /_next/static assets (immutable)
const DATA = `data-${VERSION}`; // /api/review/today and /api/figures/*
const KEEP = [SHELL, STATIC, DATA];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => Promise.allSettled(["/", "/review", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"].map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => !KEEP.includes(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request);
    // only pages and JSON are kept; a download (csv, apkg) must not end up in the cache
    const type = response.headers.get("content-type") ?? "";
    if (response.ok && (type.includes("text/html") || type.includes("application/json"))) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    const cached = (await cache.match(request, { ignoreSearch: true })) ?? (fallbackUrl ? await cache.match(fallbackUrl) : undefined);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, SHELL, "/review"));
  } else if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirst(request, STATIC));
  } else if (url.pathname === "/api/review/today") {
    event.respondWith(networkFirst(request, DATA));
  } else if (url.pathname.startsWith("/api/figures/")) {
    event.respondWith(cacheFirst(request, DATA));
  }
  // Anything else (RSC payloads, other /api routes, exports) is not handled here.
});
