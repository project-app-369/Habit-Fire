// Habit Fire service worker for the static (GitHub Pages) build. Generated into out/sw.js by
// scripts/build-pages.mjs, which fills in the version and the file list.
// Everything is precached on install, so the app opens and works offline (data lives in the
// browser anyway). Pages: network first, cache when offline. Everything else: cache first.
const VERSION = "__VERSION__";
const CACHE = `habit-fire-pages-${VERSION}`;
const BASE = new URL(self.registration.scope).pathname; // ends with "/"
const PRECACHE = __PRECACHE__;
const SOUNDS = "hf-sounds-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then(async (cache) => {
      // One by one so a single failure doesn't abort the whole install.
      await Promise.all(PRECACHE.map((p) => cache.add(new Request(BASE + p, { cache: "reload" })).catch(() => {})));
      await self.skipWaiting();
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("habit-fire") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function put(request, response) {
  if (response.ok && response.type === "basic") {
    const copy = response.clone();
    caches.open(CACHE).then((c) => c.put(request, copy));
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => put(request, res))
        .catch(async () => (await caches.match(request, { ignoreSearch: true })) || (await caches.match(BASE)) || Response.error()),
    );
    return;
  }

  // Focus sound recordings: their own cache, kept across app updates (the files never change name).
  if (url.pathname.startsWith(BASE + "sounds/")) {
    event.respondWith(
      caches.open(SOUNDS).then((c) =>
        c.match(request, { ignoreSearch: true }).then(
          (hit) =>
            hit ||
            fetch(request).then((res) => {
              if (res.ok && res.status === 200) c.put(request, res.clone());
              return res;
            }),
        ),
      ),
    );
    return;
  }

  // Scripts, styles, fonts, RSC payloads (?_rsc=...), PGlite: content-addressed or versioned per build.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((hit) => hit || fetch(request).then((res) => put(request, res))),
  );
});

// A tap on a notification (Pomodoro ended, task due) brings the app to the front, or opens it.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || self.registration.scope;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.startsWith(self.registration.scope));
      if (open) return open.focus();
      return self.clients.openWindow(url);
    }),
  );
});
