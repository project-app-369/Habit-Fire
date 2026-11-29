/** Habit Fire palette and type, mirrored from apps/web globals.css (:root tokens). */
export const C = {
  obsidian: "#0b0c10",
  forge: "#14161d",
  slag: "#262936",
  ember: "#ff6b2c",
  emberHot: "#ff9160",
  gold: "#ffb84d",
  inferno: "#38bdf8",
  text: "#f4f4f5",
  muted: "#a1a1aa",
  danger: "#ef4444",
} as const;

/** Pixel display face (Pixelify Sans). In the web app it comes from next/font's CSS variable. */
export const DISPLAY_FONT = 'var(--font-pixel, "Pixelify Sans"), ui-monospace, monospace';
export const BODY_FONT = 'var(--font-body, "Instrument Sans"), ui-sans-serif, system-ui, sans-serif';
