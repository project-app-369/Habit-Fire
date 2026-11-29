import type { TextStyle } from "react-native";

/**
 * Habit Fire palette: the same tokens as the web app (apps/web globals.css :root) and packages/motion.
 * The web accent follows the user's dominant trait; mobile uses the neutral accent and trait colours on chips.
 */
export const colors = {
  bg: "#0E1116",
  surface: "#151A22",
  border: "#262C38",
  accent: "#8B93FF",
  coin: "#F2C75C",
  info: "#7DD3FC",
  text: "#F4F4F5",
  muted: "#A1A1AA",
  dim: "#71717A",
  line: "#52525B",
  danger: "#F87171",
};

/** Corner radii shared with the web: cards and list rows 12, buttons and inputs 8, chips fully round. */
export const radius = { card: 12, control: 8, chip: 999 } as const;

/**
 * One recipe per text role. Each sets a lineHeight with room for stacked Vietnamese tone marks
 * (e.g. "Ẩ", "Ỗ" in uppercase eyebrows); the system fonts on iOS and Android already cover Vietnamese.
 * Matches the web .eyebrow / .meta / .stat-value classes.
 */
export const type = {
  /** Section and group headings. */
  eyebrow: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "700",
    letterSpacing: 0.9,
    textTransform: "uppercase",
  },
  /** Meta line under an item title. */
  meta: {
    color: colors.dim,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  /** Secondary body text. */
  muted: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  /** Big numbers. */
  stat: {
    color: colors.text,
    fontSize: 22,
    lineHeight: 30,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
} satisfies Record<string, TextStyle>;
