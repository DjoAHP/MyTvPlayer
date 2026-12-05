// Service Worker : cache l'app shell (HTML/CSS/JS/manifest/icon) avec stale-while-revalidate
// Ne met PAS en cache les réponses API (/api/lien) ni les flux vidéo (.mp4)

const CACHE_NAME = "lecteur-tv-shell-v1";
const APP_SHELL = [
  "/",
  "/index.html",
  "/remote.html",
  "/style.css",
  "/player.js",
  "/remote.js",
  "/manifest.webmanifest",
  "/icon.svg",
  "/logo-mytvplayer.svg",
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);

  // Ne jamais cacher : API, vidéo, requêtes non-GET
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.endsWith(".mp4") ||
    url.pathname.endsWith(".m3u8") ||
    e.request.method !== "GET"
  ) {
    return; // laisse passer au réseau
  }

  // Stratégie stale-while-revalidate pour l'app shell
  e.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(e.request);
      const fetchPromise = fetch(e.request)
        .then((response) => {
          if (response.ok) cache.put(e.request, response.clone());
          return response;
        })
        .catch(() => cached); // hors-ligne : sert le cache
      return cached || fetchPromise;
    })
  );
});
