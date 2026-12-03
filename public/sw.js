const CACHE = "clean-green-sangran-v6";
self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add(new Request("/manifest.webmanifest", { cache: "reload" }))));
});
self.addEventListener("activate", (event) => event.waitUntil(
  caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith("clean-green-sangran-") && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim())
));
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  // Never cache authenticated API/database responses in the shared app cache.
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  const isAppCode = event.request.mode === "navigate"
    || url.pathname.endsWith(".html")
    || url.pathname.endsWith(".js")
    || url.pathname.endsWith(".css")
    || url.pathname === "/sw.js";

  // Admin fixes must never be served from an old browser cache.  Images and
  // other large media may still fall back to the offline cache below.
  if (isAppCode) {
    event.respondWith(fetch(event.request, { cache: "no-store" }));
    return;
  }

  event.respondWith(fetch(event.request).then((response) => {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(event.request, copy));
    return response;
  }).catch(() => caches.open(CACHE).then((cache) => cache.match(event.request)).then((cached) => cached || Response.error())));
});
