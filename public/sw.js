const cache = "fox-VERSION";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("fox-") && k !== cache)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    u.origin === location.origin &&
    !u.search &&
    !e.request.headers.has("authorization") &&
    FILES.includes(u.pathname) &&
    e.request.method === "GET"
  )
    e.respondWith(caches.match(u.pathname).then((r) => r || fetch(e.request)));
});
