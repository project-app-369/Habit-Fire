// Builds the GitHub Pages edition into apps/web/out: a static export whose API runs in the browser
// on a local JSON database (see src/local). Route handlers and middleware need a server, so they are
// moved aside for the build and put back afterwards.
// Usage (from apps/web): NEXT_PUBLIC_BASE_PATH=/Habit-Fire node scripts/build-pages.mjs
import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const aside = [
  [join(web, "src/app/api"), join(web, ".pages-aside-api")],
  [join(web, "src/middleware.ts"), join(web, ".pages-aside-middleware.ts")],
  [join(web, "src/app/manifest.ts"), join(web, ".pages-aside-manifest.ts")],
];
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

execSync("node scripts/prepare-local.mjs", { cwd: web, stdio: "inherit" });
for (const [from, to] of aside) if (existsSync(from)) renameSync(from, to);
try {
  execSync("npx next build", { cwd: web, stdio: "inherit", env: { ...process.env, NEXT_PUBLIC_LOCAL_DB: "1" } });
  // GitHub Pages runs Jekyll by default, which drops the _next folder.
  writeFileSync(join(web, "out/.nojekyll"), "");
  await writeManifest();
  writeServiceWorker();
} finally {
  for (const [from, to] of aside) if (existsSync(to)) renameSync(to, from);
}

/** Installable PWA manifest scoped to the Pages path. */
async function writeManifestAsync() {
  const { messagesFor } = await import("@habit-fire/core");
  const m = messagesFor("vi");
  const icon = (src, sizes, type, purpose) => ({ src: `${base}/${src}`, sizes, type, purpose });
  const manifest = {
    id: `${base}/`,
    lang: "vi",
    dir: "ltr",
    name: "Habit Fire",
    short_name: "Habit Fire",
    description: m.common.shareDescription,
    start_url: `${base}/`,
    scope: `${base}/`,
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "any",
    background_color: "#f6f7f9",
    theme_color: "#f6f7f9",
    categories: ["productivity", "lifestyle", "health"],
    icons: [
      icon("icons/icon-192.png", "192x192", "image/png", "any"),
      icon("icons/icon-512.png", "512x512", "image/png", "any"),
      icon("icons/maskable-512.png", "512x512", "image/png", "maskable"),
      icon("icon.svg", "any", "image/svg+xml", "any"),
    ],
    // Richer install sheet on Android/desktop Chrome.
    screenshots: [
      { src: `${base}/screenshots/today-phone.png`, sizes: "780x1560", type: "image/png", form_factor: "narrow", label: m.lite.nav.today },
      { src: `${base}/og-image.png`, sizes: "1200x630", type: "image/png", form_factor: "wide", label: "Habit Fire" },
    ],
    shortcuts: [
      ["habits", m.lite.nav.habits],
      ["focus", m.lite.nav.focus],
      ["tasks", m.lite.nav.tasks],
      ["widget", m.lite.nav.widget],
    ].map(([path, name]) => ({ name, url: `${base}/${path}/`, icons: [{ src: `${base}/icons/icon-192.png`, sizes: "192x192" }] })),
  };
  writeFileSync(join(web, "out/manifest.webmanifest"), JSON.stringify(manifest, null, 2));
}
function writeManifest() {
  return writeManifestAsync();
}

/** Every file of the export, as URL paths under the site (folders for index.html). */
function siteFiles(dir = join(web, "out"), prefix = "") {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = prefix + name;
    if (statSync(full).isDirectory()) out.push(...siteFiles(full, rel + "/"));
    else out.push(rel);
  }
  return out;
}

/**
 * Offline-first service worker for the static build: precaches the whole app (pages, RSC payloads,
 * scripts, fonts, PGlite) so it opens and works without a network once installed.
 */
function writeServiceWorker() {
  const files = siteFiles()
    .filter((f) => f !== "sw.js" && f !== ".nojekyll" && !f.startsWith("about/"))
    // PGlite's own copies emitted by the bundler are never fetched (public/pglite is used instead).
    .filter((f) => !/^_next\/static\/media\/pglite\./.test(f))
    // Focus sound recordings (~12 MB) are cached the first time each one plays, not on install.
    .filter((f) => !f.startsWith("sounds/"))
    .map((f) => (f === "index.html" ? "" : f.endsWith("/index.html") ? f.slice(0, -"index.html".length) : f));
  const hash = createHash("sha256");
  for (const f of siteFiles().sort()) if (f !== "sw.js") hash.update(f).update(readFileSync(join(web, "out", f)));
  const version = hash.digest("hex").slice(0, 12);
  const sw = readFileSync(join(web, "scripts/sw-pages.js"), "utf8")
    .replace("__VERSION__", version)
    .replace("__PRECACHE__", JSON.stringify(files));
  writeFileSync(join(web, "out/sw.js"), sw);
  console.log(`build-pages: service worker ${version}, ${files.length} files precached`);
}
