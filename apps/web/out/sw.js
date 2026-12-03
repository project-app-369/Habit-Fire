// Habit Fire service worker for the static (GitHub Pages) build. Generated into out/sw.js by
// scripts/build-pages.mjs, which fills in the version and the file list.
// Everything is precached on install, so the app opens and works offline (data lives in the
// browser anyway). Pages: network first, cache when offline. Everything else: cache first.
const VERSION = "bfcb0f3dd556";
const CACHE = `habit-fire-pages-${VERSION}`;
const BASE = new URL(self.registration.scope).pathname; // ends with "/"
const PRECACHE = ["404/","404.html","_next/static/chunks/1397-68c644a343037384.js","_next/static/chunks/1669.c89929b57b062acb.js","_next/static/chunks/2225.5899570c5068058b.js","_next/static/chunks/2749.b6f8a249a6ec5779.js","_next/static/chunks/3070.3f3939f489639d3c.js","_next/static/chunks/3399-eaf2825b42450e70.js","_next/static/chunks/3710.14375398ce308e3c.js","_next/static/chunks/3711.9f29d191592bf6a8.js","_next/static/chunks/4106.d8a71809dac7cca6.js","_next/static/chunks/4553-227d71c342b9bd9d.js","_next/static/chunks/4802-ce68037e4a869a79.js","_next/static/chunks/4909-06b0ea5b0ea97bbd.js","_next/static/chunks/4bb423f9-370e9ac7c6124e68.js","_next/static/chunks/5275-348bdbe5c4021219.js","_next/static/chunks/5664.85871ebc9cc9a963.js","_next/static/chunks/577-16902901e7cdb42e.js","_next/static/chunks/6567-31ac21a7a1147a5c.js","_next/static/chunks/6618.d28f884dfc154bd8.js","_next/static/chunks/6813.982c419024aef887.js","_next/static/chunks/6858-4f2cf34d17a673a7.js","_next/static/chunks/7066-0186a85bb282fdd5.js","_next/static/chunks/754d6351.bbb070af53d34b20.js","_next/static/chunks/781.063cba0a6ea9e3c4.js","_next/static/chunks/8086.5b160c46c9ba58b7.js","_next/static/chunks/834dfc29.ab9765b61b45d198.js","_next/static/chunks/8649-69547bff989b9ec5.js","_next/static/chunks/9135-43d6e9eed0dbaa20.js","_next/static/chunks/9156.a5c04c17f8ceff3b.js","_next/static/chunks/9161.72af3f181544b7a3.js","_next/static/chunks/922-98d876605d28569b.js","_next/static/chunks/9502.b9d74685a90f8c04.js","_next/static/chunks/9555-64ea5e040a0712a9.js","_next/static/chunks/app/_not-found/page-7cc184fc3f88bf65.js","_next/static/chunks/app/focus/page-f6acabeb8ccd3192.js","_next/static/chunks/app/habits/page-3fb37edb6d15794f.js","_next/static/chunks/app/journey/page-2139265bd13ffe09.js","_next/static/chunks/app/layout-e99532bd49eb3d8b.js","_next/static/chunks/app/offline/page-85ca4d8df4040b5a.js","_next/static/chunks/app/page-19370a24c52ba8d6.js","_next/static/chunks/app/profile/page-b37aa480aa40f9df.js","_next/static/chunks/app/settings/page-af0abdc20e12274c.js","_next/static/chunks/app/shop/page-6c7c19fb662d31a4.js","_next/static/chunks/app/streaks/page-15d5577f4bbece58.js","_next/static/chunks/app/tasks/page-a236243bac1e7556.js","_next/static/chunks/app/traits/page-46bb4ab66abfb0fa.js","_next/static/chunks/bef66074.40550a9b4dc90fe0.js","_next/static/chunks/framework-488bf1b336cfd1ea.js","_next/static/chunks/main-app-dc4de45f9383f103.js","_next/static/chunks/main-f832ef4e90230fc3.js","_next/static/chunks/pages/_app-33edf4f85b9d0b3f.js","_next/static/chunks/pages/_error-3ab449989b40e579.js","_next/static/chunks/polyfills-42372ed130431b0a.js","_next/static/chunks/webpack-f2919887ae36e210.js","_next/static/css/f24d9ce1ccd9931c.css","_next/static/gJxK4MIJZidMcjQ9U7vwA/_buildManifest.js","_next/static/gJxK4MIJZidMcjQ9U7vwA/_ssgManifest.js","_next/static/media/00f4982f357db61e-s.p.woff2","_next/static/media/2173e4bb28c315da-s.p.woff2","_next/static/media/25ab8995c98996d7-s.p.woff2","_next/static/media/62a3c74fa0e47362-s.p.woff2","_next/static/media/630e0b819503bca7-s.p.woff2","_next/static/media/6eed223b32d97b82-s.p.woff2","_next/static/media/793968fa3513f5d6-s.p.woff2","_next/static/media/8201559e247ad180-s.p.woff2","_next/static/media/8247d8d2a376ae43-s.p.woff2","_next/static/media/89362aa296165c6d-s.p.woff2","_next/static/media/9ddf1512dbee9c99-s.p.woff2","_next/static/media/c6f81e539d11fc99-s.p.woff2","_next/static/media/cd79e1ff94fa521b-s.p.woff2","_next/static/media/e11f95d95ac59fa4-s.p.woff2","_next/static/media/e270c9fc4fe96f5a-s.p.woff2","favicon.ico","focus/","focus/index.txt","habits/","habits/index.txt","icon.svg","icons/apple-touch-icon.png","icons/icon-16.png","icons/icon-192.png","icons/icon-32.png","icons/icon-512.png","icons/maskable-512.png","","index.txt","journey/","journey/index.txt","logo.png","manifest.webmanifest","offline/","offline/index.txt","og-image.png","pglite/pglite.data","pglite/pglite.wasm","profile/","profile/index.txt","screenshots/today-phone.png","settings/","settings/index.txt","shop/","shop/index.txt","streaks/","streaks/index.txt","tasks/","tasks/index.txt","traits/","traits/index.txt"];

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

  // Scripts, styles, fonts, RSC payloads (?_rsc=...), PGlite: content-addressed or versioned per build.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((hit) => hit || fetch(request).then((res) => put(request, res))),
  );
});
