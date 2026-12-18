const CACHE_NAME = "portale-timbrature-v2";
const APP_SHELL = [
  "/",
  "/index.html",
  "/dashboard",
  "/dashboard.html",
  "/calendario.html",
  "/clienti.html",
  "/giorni-lavorativi.html",
  "/css/styles.css",
  "/js/api-config.js",
  "/js/app.js",
  "/js/dashboard.js",
  "/js/calendario.js",
  "/js/clienti.js",
  "/js/giorni-lavorativi.js",
  "/manifest.json",
  "/offline.html",
  "/img/apple-touch-icon.png",
  "/img/icon-transparent.png",
  "/img/icon.png",
  "/img/logo-wecom.png",
  "/img/logo-hitech.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (url.pathname.startsWith("/api/") ||
      url.pathname.startsWith("/backend/") ||
      url.pathname.startsWith("/_next/") ||
      url.pathname === "/leaves") {
    return;
  }

  if (event.request.mode === "navigate") {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) {
          fetch(event.request).catch(() => {});
          return cached;
        }
        return fetch(event.request).catch(async () => {
          if (url.pathname === "/dashboard") {
            return (await caches.match("/dashboard.html")) ||
              (await caches.match("/offline.html"));
          }
          return (await caches.match("/index.html")) ||
            (await caches.match("/offline.html"));
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) =>
      cached ||
      fetch(event.request).then((response) => {
        if (response.ok && url.origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => cached)
    )
  );
});
