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
  // 15% towards neutral grey on both themes so even a loud saved colour reads mild.
  return `light-dark(color-mix(in srgb, color-mix(in srgb, ${hex} 55%, #000) 86%, #6b7280), color-mix(in srgb, ${hex} 86%, #9ca3af))`;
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

/** Task title colours that outrank the project and icon colours; soft, never pure red or yellow. */
export const MOST_IMPORTANT_HUE = "light-dark(#a8660f, #e3b567)";
export const URGENT_HUE = "light-dark(#b0463f, #e49c95)";

/**
 * One colour for a task's title (and its dot / bar in the calendar and Gantt), in this priority:
 * 1. Most important (starred) 2. Urgent (priority High, or due today / overdue)
 * 3. its Project's colour 4. its Icon's colour (then its first trait's). Undefined: normal text colour.
 */
export function taskHue(
  t: { isMit?: boolean; priority?: number | null; dueAt?: string | null; icon?: string | null; traits?: readonly string[] | null },
  projectColor?: string | null,
  today?: string,
): string | undefined {
  if (t.isMit) return MOST_IMPORTANT_HUE;
  if ((t.priority ?? 0) >= 3) return URGENT_HUE;
  if (t.dueAt) {
    const d = new Date(t.dueAt);
    const pad = (n: number) => String(n).padStart(2, "0");
    const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const now = new Date();
    const t0 = today ?? `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    if (day <= t0) return URGENT_HUE;
  }
  if (projectColor) return themedColor(projectColor);
  return itemHue(t);
}

/** Built-in trait colours (dark, light), the same values as --t-<key> in globals.css. Shown as the "built-in" swatch in Settings. */
export const TRAIT_BUILTIN: Record<string, readonly [dark: string, light: string]> = {
  body: ["#5dcb85", "#166534"],
  mind: ["#74a7e6", "#1d4ed8"],
  intellect: ["#a690ea", "#6d28d9"],
  creativity: ["#dc8ae8", "#a21caf"],
  connection: ["#e98392", "#be123c"],
  discipline: ["#e29455", "#9a3412"],
  healthy: ["#43beaf", "#115e59"],
  career: ["#dcba33", "#854d0e"],
};

/** A trait's built-in colour for the current theme, ignoring the user's own pick. */
export function builtInTraitColor(key: string): string {
  const pair = TRAIT_BUILTIN[key];
  return pair ? `light-dark(${pair[1]}, ${pair[0]})` : "var(--t-neutral)";
}
