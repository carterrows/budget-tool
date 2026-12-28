const cacheName = "budget-offline-v2";
const fallback = "/offline.html";
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(cacheName).then((cache) => cache.add(new Request(fallback, { cache: "reload" }))),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("budget-offline-") && key !== cacheName)
            .map((key) => caches.delete(key)),
        ),
      ),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !["/", "/budget", "/plans"].includes(url.pathname))
    return;
  event.respondWith(
    fetch(request).catch(async () => (await caches.open(cacheName)).match(fallback)),
  );
});
