const CACHE_NAME = "portale-timbrature-v3";
const APP_ROOT = new URL("./", self.location.href);
const APP_SHELL = [
  "./",
  "./index.html",
  "./html/dashboard.html",
  "./html/calendario.html",
  "./html/clienti.html",
  "./html/giorni-lavorativi.html",
  "./offline.html",
  "./css/styles.css",
  "./js/api-config.js",
  "./js/app.js",
  "./js/dashboard.js",
  "./js/calendario.js",
  "./js/clienti.js",
  "./js/giorni-lavorativi.js",
  "./js/register-sw.js",
  "./manifest.json",
  "./img/apple-touch-icon.png",
  "./img/icon-transparent.png",
  "./img/icon.png",
  "./img/logo-wecom.png",
  "./img/logo-hitech.png"
].map((path) => new URL(path, APP_ROOT).href);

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
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(APP_ROOT.pathname)) return;

  event.respondWith(
    caches.match(event.request).then((cached) =>
      cached ||
      fetch(event.request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(async () => {
        if (event.request.mode === "navigate") {
          return (await caches.match(new URL("./index.html", APP_ROOT))) ||
            (await caches.match(new URL("./offline.html", APP_ROOT)));
        }
        return cached;
      })
    )
  );
});
