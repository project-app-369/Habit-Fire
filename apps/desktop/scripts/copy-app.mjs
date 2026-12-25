// Copies the static Minimalism export (apps/web/out, built with an empty base path) into apps/desktop/app.
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(root, "../web/out");
if (!existsSync(join(out, "index.html"))) {
  console.error("apps/web/out not found. Build it first: see apps/desktop/README.md (build:pages with an empty NEXT_PUBLIC_BASE_PATH).");
  process.exit(1);
}
rmSync(join(root, "app"), { recursive: true, force: true });
cpSync(out, join(root, "app"), { recursive: true });
// The service worker is for browsers; the desktop shell serves the files itself.
rmSync(join(root, "app/sw.js"), { force: true });
console.log("copied apps/web/out -> apps/desktop/app");
