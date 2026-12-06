import { getTrait } from "@habit-fire/core";
import { parseFlatIcon } from "@/components/ui/flatIcons";

/**
 * Colour tokens for places that need a value in JS (inline styles, SVG).
 * Mirrors the :root tokens in app/globals.css. Accent follows the user's dominant trait at runtime,
 * so it is referenced as a CSS variable rather than a fixed hex.
 */
export const C = {
  bg: "#0e1116",
  surface: "#151a22",
  line: "#262c38",
  muted: "#a1a1aa",
  dim: "#71717a",
  coin: "#f2c75c",
  info: "#7dd3fc",
  accent: "var(--accent)",
} as const;

/** One ramp for every calendar grid (focus map, day history): empty -> full, in the accent colour. */
export const HEAT = [
  "var(--heat-0)",
  "color-mix(in srgb, var(--accent) 26%, var(--heat-0))",
  "color-mix(in srgb, var(--accent) 48%, var(--heat-0))",
  "color-mix(in srgb, var(--accent) 72%, var(--heat-0))",
  "var(--accent)",
] as const;

/** Day rhythm colours on the history grid, built from the same ramp. */
export const RHYTHM_COLOR: Record<string, string> = {
  none: "#262c38",
  started: HEAT[1],
  steady: HEAT[2],
  strong: HEAT[3],
  complete: HEAT[4],
};

/**
 * A trait's colour for the current theme, as a CSS variable (globals.css --t-<key>), so it flips
 * with light / dark without a re-render. Use it in style props, not SVG presentation attributes.
 */
export function traitColor(key: string | null | undefined): string {
  return key && getTrait(key) ? `var(--t-${key})` : "var(--t-neutral)";
}

/**
 * A user-picked colour (flat icons, custom trait types) made readable on both themes: as picked on
 * dark, deepened to 55% on light (≥4.7:1 on white for every chromatic ICON_COLORS entry).
 * Uses CSS light-dark(), which follows the color-scheme the theme switch sets on <html>.
 */
export function themedColor(hex: string): string {
  return `light-dark(color-mix(in srgb, ${hex} 55%, #000), ${hex})`;
}

/**
 * The colour an item's title is written in, so the name matches its icon: the flat icon's colour,
 * else its first trait's colour (the tint behind emoji and letter icons). Undefined when the item
 * has neither, and the title keeps the normal text colour.
 */
export function itemHue(item: { icon?: string | null; traits?: readonly string[] | null }): string | undefined {
  const flat = parseFlatIcon(item.icon ?? null);
  if (flat) return themedColor(flat.color);
  const first = item.traits?.[0];
  return first && getTrait(first) ? traitColor(first) : undefined;
}

/** Built-in trait colours (dark, light), the same values as --t-<key> in globals.css. Shown as the "built-in" swatch in Settings. */
export const TRAIT_BUILTIN: Record<string, readonly [dark: string, light: string]> = {
  body: ["#4ade80", "#166534"],
  mind: ["#60a5fa", "#1d4ed8"],
  intellect: ["#a78bfa", "#6d28d9"],
  creativity: ["#e879f9", "#a21caf"],
  connection: ["#fb7185", "#be123c"],
  discipline: ["#fb923c", "#9a3412"],
  healthy: ["#2dd4bf", "#115e59"],
  career: ["#facc15", "#854d0e"],
};

/** A trait's built-in colour for the current theme, ignoring the user's own pick. */
export function builtInTraitColor(key: string): string {
  const pair = TRAIT_BUILTIN[key];
  return pair ? `light-dark(${pair[1]}, ${pair[0]})` : "var(--t-neutral)";
}
