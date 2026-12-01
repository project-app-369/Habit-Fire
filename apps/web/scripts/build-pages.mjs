// Builds the GitHub Pages edition into apps/web/out: a static export whose API runs in the browser
// on a local JSON database (see src/local). Route handlers and middleware need a server, so they are
// moved aside for the build and put back afterwards.
// Usage (from apps/web): NEXT_PUBLIC_BASE_PATH=/Habit-Fire node scripts/build-pages.mjs
import { execSync } from "node:child_process";
import { existsSync, renameSync, writeFileSync } from "node:fs";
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
  const { messagesFor } = await import("@habit-fire/core");
  const manifest = {
    lang: "vi",
    name: "Habit Fire",
    short_name: "Habit Fire",
    description: messagesFor("vi").common.tagline,
    start_url: `${base}/`,
    scope: `${base}/`,
    display: "standalone",
    background_color: "#f6f7f9",
    theme_color: "#f6f7f9",
    icons: ["any", "maskable"].map((purpose) => ({ src: `${base}/icon.svg`, sizes: "any", type: "image/svg+xml", purpose })),
  };
  writeFileSync(join(web, "out/manifest.webmanifest"), JSON.stringify(manifest, null, 2));
} finally {
  for (const [from, to] of aside) if (existsSync(to)) renameSync(to, from);
}
