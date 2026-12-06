// Офлайн кэш. Файл өөрчлөгдөх бүрт VERSION-ийг нэмэгдүүл.
const VERSION = "poppy-v18";
const ASSETS = [
  "./",
  "./index.html",
  "./js/main.js",
  "./js/i18n.js",
  "./js/themes.js",
  "./js/account.js",
  "./js/config.js",
  "./js/icons.js",
  "./js/weather.js",
  "./js/birds.js",
  "./js/settings.js",
  "./js/version.js",
  "./js/ota-key.js",
  "./js/updater.js",
  "./js/vendor/supabase.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network-first: шинэ хувилбар байвал түүнийг авч, офлайн үед кэшээс өгнө
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("./index.html")))
  );
});
