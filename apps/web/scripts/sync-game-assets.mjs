// Copies the shared low-poly SVG bundle (repo-root assets/svg) into public/game so the
// web app serves each model as a cacheable static file instead of inlining the markup.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, "..", "..", "..", "assets", "svg");
const dest = join(here, "..", "public", "game");

if (!existsSync(src)) {
  console.error(`[game-assets] missing ${src}`);
  process.exit(1);
}
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
cpSync(src, dest, { recursive: true });
console.log("[game-assets] copied assets/svg -> apps/web/public/game");
