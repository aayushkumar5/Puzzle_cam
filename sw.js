const CACHE_NAME = "puzzlecam-static-v1";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./favicon.svg",
  "./manifest.json",
  "./css/styles.css",
  "./js/main.js",
  "./js/audio.js",
  "./js/constants.js",
  "./js/controls.js",
  "./js/dom.js",
  "./js/filters.js",
  "./js/filterEffects.js",
  "./js/filterUtils.js",
  "./js/gallery.js",
  "./js/handTracking.js",
  "./js/jigsaw.js",
  "./js/puzzleEngine.js",
  "./js/renderer.js",
  "./js/shatterEngine.js",
  "./js/state.js",
  "./js/stats.js",
  "./js/uiState.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
