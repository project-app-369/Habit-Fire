import { getTrait } from "@habit-fire/core";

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

export const RHYTHM_LABEL: Record<string, string> = {
  none: "Nothing",
  started: "Started",
  steady: "Steady",
  strong: "Strong",
  complete: "Complete",
};

export function traitColor(key: string): string {
  return getTrait(key)?.color ?? C.muted;
}
