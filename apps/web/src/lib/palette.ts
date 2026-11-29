/**
 * Colour tokens for places that need a literal value (SVG fills, inline styles).
 * Mirrors the :root tokens in app/globals.css and packages/motion/src/theme.ts.
 */
export const C = {
  obsidian: "#0b0c10",
  forge: "#14161d",
  slag: "#262936",
  ember: "#ff6b2c",
  gold: "#ffb84d",
  inferno: "#38bdf8",
  muted: "#a1a1aa",
} as const;

/** One heat ramp for every calendar grid (focus map, flame history): empty -> hottest. */
export const HEAT = ["#1a1c24", "#4a1f0e", "#8a3412", "#d9541c", C.ember] as const;

/** Day outcome colours on the flame-history grid, built from the same ramp. Inferno = perfect day. */
export const STAGE_COLOR: Record<string, string> = {
  cold_ash: "#2a2d38",
  spark: HEAT[1],
  ember: HEAT[2],
  blaze: HEAT[4],
  inferno: C.inferno,
};
