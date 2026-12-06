// Cache public assets only. Authenticated HTML and API bodies never enter Cache Storage.
const CACHE = "ascend-codex-assets-v3";
const SHELL_CACHE = "ascend-codex-shell-v3";
const SHELL = ["/offline", "/icon.svg", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("ascend-codex-") && k !== CACHE && k !== SHELL_CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    // Never reuse a previous user's server-rendered document while offline.
    event.respondWith(
      fetch(request).catch(async () => (await caches.open(SHELL_CACHE)).match("/offline")),
    );
    return;
  }

  const hashed = url.pathname.startsWith("/_next/static/");
  if (hashed || url.pathname.startsWith("/ascend/") || url.pathname === "/icon.svg") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(request);
      if (hit && hashed) return hit;
      const refresh = fetch(request).then(async res => {
        if (res.ok && !res.redirected) {
          await cache.put(request, res.clone());
          const keys = await cache.keys();
          await Promise.all(keys.slice(0, Math.max(0, keys.length - 160)).map(key => cache.delete(key)));
        }
        return res;
      });
      if (hit) { event.waitUntil(refresh.catch(() => {})); return hit; }
      return refresh;
    })());
  }
});
