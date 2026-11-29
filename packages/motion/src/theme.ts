/** Habit Fire palette and type, mirrored from apps/web globals.css (:root tokens). */
export const C = {
  bg: "#0e1116",
  surface: "#151a22",
  line: "#262c38",
  text: "#eef0f4",
  muted: "#a1a1aa",
  coin: "#f2c75c",
  accent: "#8b93ff",
} as const;

/** Display face (Sora). In the web app it comes from next/font's CSS variable. */
export const DISPLAY_FONT = 'var(--font-display-face, "Sora"), ui-sans-serif, system-ui, sans-serif';
export const BODY_FONT = 'var(--font-body, "Instrument Sans"), ui-sans-serif, system-ui, sans-serif';
