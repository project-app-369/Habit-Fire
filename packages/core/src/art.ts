/**
 * Generated vector art shared by web, Remotion and the asset build script:
 * trait icons, badge glyphs, evolution-tier frames and background patterns.
 * Icons are line art on a 24×24 grid (stroke = currentColor, 1.75 wide, round caps).
 * Everything is plain geometry so it renders crisp at any size, with no glow effects.
 */
import { TRAITS, getTrait, type TraitKey } from "./traits.js";

/** SVG circle as a path, so every icon is just a list of `d` strings. */
function circle(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
}

export const TRAIT_ICONS: Record<TraitKey, string[]> = {
  // Dumbbell
  body: ["M6.5 7v10", "M17.5 7v10", "M3.5 9.5v5", "M20.5 9.5v5", "M6.5 12h11"],
  // Lotus: a calm mind
  mind: ["M12 19.5c-4.2 0-7.6-2.6-8.5-6.3 3.1 0 5.6 1.2 8.5 4.1 2.9-2.9 5.4-4.1 8.5-4.1-.9 3.7-4.3 6.3-8.5 6.3z", "M12 17.3c-2.3-2.7-2.7-6.4 0-11 2.7 4.6 2.3 8.3 0 11z"],
  // Connected nodes: reasoning and learning
  intellect: [circle(6, 6, 2), circle(18, 6, 2), circle(12, 12, 2), circle(6, 18, 2), circle(18, 18, 2), "M8 6h8", "M7.4 7.4l3.2 3.2", "M16.6 7.4l-3.2 3.2", "M10.6 13.4l-3.2 3.2", "M13.4 13.4l3.2 3.2"],
  // Pen nib
  creativity: ["M12 3.5 18 10l-2.5 7.5h-7L6 10z", "M12 3.5v7", circle(12, 12, 1.5), "M8.5 17.5h7", "M9.5 20.5h5"],
  // Speech bubble
  connection: ["M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 16h-7.5L7 19.5V16H5a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 5 4.5z", "M8.5 10.3h.01", "M12 10.3h.01", "M15.5 10.3h.01"],
  // Mountain with a summit line: steady under load
  discipline: ["M2.5 19.5 9.5 7l3.6 6.3 2.3-3.4 6.1 9.6z", "M7.6 10.4l1.9 1.6 1.8-1.3"],
  // Heart with a pulse line
  healthy: ["M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z", "M7 12.5h2.5l1.5-2.5 2 4 1.5-1.5H17"],
  // Briefcase
  career: ["M4.5 8h15a1 1 0 0 1 1 1v9.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z", "M9 8V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2", "M3.5 13h17", "M12 12v2"],
};

export const BADGE_GLYPHS: Record<string, string[]> = {
  flag: ["M6.5 21V4", "M6.5 4.5h11l-2.2 3.7 2.2 3.8h-11"],
  calendar: ["M5 6.5h14a.5.5 0 0 1 .5.5v12a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5V7a.5.5 0 0 1 .5-.5z", "M4.5 10.5h15", "M8.5 4v4", "M15.5 4v4", "M9 15l2 2 4-4"],
  chevrons: ["M7 12.5 12 7.5l5 5", "M7 17.5l5-5 5 5"],
  check: ["M5 12.5l4.5 4.5L19 7.5"],
  repeat: ["M16.5 3.5l3 3-3 3", "M19.5 6.5H8a4 4 0 0 0-4 4v1", "M7.5 20.5l-3-3 3-3", "M4.5 17.5H16a4 4 0 0 0 4-4v-1"],
  sun: [circle(12, 12, 4), "M12 2.8v2.4", "M12 18.8v2.4", "M2.8 12h2.4", "M18.8 12h2.4", "M5.5 5.5l1.7 1.7", "M16.8 16.8l1.7 1.7", "M5.5 18.5l1.7-1.7", "M16.8 7.2l1.7-1.7"],
  scroll: ["M9 6.5h10.5", "M9 12h10.5", "M9 17.5h10.5", "M4.5 6.5h.01", "M4.5 12h.01", "M4.5 17.5h.01"],
  book: ["M12 6.5c-2-1.4-4.6-2-7.5-2v13c2.9 0 5.5.6 7.5 2 2-1.4 4.6-2 7.5-2v-13c-2.9 0-5.5.6-7.5 2z", "M12 6.5v13"],
  return: ["M9 14.5l-4.5-4.5L9 5.5", "M4.5 10h10a5 5 0 0 1 0 10h-3"],
  quote: ["M5 17.5c2.5-1 3.5-3 3.5-6V7H4.5v4.5h4", "M14 17.5c2.5-1 3.5-3 3.5-6V7h-4v4.5h4"],
  radar: ["M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z", "M12 7.5l4 3-1.5 5h-5l-1.5-5z"],
};

/** Icon paths for a trait key or a badge glyph name. */
export function glyphPaths(name: string): string[] {
  return TRAIT_ICONS[name as TraitKey] ?? BADGE_GLYPHS[name] ?? BADGE_GLYPHS.check!;
}

// ---------------------------------------------------------------- tier frames

function polygon(sides: number, r: number, rotation = -90, cx = 32, cy = 32): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const a = ((rotation + (360 / sides) * i) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

function star(points: number, outer: number, inner: number, cx = 32, cy = 32): string {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = ((-90 + (180 / points) * i) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

/** Outer frame per evolution tier on a 64×64 grid: more sides and points as a trait matures. */
export const TIER_FRAMES: readonly string[] = [
  circle(32, 32, 27), // Novice: plain disc
  polygon(4, 29, -90), // Developing: diamond
  polygon(6, 28, -90), // Proficient: hexagon
  polygon(8, 28, -67.5), // Advanced: octagon
  star(8, 30, 25), // Expert: eight-point star
  star(12, 30, 26.5), // Master: rosette
];

export function tierFramePath(tier: number): string {
  return TIER_FRAMES[Math.max(0, Math.min(TIER_FRAMES.length - 1, tier))]!;
}

/** Inner disc that carries the icon; the gap between frame and disc shows the tier colour. */
export const TIER_INNER = circle(32, 32, 19);

// ---------------------------------------------------------------- whole-badge SVG (used by the asset build + Remotion)

export interface EmblemOptions {
  color: string;
  tier: number;
  glyph: string;
  /** Muted when locked. */
  locked?: boolean;
  size?: number;
}

/** Self-contained SVG markup for a tier emblem or badge. */
export function emblemSvg({ color, tier, glyph, locked = false, size = 64 }: EmblemOptions): string {
  const base = locked ? "#3a3f4b" : color;
  const ticks = Array.from({ length: tier }, (_, i) => {
    const a = ((-90 + (360 / Math.max(tier, 1)) * i) * Math.PI) / 180;
    return `<circle cx="${(32 + 23.2 * Math.cos(a)).toFixed(2)}" cy="${(32 + 23.2 * Math.sin(a)).toFixed(2)}" r="1.3" fill="#0f1218" opacity=".55"/>`;
  }).join("");
  const paths = glyphPaths(glyph)
    .map((d) => `<path d="${d}"/>`)
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">` +
    `<path d="${tierFramePath(tier)}" fill="${base}" opacity="${locked ? 0.5 : 0.95}"/>` +
    `<path d="${tierFramePath(tier)}" fill="none" stroke="#ffffff" stroke-opacity=".18" stroke-width="1"/>` +
    ticks +
    `<path d="${TIER_INNER}" fill="#11141b"/>` +
    `<g transform="translate(20 20)" fill="none" stroke="${locked ? "#6b7280" : color}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths}</g>` +
    `</svg>`
  );
}

/** Self-contained SVG markup for a plain trait icon. */
export function traitIconSvg(trait: TraitKey, size = 24, color?: string): string {
  const c = color ?? getTrait(trait)?.color ?? "#e5e7eb";
  const paths = TRAIT_ICONS[trait].map((d) => `<path d="${d}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
}

// ---------------------------------------------------------------- background patterns + decoration

export const PATTERN_KEYS = ["plain", "dots", "contours", "waves", "constellation"] as const;
export type PatternKey = (typeof PATTERN_KEYS)[number];

/**
 * Tileable SVG for a background pattern, drawn in one colour at low opacity.
 * Returns null for "plain". Used as a CSS background-image (data URI).
 */
export function patternSvg(key: string, color = "#ffffff"): string | null {
  switch (key) {
    case "dots":
      return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="2" cy="2" r="1" fill="${color}" fill-opacity=".14"/></svg>`;
    case "contours": {
      const lines = [0, 1, 2, 3, 4, 5]
        .map((i) => `<path d="M-10 ${30 + i * 26}c40-${18 + i * 2} 80 ${22 - i} 120-4s80-${14 + i} 130 6" fill="none" stroke="${color}" stroke-opacity=".08" stroke-width="1.2"/>`)
        .join("");
      return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180">${lines}</svg>`;
    }
    case "waves": {
      const lines = [0, 1, 2, 3]
        .map((i) => `<path d="M0 ${12 + i * 24}q20-10 40 0t40 0 40 0" fill="none" stroke="${color}" stroke-opacity=".07" stroke-width="1.4"/>`)
        .join("");
      return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="96">${lines}</svg>`;
    }
    case "constellation": {
      const stars: [number, number][] = [[20, 30], [70, 18], [120, 52], [96, 110], [40, 96], [150, 140], [180, 70]];
      const links = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [3, 5], [2, 6]]
        .map(([a, b]) => `<path d="M${stars[a!]![0]} ${stars[a!]![1]}L${stars[b!]![0]} ${stars[b!]![1]}" stroke="${color}" stroke-opacity=".07"/>`)
        .join("");
      const dots = stars.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="${color}" fill-opacity=".18"/>`).join("");
      return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="160">${links}${dots}</svg>`;
    }
    default:
      return null;
  }
}

/** Points of a radar polygon (values 0..1 per axis) on a square of `size`, axes starting at 12 o'clock. */
export function radarPoints(values: number[], size: number, inset = 0.1): [number, number][] {
  const c = size / 2;
  const r = c * (1 - inset);
  return values.map((v, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / values.length;
    const k = Math.max(0, Math.min(1, v));
    return [c + Math.cos(a) * r * k, c + Math.sin(a) * r * k];
  });
}

export const TRAIT_ORDER = TRAITS.map((t) => t.key);
