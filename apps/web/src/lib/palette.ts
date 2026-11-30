import { HABIT_COLORS, getTrait } from "@habit-fire/core";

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


/** A habit's colour: the one the user picked, else a stable palette pick from its id. */
export function habitColor(h: { id: string; color?: string | null }): string {
  if (h.color) return h.color;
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
