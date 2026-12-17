import { HABIT_COLORS, getTrait } from "@habit-fire/core";
import { parseFlatIcon } from "@/components/ui/flatIcons";

export { HABIT_COLORS };

/**
 * Colour tokens for places that need a value in JS (inline styles, SVG).
 * Mirrors the :root tokens in app/globals.css. Accent follows the user's dominant trait at runtime,
 * so it is referenced as a CSS variable rather than a fixed hex.
 */
export const C = {
  bg: "#f6f7f9",
  surface: "#ffffff",
  line: "#e7e9ee",
  muted: "#a1a1aa",
  dim: "#71717a",
  coin: "#d99a00",
  info: "#1fb8b0",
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
  none: "#eceef2",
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
 * A habit's one colour, used for its name, its icon, its dots and marks: the one the user picked,
 * else (habits from before there was one choice) its flat icon's colour, else a stable palette
 * pick from its id.
 */
export function habitColor(h: { id: string; color?: string | null; icon?: string | null }): string {
  if (h.color) return h.color;
  const flat = parseFlatIcon(h.icon ?? null);
  if (flat && flat.colorIndex > 0 && flat.colorIndex < 11) return flat.color;
  let n = 0;
  for (let i = 0; i < h.id.length; i++) n = (n * 31 + h.id.charCodeAt(i)) >>> 0;
  return HABIT_COLORS[n % HABIT_COLORS.length]!;
}

/** Seven mood faces, awful → amazing. */
export const MOOD_COLORS = ["#ff5d5d", "#ff8a3d", "#f5b014", "#a3b1c2", "#8bd36b", "#34c27a", "#3d9bff"] as const;

/** Missed or empty day in a calendar grid: quiet grey, never red. */
export const EMPTY_DAY = "var(--day-empty)";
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

/**
 * A habit title's colour: the habit's one colour (set as --hc on the row, see habitColor) in the
 * theme-tuned shade used for text, the same shade its icon is drawn in.
 */
export function habitTitleColor(_h?: { icon?: string | null }): string {
  return "var(--hc-ink)";
}
