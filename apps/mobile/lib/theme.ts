import type { TextStyle } from "react-native";

/** Habit Fire palette: the same tokens as the web app (apps/web globals.css :root) and packages/motion. */
export const colors = {
  obsidian: "#0B0C10",
  forge: "#14161D",
  slag: "#262936",
  ember: "#FF6B2C",
  gold: "#FFB84D",
  inferno: "#38BDF8",
  text: "#F4F4F5",
  muted: "#A1A1AA",
  dim: "#71717A",
  line: "#52525B",
  danger: "#F87171",
};

/** Corner radii shared with the web: cards and list rows 12, buttons and inputs 8, chips fully round. */
export const radius = { card: 12, control: 8, chip: 999 } as const;

/** One recipe per text role, matching the web .eyebrow / .meta / .stat-value classes. */
export const type = {
  /** Section and group headings. */
  eyebrow: { color: colors.muted, fontSize: 11, fontWeight: "700", letterSpacing: 0.9, textTransform: "uppercase" },
  /** Meta line under an item title. */
  meta: { color: colors.dim, fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase" },
  /** Secondary body text. */
  muted: { color: colors.muted, fontSize: 12 },
  /** Big numbers. */
  stat: { color: colors.text, fontSize: 22, fontWeight: "800", fontVariant: ["tabular-nums"] },
} satisfies Record<string, TextStyle>;
