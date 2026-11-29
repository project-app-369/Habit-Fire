/**
 * Writes the generated SVG art from packages/core/src/art.ts to assets/svg, plus a
 * preview sheet (assets/preview.html). Run with `pnpm assets:build` (builds core first).
 *
 *   assets/svg/traits/<trait>.svg            24px line icon in the trait colour
 *   assets/svg/tiers/<trait>-<tier>.svg      evolution emblem per trait and tier
 *   assets/svg/badges/<badge>.svg            badge emblem (global badges)
 *   assets/svg/patterns/<pattern>.svg        tileable background pattern
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GLOBAL_BADGES, PATTERN_KEYS, TIERS, TRAITS, emblemSvg, patternSvg, traitIconSvg } from "../../packages/core/dist/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "svg");
const RANK_COLORS = ["#94a3b8", "#7dd3fc", "#c4b5fd", "#f2c75c"];

rmSync(out, { recursive: true, force: true });
const write = (rel, svg) => {
  const file = join(out, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${svg}\n`);
  return rel;
};

const traits = TRAITS.map((t) => ({ t, file: write(`traits/${t.key}.svg`, traitIconSvg(t.key, 48)) }));
const tiers = TRAITS.map((t) => ({
  t,
  files: TIERS.map((tier) => write(`tiers/${t.key}-${tier.index}.svg`, emblemSvg({ color: t.color, tier: tier.index, glyph: t.key, size: 96 }))),
}));
const badges = GLOBAL_BADGES.map((b) => ({
  b,
  file: write(`badges/${b.key}.svg`, emblemSvg({ color: RANK_COLORS[b.rank] ?? RANK_COLORS[0], tier: b.rank, glyph: b.glyph, size: 96 })),
}));
const patterns = PATTERN_KEYS.filter((k) => k !== "plain").map((k) => ({ k, file: write(`patterns/${k}.svg`, patternSvg(k, "#ffffff")) }));

const cell = (src, label, size = 64) =>
  `<figure><img src="svg/${src}" width="${size}" height="${size}" alt=""><figcaption>${label}</figcaption></figure>`;
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Habit Fire art</title>
<style>
  body{margin:0;padding:24px 16px;background:#0e1116;color:#e4e4e7;font:14px/1.4 system-ui,sans-serif}
  h1{font-size:20px;margin:0 0 4px}h2{font-size:13px;letter-spacing:.06em;text-transform:uppercase;color:#a1a1aa;margin:28px 0 10px}
  .row{display:flex;flex-wrap:wrap;gap:12px}figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:4px;width:84px}
  figcaption{font-size:11px;color:#a1a1aa;text-align:center}.tier-row{display:flex;align-items:center;gap:8px;margin-bottom:8px}
  .tier-row span{width:84px;font-size:12px;color:#d4d4d8}.pattern{width:160px;height:110px;border:1px solid #262c38;border-radius:12px;
  background-color:#151a22;background-size:auto}
</style></head><body>
<h1>Habit Fire art</h1><p style="color:#a1a1aa;margin:0">Generated from packages/core/src/art.ts. Flat line art, no glow.</p>
<h2>Trait icons</h2><div class="row">${traits.map(({ t, file }) => cell(file, t.name, 48)).join("")}</div>
<h2>Evolution tiers</h2>${tiers
  .map(({ t, files }) => `<div class="tier-row"><span>${t.short}</span>${files.map((f, i) => `<img src="svg/${f}" width="56" height="56" alt="${TIERS[i].name}" title="${TIERS[i].name}">`).join("")}</div>`)
  .join("")}
<h2>Badges</h2><div class="row">${badges.map(({ b, file }) => cell(file, b.name)).join("")}</div>
<h2>Background patterns</h2><div class="row">${patterns
  .map(({ k, file }) => `<figure style="width:160px"><div class="pattern" style="background-image:url(svg/${file})"></div><figcaption>${k}</figcaption></figure>`)
  .join("")}</div>
</body></html>
`;
writeFileSync(join(root, "preview.html"), html);
console.log(`Wrote ${traits.length} trait icons, ${tiers.length * TIERS.length} tier emblems, ${badges.length} badges, ${patterns.length} patterns to assets/svg`);
