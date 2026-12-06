// Habit Fire service worker: caches the app shell so it opens offline.
// API calls always go to the network; offline API calls fail and the UI shows an error toast.
const CACHE = "habit-fire-v3";
// "" on a normal server, "/Habit-Fire" on GitHub Pages (taken from where this worker was registered).
const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, "");
const SHELL = ["/", "/habits", "/tasks", "/profile", "/shop", "/offline", "/icon.svg"].map((p) => BASE + p);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith(BASE + "/api/")) return;

  if (request.mode === "navigate") {
    // Network first for pages, falling back to the cached shell, then the offline page.
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(request, copy));
          return res;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match(BASE + "/offline"))),
    );
    return;
  }

  const path = url.pathname.slice(BASE.length);
  if (path.startsWith("/_next/static/") || path === "/icon.svg") {
    // Static assets are content-hashed: cache first.
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(request, copy));
            return res;
          }),
      ),
    );
  }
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
