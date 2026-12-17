// Habit Fire service worker for the static (GitHub Pages) build. Generated into out/sw.js by
// scripts/build-pages.mjs, which fills in the version and the file list.
// Everything is precached on install, so the app opens and works offline (data lives in the
// browser anyway). Pages: network first, cache when offline. Everything else: cache first.
const VERSION = "bb4f3d12f6b1";
const CACHE = `habit-fire-pages-${VERSION}`;
const BASE = new URL(self.registration.scope).pathname; // ends with "/"
const PRECACHE = ["404/","404.html","_next/static/chunks/1669.8b9f23b6e2c5f2d2.js","_next/static/chunks/1932-85d7c1f484ceff89.js","_next/static/chunks/2153-d626f9a8d2d82f6c.js","_next/static/chunks/2225.b4a9e10ea6fd6ec8.js","_next/static/chunks/2749.5d199d46c8fddda7.js","_next/static/chunks/3070.558c7a74f8b7ebee.js","_next/static/chunks/3399-ad0fb5d68f83f3c9.js","_next/static/chunks/3710.13a285e000ddc9d9.js","_next/static/chunks/3711.d26943007b0879c4.js","_next/static/chunks/4802-8dc1e6c1d7a56ce5.js","_next/static/chunks/4bb423f9-59aa68553863e211.js","_next/static/chunks/5449-4a3a1d04ec15e395.js","_next/static/chunks/5664.eceb31ce5ceaa5d4.js","_next/static/chunks/5872-54738e7432048ebf.js","_next/static/chunks/6618.7e8b393f3e0e9cfc.js","_next/static/chunks/6813-7d89ddd8c7099d39.js","_next/static/chunks/7066-d0c9725c0f8f0d29.js","_next/static/chunks/7515-a55be9232b3a4666.js","_next/static/chunks/754d6351.052fa56eba33a190.js","_next/static/chunks/781.72d0c9529cf884b6.js","_next/static/chunks/7925.82e3ddb2a611a700.js","_next/static/chunks/8086.8bf11400c6c31c3d.js","_next/static/chunks/8324.ced1b005a2f09eb0.js","_next/static/chunks/834dfc29.efa762e4ab773ec1.js","_next/static/chunks/8796-f7ef0b6bd7681979.js","_next/static/chunks/9156.725b23ea5187a0fc.js","_next/static/chunks/9161.33824d7b22afaf0c.js","_next/static/chunks/9194.79d1e91f04e2ff95.js","_next/static/chunks/944.494d588e79144e15.js","_next/static/chunks/9502.ced0e7f2a22b4845.js","_next/static/chunks/9977.4051405861b6ad0b.js","_next/static/chunks/app/_not-found/page-2dda3fec0441cc58.js","_next/static/chunks/app/focus/history/page-d8211f68701ed285.js","_next/static/chunks/app/focus/leaderboard/page-4a34e207e84f6f81.js","_next/static/chunks/app/habits/page-fb0cdaa073474661.js","_next/static/chunks/app/habits/view/page-5dffbc08611baed6.js","_next/static/chunks/app/journey/page-e36d23baef8f5089.js","_next/static/chunks/app/layout-85618b0d5c740a14.js","_next/static/chunks/app/login/page-fcfb7dee7e9fedc3.js","_next/static/chunks/app/offline/page-a0c8f5129b6775c7.js","_next/static/chunks/app/page-7b5c77970549dac8.js","_next/static/chunks/app/profile/page-9259edfb8545ba4e.js","_next/static/chunks/app/settings/account/page-959fd9c83bf443ba.js","_next/static/chunks/app/settings/archived/page-7de0f86836ba384d.js","_next/static/chunks/app/settings/colours/page-fc89836e15ecc65b.js","_next/static/chunks/app/settings/focus/page-a27d12c07b170beb.js","_next/static/chunks/app/settings/notifications/page-82ff29eb34affc1c.js","_next/static/chunks/app/settings/page-ca567513a6d706ce.js","_next/static/chunks/app/shop/page-e7469ef3b4dcb8e5.js","_next/static/chunks/app/streaks/page-99a98b55d7907725.js","_next/static/chunks/app/tasks/page-0af9f2ac80fd6de9.js","_next/static/chunks/app/traits/page-07404ab7fcd5aa46.js","_next/static/chunks/bef66074.f9ce82292c71d9ee.js","_next/static/chunks/framework-584c63cf39a40303.js","_next/static/chunks/main-457cbae33fe10adc.js","_next/static/chunks/main-app-bad0c408d8baa10f.js","_next/static/chunks/pages/_app-af4f30c42d4ea2d6.js","_next/static/chunks/pages/_error-dc118bafd0f1c7fd.js","_next/static/chunks/polyfills-42372ed130431b0a.js","_next/static/chunks/webpack-a347f3f713253d13.js","_next/static/css/28c3a8ac5c2b5b4b.css","_next/static/css/7cb4c3ef1607050e.css","_next/static/css/cda73be72a19dd95.css","_next/static/lfa31ZvauF55ptBH_ZqQl/_buildManifest.js","_next/static/lfa31ZvauF55ptBH_ZqQl/_ssgManifest.js","_next/static/media/00f4982f357db61e-s.p.woff2","_next/static/media/15fc477aa659621a.p.woff2","_next/static/media/2173e4bb28c315da-s.p.woff2","_next/static/media/25ab8995c98996d7-s.p.woff2","_next/static/media/40d379b2538ceab5.p.woff2","_next/static/media/62a3c74fa0e47362-s.woff2","_next/static/media/630e0b819503bca7-s.p.woff2","_next/static/media/6eed223b32d97b82-s.woff2","_next/static/media/793968fa3513f5d6-s.p.woff2","_next/static/media/81d953713800259a.p.woff2","_next/static/media/8201559e247ad180-s.p.woff2","_next/static/media/8247d8d2a376ae43-s.woff2","_next/static/media/89362aa296165c6d-s.woff2","_next/static/media/9ddf1512dbee9c99-s.p.woff2","_next/static/media/a3a58981bc696bbd.p.woff2","_next/static/media/c6f81e539d11fc99-s.woff2","_next/static/media/cb8510227d55a269.p.woff2","_next/static/media/cd79e1ff94fa521b-s.p.woff2","_next/static/media/e11f95d95ac59fa4-s.p.woff2","_next/static/media/e270c9fc4fe96f5a-s.p.woff2","_next/static/media/edbdffcea6cd6838.p.woff2","_next/static/media/f975ddd48d5d9b0f.p.woff2","favicon.ico","focus/history/","focus/history/index.txt","focus/leaderboard/","focus/leaderboard/index.txt","habits/","habits/index.txt","habits/view/","habits/view/index.txt","icon.svg","icons/apple-touch-icon.png","icons/icon-16.png","icons/icon-192.png","icons/icon-32.png","icons/icon-512.png","icons/maskable-512.png","","index.txt","journey/","journey/index.txt","login/","login/index.txt","logo.png","manifest.webmanifest","offline/","offline/index.txt","og-image.png","pglite/pglite.data","pglite/pglite.wasm","profile/","profile/index.txt","settings/account/","settings/account/index.txt","settings/archived/","settings/archived/index.txt","settings/colours/","settings/colours/index.txt","settings/focus/","settings/focus/index.txt","settings/","settings/index.txt","settings/notifications/","settings/notifications/index.txt","shop/","shop/index.txt","streaks/","streaks/index.txt","tasks/","tasks/index.txt","traits/","traits/index.txt"];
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
