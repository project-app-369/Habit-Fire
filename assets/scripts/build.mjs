#!/usr/bin/env node
/**
 * HabitFire asset generator.
 *
 * Every sprite is drawn here as a pixel grid (one character = one pixel, see PALETTE),
 * then written out as an optimised SVG (one <path> per colour, horizontal runs merged).
 * Maps are composed from 8x8 tiles with a seeded generator so they are reproducible.
 *
 * Outputs (all committed, regenerate with `pnpm assets:build`):
 *   assets/svg/<category>/<key>.svg   individual files (web: import or copy to /public)
 *   assets/manifest.json              keys, names, sizes, files, map nodes (tooling / other clients)
 *   assets/index.ts                   typed module with the SVG markup inlined (web + Expo)
 *   assets/preview.html               self-contained gallery, open it in any browser
 *
 * Flame-skin colours and weekly boss names come from @habit-fire/core, so the art
 * always matches the catalog. Build core first (`pnpm --filter @habit-fire/core build`).
 */
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

let core;
try {
  core = await import(new URL("../../packages/core/dist/index.js", import.meta.url).href);
} catch {
  console.error("Could not load @habit-fire/core. Run `pnpm --filter @habit-fire/core build` first.");
  process.exit(1);
}
const { SHOP_ITEMS, WEEKLY_BOSSES } = core;

/* ------------------------------------------------------------------ palette */

/** Shared palette. Keys are the characters used in the grids; '.' is transparent. */
const PALETTE = {
  K: "#0b0c10", // outline / obsidian
  k: "#262936", // slag
  g: "#3f3f46", // ash
  G: "#71717a", // light ash
  w: "#fff7ed", // white-hot
  o: "#ff6b2c", // ember
  O: "#c2410c", // deep ember
  y: "#ffb84d", // blaze gold
  Y: "#fde68a", // pale gold
  b: "#38bdf8", // inferno blue
  B: "#0369a1", // deep blue
  c: "#a5f3fc", // ice
  p: "#a855f7", // void violet
  P: "#6b21a8", // deep violet
  v: "#22c55e", // verdant
  V: "#15803d", // deep verdant
  l: "#a3e635", // lime
  r: "#ef4444", // vitality red
  R: "#7f1d1d", // deep red
  s: "#f2c6a0", // skin
  S: "#c48a63", // skin shade
  n: "#78350f", // leather / wood
  N: "#451a03", // dark wood
  m: "#cbd5e1", // steel
  M: "#64748b", // dark steel
};

/* ------------------------------------------------------------- grid helpers */

function check(name, rows, width, placeholders = "") {
  rows.forEach((row, i) => {
    if (row.length !== width) throw new Error(`${name}: row ${i} is ${row.length} wide, expected ${width}: "${row}"`);
    for (const ch of row) if (ch !== "." && !(ch in PALETTE) && !placeholders.includes(ch)) throw new Error(`${name}: unknown colour "${ch}" in row ${i}`);
  });
  return rows;
}

const reverse = (s) => [...s].reverse().join("");
/** Left half -> full width (sprite is symmetric left/right). */
const mirrorX = (name, half) => check(name, half, half[0].length).map((r) => r + reverse(r));
/** Top half -> full height. */
const mirrorY = (rows) => [...rows, ...[...rows].reverse()];
/** Top-left quarter -> full sprite. */
const mirrorXY = (name, quarter) => mirrorY(mirrorX(name, quarter));

/** Overlay grid: any non-'.' pixel replaces the base pixel. */
function overlay(base, top) {
  return base.map((row, y) => {
    const o = top[y];
    if (!o) return row;
    return [...row].map((ch, x) => (o[x] && o[x] !== "." ? o[x] : ch)).join("");
  });
}

/** Character substitution, e.g. palette swaps for skins. */
const recolor = (rows, map) => rows.map((r) => [...r].map((ch) => map[ch] ?? ch).join(""));

/** Builds a grid from rectangles: [colourChar, x, y, w, h]. */
function fromRects(w, h, rects) {
  const g = Array.from({ length: h }, () => Array(w).fill("."));
  for (const [c, x, y, rw, rh] of rects) for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) g[y + j][x + i] = c;
  return g.map((r) => r.join(""));
}

/** Pixel grid -> path data per colour, merging horizontal runs. */
function gridPaths(rows, colors, ox = 0, oy = 0) {
  const byColor = new Map();
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === ".") {
        x++;
        continue;
      }
      let end = x;
      while (end < row.length && row[end] === ch) end++;
      const fill = colors[ch] ?? PALETTE[ch];
      byColor.set(fill, (byColor.get(fill) ?? "") + `M${x + ox} ${y + oy}h${end - x}v1h-${end - x}z`);
      x = end;
    }
  });
  return [...byColor].map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join("");
}

const svgDoc = (w, h, body, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="crispEdges"><title>${title}</title>${body}</svg>`;

function spriteSvg(rows, title, colors = {}) {
  const h = rows.length;
  const w = rows[0].length;
  return svgDoc(w, h, gridPaths(rows, colors), title);
}

/* --------------------------------------------------------------- characters */

/** Shared 16x16 hero body. H hair/hood, C clothes, D clothes shade, A accent, L legs, F feet. */
const HERO_BODY = check("hero", [
  "................",
  ".....KKKKKK.....",
  "....KHHHHHHK....",
  "...KHHHHHHHHK...",
  "...KHsssssssK...",
  "...KsKsssKssK...",
  "...KsssssssSK...",
  "....KSSSSSSK....",
  "...KKCCAACCKK...",
  "..KsKCCAACCKsK..",
  "..KsKCCCCCCKsK..",
  "..KKKDDAADDKKK..",
  "....KLLKKLLK....",
  "....KLLKKLLK....",
  "....KFFKKFFK....",
  "....KKK..KKK....",
], 16, "HCDALF");

function hero(colors, extra) {
  return check("hero", overlay(recolor(HERO_BODY, colors), extra), 16);
}

const HEROES = [
  {
    key: "forgewright",
    name: "Forgewright",
    description: "Craft hero. Hammers raw effort into finished work.",
    attribute: "craft",
    rows: hero({ H: "n", C: "n", D: "N", A: "o", L: "M", F: "N" }, [
      "................",
      "................",
      "................",
      "....oooooooo....",
      "............KKKK",
      "............KmmK",
      "............KmmK",
      "............KKnK",
      "..............nK",
      "..............nK",
      "..............nK",
      "..............KK",
    ]),
  },
  {
    key: "ironheart",
    name: "Ironheart",
    description: "Vitality hero. Shield up, never skips a rep.",
    attribute: "vitality",
    rows: hero({ H: "m", C: "r", D: "R", A: "y", L: "M", F: "k" }, [
      "................",
      "................",
      "....MMMMMMMM....",
      "..............K.",
      ".............KmK",
      ".............KmK",
      ".............KmK",
      ".............KmK",
      "KKKK.........KmK",
      "KrrK........Kyyy",
      "KryK..........n.",
      "KrrK..........n.",
      ".KK.............",
    ]),
  },
  {
    key: "ember_ranger",
    name: "Ember Ranger",
    description: "Focus hero. One target, one arrow, no distractions.",
    attribute: "focus",
    rows: hero({ H: "B", C: "b", D: "B", A: "y", L: "k", F: "N" }, [
      "................",
      "................",
      "................",
      "................",
      "............Kn..",
      ".....b...b..w.n.",
      "............w..n",
      "............w..n",
      "............w..n",
      "............w..n",
      "............w..n",
      "............w.n.",
      "............Kn..",
    ]),
  },
  {
    key: "ash_sage",
    name: "Ash Sage",
    description: "Mind hero. Reads the runes, remembers everything.",
    attribute: "mind",
    rows: hero({ H: "p", C: "p", D: "P", A: "Y", L: "P", F: "k" }, [
      "............KKK.",
      "...........KcwcK",
      "...........KcccK",
      "............KnK.",
      ".............n..",
      ".............n..",
      ".............n..",
      ".....GGGGGG..n..",
      "......GGGG...n..",
      ".............n..",
      ".............n..",
      ".............n..",
      ".............n..",
      ".............n..",
      ".............n..",
    ]),
  },
];

const CINDER = check("cinder", [
  "................",
  ".......KK.......",
  "......KyK.......",
  "......KyoK......",
  ".....KyooK......",
  "....KyooooK.....",
  "...KyooooooK....",
  "...KoooooooK....",
  "..KooKwoKwooK...",
  "..KooKKoKKooK...",
  "..KoooooooooK...",
  "..KooyyyyyooK...",
  "...KoyyyyyoK....",
  "....KoooooK.....",
  ".....KKKKK......",
  "................",
], 16);

/* ------------------------------------------------------------------- bosses */

const BOSS_ART = {
  procrastination_wyrm: mirrorX("wyrm", [
    "................",
    "..KK............",
    "..KyK...........",
    "...KyK..........",
    "...KyyK....KKKKK",
    "....KyyKKKKppppp",
    ".....KKpppppppPP",
    "......KppppppppP",
    "......KpKKKKpppp",
    "......KpKyyKpppp",
    "......KppppppppP",
    ".......KppppppPP",
    "........KpppppPY",
    ".........KpKpppY",
    "..KK......KKKKKK",
    ".KPPK....KppppPP",
    "KPPPPK..KpppppYY",
    "KPpPPPKKpppppYYY",
    "KPPpPPPKpppppYYY",
    ".KPPpPPKppppppYY",
    "..KPPpPKpppppYYY",
    "...KPPKpppppppYY",
    "....KKKppppppYYY",
    "......KpppppppYY",
    "......KppKKpppYY",
    ".....KpppK.KpppY",
    ".....KwwwK..KKKK",
    "......KKK.......",
    "................",
    "................",
    "................",
    "................",
  ]),
  slag_golem: mirrorX("golem", [
    "................",
    "................",
    "................",
    "................",
    "...........KKKKK",
    "..........KgggGG",
    ".........KggggGG",
    ".........KgKKKgg",
    ".........KgKyoKg",
    ".........KgKKKgg",
    ".........KggggKK",
    "..........KggKoy",
    "....KKKKKKKKKKKK",
    "...KgggGGKkkkkkk",
    "..KggGGGgKkooook",
    "..KgGGggggKkoyyo",
    "..KgggggggKkoyyy",
    "..KggKgggggKkooo",
    "..KggKKggggKkkkk",
    "..KggKKggggggggg",
    "..KgoKKgggKKKKKK",
    "..KggKKggggK....",
    "..KKKK.KggggK...",
    "..KoyK.KggggK...",
    "..KKKK.KgggoK...",
    ".......KggggK...",
    "......KgggggK...",
    "......KGGGGGK...",
    "......KKKKKKK...",
    "................",
    "................",
    "................",
  ]),
  ash_wraith: mirrorX("wraith", [
    "................",
    "................",
    "...........KKKKK",
    ".........KKGGGGG",
    "........KGGGGGGG",
    ".......KGGGkkkkk",
    ".......KGGkkkkkk",
    "......KGGkkkkkkk",
    "......KGGkkkcckk",
    "......KGGkkkcckk",
    "......KGGkkkkkkk",
    ".....KGGGkkkkkkk",
    "....KGGGGGkkkkkk",
    "...KGGwGGGGkkkkk",
    "..KGGwwGGGGGGkkk",
    ".KGGwGGGGGGGGGGG",
    ".KGwwGGGGGGPGGGG",
    "KGGwGKGGGGGGPGGG",
    "KGwGK.KGGGGGGPGG",
    "KwGK..KGGgGGGGGG",
    "KGK...KGGGgGGGGG",
    ".K....KGGGGgGGGG",
    "......KGGGGGgGGG",
    ".......KGGGGGGgG",
    ".......KGGKGGGGG",
    "........KK.KGGKG",
    "...........KK.KG",
    "..............KK",
    ".............K..",
    "................",
    "................",
    "................",
  ]),
  burnout_hydra: mirrorX("hydra", [
    "................",
    "............KKKK",
    "...........KrrrR",
    "..KKKK.....KyKrR",
    ".KrrrRK....KrrrR",
    "KryKrRK....KrwwR",
    "KrrrrRK.....KrrR",
    ".KwwrRK.....KrrR",
    "..KKrRK.....KrrR",
    "...KrRK.....KrrR",
    "...KrRK.....KrrR",
    "...KrrRK...KrrrR",
    "....KrrRK.KrrrRR",
    "....KrrrRKrrrrRR",
    "...KKrrrrrrrrrrR",
    "..KrrrrrrrrrrrRR",
    ".KrrrrrrrRoooooo",
    ".KrrrrrrRooyyyyy",
    ".KRrrrrrRooyyyyy",
    "..KRrrrrRoooyyyy",
    "..KRRrrrrRoooooo",
    "...KRRrrrrRRRRRR",
    "....KRRrrrrrrrrr",
    "....KRKKRRrrrrrr",
    "....KRK..KRRRRRR",
    "...KRRK...KKKKKK",
    "...KwwK.........",
    "...KKKK.........",
    "................",
    "................",
    "................",
    "................",
  ]),
};

const BOSS_DESCRIPTIONS = {
  procrastination_wyrm: "Sleeps on a hoard of 'later'. Every finished task pries one eye open.",
  slag_golem: "Cooled slag and heavy habits. Chip it down one rep at a time.",
  ash_wraith: "Drifts in when streaks go cold. Daylight and done-lists burn it away.",
  burnout_hydra: "Cut one head of overwork and two grow back. Rest days are its weakness.",
};

/* ----------------------------------------------------------------- elements */

const FLAME_CORE = [
  ["o", 7, 1, 2, 2], ["o", 6, 3, 4, 2], ["o", 5, 5, 6, 2], ["o", 4, 7, 8, 4], ["o", 5, 11, 6, 2], ["o", 6, 13, 4, 1], ["o", 10, 4, 1, 1], ["o", 4, 5, 1, 1],
  ["y", 7, 6, 2, 2], ["y", 6, 8, 4, 3], ["y", 7, 11, 2, 1],
  ["w", 7, 9, 2, 2],
];

const FLAME_STAGES = {
  cold_ash: fromRects(16, 16, [["g", 4, 12, 8, 2], ["g", 6, 10, 4, 2], ["G", 7, 9, 1, 1], ["G", 9, 11, 1, 1]]),
  spark: fromRects(16, 16, [["o", 7, 8, 2, 2], ["o", 6, 10, 4, 3], ["o", 7, 13, 2, 1], ["o", 9, 7, 1, 1], ["y", 7, 11, 2, 1], ["w", 7, 11, 1, 1]]),
  ember: fromRects(16, 16, [["o", 7, 4, 2, 2], ["o", 6, 6, 4, 2], ["o", 5, 8, 6, 4], ["o", 6, 12, 4, 1], ["o", 7, 13, 2, 1], ["o", 10, 6, 1, 1], ["y", 7, 8, 2, 2], ["y", 6, 10, 4, 2], ["w", 7, 10, 2, 1]]),
  blaze: fromRects(16, 16, FLAME_CORE),
  inferno: recolor(fromRects(16, 16, [...FLAME_CORE, ["o", 2, 7, 1, 3], ["o", 13, 6, 1, 3], ["o", 3, 3, 1, 1], ["o", 12, 2, 1, 1], ["y", 13, 8, 1, 1], ["y", 2, 9, 1, 1]]), { o: "b", y: "c" }),
};

const ELEMENTS = [
  ...Object.entries(FLAME_STAGES).map(([stage, rows]) => ({
    key: `flame_${stage}`,
    name: `Flame: ${stage.replace("_", " ")}`,
    description: "Daily flame stage icon (Daily Ignition ratio).",
    group: "flame_stage",
    rows,
  })),
  {
    key: "attr_vitality",
    name: "Vitality",
    description: "Attribute icon: body, health, movement.",
    group: "attribute",
    rows: mirrorX("vitality", [
      "................",
      "................",
      "..KKKK..",
      ".KrrrrK.",
      "KrwrrrrK",
      "Krwrrrrr",
      "Krrrrrrr",
      "Krrrrrrr",
      ".KrrrrrR",
      "..KrrrrR",
      "...KrrrR",
      "....KrrR",
      ".....KrR",
      "......KR",
      ".......K",
      "........",
    ].map((r) => r.slice(0, 8))),
  },
  {
    key: "attr_focus",
    name: "Focus",
    description: "Attribute icon: deep work, attention.",
    group: "attribute",
    rows: mirrorXY("focus", ["........", ".....KKK", "...KKbbb", "..KbbbBB", ".KbbBBcc", ".KbBccBB", "KbbBcBww", "KbBcBwyy"]),
  },
  {
    key: "attr_craft",
    name: "Craft",
    description: "Attribute icon: making, building, shipping.",
    group: "attribute",
    rows: check("craft", [
      "................",
      "...........y....",
      "..........yoy...",
      "...........y....",
      "................",
      ".KKKKKKKKKKKKK..",
      "KmmmmmmmmmmmmmK.",
      ".KKmmmmmmmmmMK..",
      "...KMmmmmmMK....",
      "....KMmmmMK.....",
      "....KMMMMMK.....",
      "...KMMMMMMMK....",
      "..KMMMMMMMMMK...",
      "..KKKKKKKKKKK...",
      "................",
      "................",
    ], 16),
  },
  {
    key: "attr_mind",
    name: "Mind",
    description: "Attribute icon: learning, reflection.",
    group: "attribute",
    rows: mirrorXY("mind", ["........", "........", "......KK", "....KKpp", "..KKppPP", ".KppPPKK", "KpPPKccc", "KpPKccwK"]),
  },
  {
    key: "item_spark",
    name: "Spark",
    description: "Currency. Earned from completions, spent in the shop.",
    group: "item",
    rows: mirrorXY("spark", ["........", ".......K", "......Ky", "......Ky", ".....Kyy", "...KKyyY", ".KKyyyYw", "KyyyyYww"]),
  },
  {
    key: "item_streak_shield",
    name: "Streak Shield",
    description: "Saves a streak on one missed day.",
    group: "item",
    rows: mirrorX("shield", [
      "........",
      ".KKKKKKK",
      ".KmmmmmM",
      ".KmBBBBB",
      ".KmBbbbb",
      ".KmBbbbo",
      ".KmBbboy",
      ".KmBbboy",
      ".KmBbooy",
      "..KmBboo",
      "..KmBbbo",
      "...KmBbb",
      "....KmBb",
      ".....KmB",
      "......Km",
      ".......K",
    ]),
  },
  {
    key: "item_xp_crystal",
    name: "XP Crystal",
    description: "Experience. Fills the level bar.",
    group: "item",
    rows: mirrorX("xp", [
      "........",
      "........",
      ".....KKK",
      "....Kccb",
      "...Kcccb",
      "..Kcwccb",
      ".Kcccbbb",
      ".KbbbbBB",
      "..KbbbBB",
      "...KbbBB",
      "....KbBB",
      ".....KbB",
      "......KB",
      ".......K",
      "........",
      "........",
    ]),
  },
  {
    key: "item_quest_scroll",
    name: "Quest Scroll",
    description: "Daily quest marker.",
    group: "item",
    rows: check("scroll", [
      "................",
      "................",
      "..KKKKKKKKKKKK..",
      ".KnYYYYYYYYYYnK.",
      ".KKYYYYYYYYYYKK.",
      "..KYkkkkkkkkYK..",
      "..KYYYYYYYYYYK..",
      "..KYkkkkkkYYYK..",
      "..KYYYYYYYYYYK..",
      "..KYkkkkkkkkYK..",
      "..KYYYYYYYYYYK..",
      "..KYkkkkkYYrYK..",
      ".KKYYYYYYYrRYKK.",
      ".KnYYYYYYYYYYnK.",
      "..KKKKKKKKKKKK..",
      "................",
    ], 16),
  },
  {
    key: "item_trophy",
    name: "Trophy",
    description: "Achievement unlocked.",
    group: "item",
    rows: mirrorX("trophy", [
      "........",
      "..KKKKKK",
      "KKKyyyyY",
      "KyKyyyyY",
      "KyKyyyyY",
      ".KKyyyyY",
      "...KyyyY",
      "....KyyY",
      ".....KyY",
      "......Ky",
      "......KY",
      ".....Kyy",
      "....KKKK",
      "....KnnN",
      "....KKKK",
      "........",
    ]),
  },
  {
    key: "item_boss_skull",
    name: "Boss Mark",
    description: "Weekly boss quest marker.",
    group: "item",
    rows: mirrorX("skull", [
      "........",
      "........",
      "....KKKK",
      "...KwwwG",
      "..KwwwwG",
      "..KwKKwG",
      "..KwKrKG",
      "..KwwwwG",
      "...KwwwK",
      "...KwKwG",
      "....KKKK",
      "........",
      "........",
      "........",
      "........",
      "........",
    ]),
  },
  {
    key: "sound_forge_rain",
    name: "Forge Rain",
    description: "Soundscape icon (shop item forge_rain).",
    group: "soundscape",
    rows: check("rain", [
      "................",
      "................",
      ".....KKKK.......",
      "....KGGGGKKKK...",
      "..KKGGGGGGGGGK..",
      ".KGGGGGGGGGGGGK.",
      ".KgGGGGGGGGGGgK.",
      ".KggggggggggggK.",
      "..KKKKKKKKKKKK..",
      "...b...b...b....",
      "..b...b...b.....",
      "................",
      "....b...b...b...",
      "...b...b...b....",
      "................",
      "................",
    ], 16),
  },
  {
    key: "sound_crackling_hearth",
    name: "Crackling Hearth",
    description: "Soundscape icon (shop item crackling_hearth).",
    group: "soundscape",
    rows: check("hearth", [
      "................",
      ".KKKKKKKKKKKKKK.",
      ".KRrRrRrRrRrRrK.",
      ".KrRKKKKKKKKRrK.",
      ".KRKkkkkkkkkKRK.",
      ".KrKkkkkokkkKrK.",
      ".KRKkkkoyokkKRK.",
      ".KrKkkoyyyokKrK.",
      ".KRKkoyywyokKRK.",
      ".KrKkoyyyyokKrK.",
      ".KRKNnoyyonNKRK.",
      ".KrKNNnnnnNNKrK.",
      ".KKKKKKKKKKKKKK.",
      "................",
      "................",
      "................",
    ], 16),
  },
];

/* --------------------------------------------------------------------- maps */

const TILE = 8;
const TILES = {
  ground: ["kkkkkkkk", "kkgkkkkk", "kkkkkkkk", "kkkkkgkk", "kkkkkkkk", "kgkkkkkk", "kkkkkkgk", "kkkkkkkk"],
  ground2: ["kkkkkkkk", "kkkkkkkk", "kkkkgkkk", "kkkkkkkk", "kkkkkkkk", "kkkkkkkk", "gkkkkkkk", "kkkkkkkk"],
  rock: ["kkKKKKkk", "kKgggGKk", "KggggGGK", "KgggggGK", "KggggggK", "KkgggggK", "kKkkkkKk", "kkKKKKkk"],
  lava: ["oooooooo", "ooyyoooo", "oyyyyooo", "ooyyoooO", "ooooooOO", "oooooyyo", "OoooyyyO", "OOoooooO"],
  path: ["nnnnnnnn", "nNnnnnnn", "nnnnnnNn", "nnnnnnnn", "nnnNnnnn", "nnnnnnnn", "nNnnnnnn", "nnnnnNnn"],
  bridge: ["NnnNnnNn", "KKKKKKKK", "nNnnNnnN", "nnnnnnnn", "nNnnNnnN", "KKKKKKKK", "NnnNnnNn", "nnnnnnnn"],
  tree: ["kkkNkNkk", "kkNkNkkN", "kNkkNkNk", "kkNkNNkk", "kkkNNkkk", "kkkNNkkk", "kkKNNKkk", "kkkKKkkk"],
  house: ["kkkKKkkk", "kkKOOKkk", "kKOOOOKk", "KOOOOOOK", "KnnnnnnK", "KnynnKnK", "KnynnKnK", "KKKKKKKK"],
  anvil: ["kkkkkkkk", "kKKKKKKk", "KmmmmmmK", "kKMmmMKk", "kkKMMKkk", "kKMMMMKk", "KKKKKKKK", "kkkkkkkk"],
  obsidian: ["KKKKKKKK", "KkKKKKKK", "KKKKKKkK", "KKKKKKKK", "KKKpKKKK", "KKKKKKKK", "KKKKKKKk", "KkKKKKKK"],
  crystal: ["KKKKKKKK", "KKKKpKKK", "KKKpPpKK", "KKpPcPpK", "KKKpPpKK", "KKKKpKKK", "KkKKKKKK", "KKKKKKKK"],
  lair: ["kkKKKKkk", "kKRrrRKk", "KRroorRK", "KroyyorK", "KroyyorK", "KRroorRK", "kKRrrRKk", "kkKKKKkk"],
};
for (const [name, rows] of Object.entries(TILES)) check(`tile ${name}`, rows, TILE);

const NODE = check("node", ["..KKKK..", ".KyyyyK.", "KyYwwYyK", "KywwwwyK", "KywwwwyK", "KyYwwYyK", ".KyyyyK.", "..KKKK.."], 8);
const BOSS_NODE = recolor(NODE, { y: "r", Y: "o" });

function rng(seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smoothed value noise, 0..1 per tile. */
function noise(w, h, rand, passes = 2) {
  let g = Array.from({ length: h }, () => Array.from({ length: w }, () => rand()));
  for (let p = 0; p < passes; p++) {
    g = g.map((row, y) =>
      row.map((_, x) => {
        let sum = 0;
        let n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const v = g[y + dy]?.[x + dx];
            if (v !== undefined) {
              sum += v;
              n++;
            }
          }
        return sum / n;
      }),
    );
  }
  // stretch to 0..1
  const flat = g.flat();
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  return g.map((row) => row.map((v) => (v - lo) / (hi - lo || 1)));
}

function carvePath(tiles, points, rand) {
  for (let i = 0; i < points.length - 1; i++) {
    let [x, y] = points[i];
    const [tx, ty] = points[i + 1];
    while (x !== tx || y !== ty) {
      const set = () => (tiles[y][x] = tiles[y][x] === "lava" ? "bridge" : "path");
      set();
      const moveX = x !== tx && (y === ty || rand() < 0.6);
      if (moveX) x += Math.sign(tx - x);
      else y += Math.sign(ty - y);
    }
    tiles[y][x] = "path";
  }
}

const MAPS = [
  {
    key: "map_ember_vale",
    name: "Ember Vale",
    description: "Starting region: the forge village and the road to the first lair.",
    w: 24,
    h: 14,
    seed: "ember-vale",
    terrain: (v) => (v < 0.16 ? "lava" : v > 0.86 ? "rock" : v > 0.74 ? "tree" : v > 0.45 ? "ground2" : "ground"),
    nodes: [[2, 11], [6, 9], [9, 5], [13, 7], [17, 4], [21, 2]],
    props: [["house", 1, 9], ["house", 3, 9], ["anvil", 2, 12], ["house", 1, 12]],
  },
  {
    key: "map_ashen_wastes",
    name: "Ashen Wastes",
    description: "Middle region: lava rivers, slag fields and broken roads.",
    w: 24,
    h: 14,
    seed: "ashen-wastes",
    terrain: (v) => (v < 0.36 ? "lava" : v > 0.8 ? "rock" : v > 0.7 ? "tree" : v > 0.5 ? "ground" : "ground2"),
    nodes: [[1, 2], [5, 4], [8, 10], [12, 8], [16, 11], [19, 6], [22, 3]],
    props: [["anvil", 12, 9]],
  },
  {
    key: "map_wyrm_caldera",
    name: "Wyrm's Caldera",
    description: "Boss arena: an obsidian island inside a ring of lava.",
    w: 24,
    h: 14,
    seed: "wyrm-caldera",
    arena: true,
    nodes: [[2, 7], [7, 7], [12, 7]],
    props: [],
  },
];

function buildMap(def) {
  const rand = rng(def.seed);
  const n = noise(def.w, def.h, rand);
  let tiles;
  if (def.arena) {
    const cx = (def.w - 1) / 2;
    const cy = (def.h - 1) / 2;
    tiles = n.map((row, y) =>
      row.map((v, x) => {
        const d = Math.hypot((x - cx) / 1.6, y - cy) + (v - 0.5) * 1.6;
        if (d < 2.6) return v > 0.7 ? "crystal" : "obsidian";
        if (d < 4.6) return "lava";
        return v > 0.6 ? "rock" : "ground";
      }),
    );
  } else {
    tiles = n.map((row) => row.map((v) => def.terrain(v)));
  }
  carvePath(tiles, def.nodes, rand);
  for (const [t, x, y] of def.props) tiles[y][x] = t;
  const last = def.nodes[def.nodes.length - 1];
  tiles[last[1]][last[0]] = "lair";

  const W = def.w * TILE;
  const H = def.h * TILE;
  const used = new Set(tiles.flat());
  const defs = [...used].map((t) => `<g id="t-${t}">${gridPaths(TILES[t], {})}</g>`).join("");
  const uses = tiles
    .flatMap((row, y) => row.map((t, x) => `<use href="#t-${t}" x="${x * TILE}" y="${y * TILE}"/>`))
    .join("");
  const nodeMarks = def.nodes
    .map(([x, y], i) => gridPaths(i === def.nodes.length - 1 ? BOSS_NODE : NODE, {}, x * TILE, y * TILE))
    .join("");
  return {
    svg: svgDoc(W, H, `<defs>${defs}</defs>${uses}${nodeMarks}`, def.name),
    width: W,
    height: H,
    meta: {
      tileSize: TILE,
      tiles: { w: def.w, h: def.h },
      // Path stops in pixel coordinates (centre of the tile); the last one is the boss lair.
      nodes: def.nodes.map(([x, y], i) => ({ index: i, x: x * TILE + TILE / 2, y: y * TILE + TILE / 2, boss: i === def.nodes.length - 1 })),
    },
  };
}

/* -------------------------------------------------------------------- build */

const assets = [];
const add = (category, a) => assets.push({ category, ...a });

for (const h of HEROES) add("characters", { key: h.key, name: h.name, description: h.description, svg: spriteSvg(h.rows, h.name), meta: { role: "hero", attribute: h.attribute } });

// Cinder, the flame companion, in every flame skin from the shop catalog.
for (const skin of SHOP_ITEMS.filter((i) => i.category === "flame_skin")) {
  const colors = { o: skin.colors.core, y: skin.colors.glow };
  const isDefault = skin.key === core.DEFAULT_FLAME_SKIN;
  add("characters", {
    key: isDefault ? "cinder" : `cinder_${skin.key}`,
    name: isDefault ? "Cinder" : `Cinder (${skin.name})`,
    description: `Flame companion wearing the ${skin.name} skin.`,
    svg: spriteSvg(CINDER, `Cinder ${skin.name}`, colors),
    meta: { role: "companion", flameSkin: skin.key },
  });
  add("elements", {
    key: `flame_skin_${skin.key}`,
    name: skin.name,
    description: `Shop flame skin icon (${skin.key}).`,
    svg: spriteSvg(FLAME_STAGES.blaze, skin.name, colors),
    meta: { group: "flame_skin", flameSkin: skin.key },
  });
}

for (const boss of WEEKLY_BOSSES) {
  const rows = BOSS_ART[boss.key];
  if (!rows) throw new Error(`No boss art for ${boss.key}`);
  check(boss.key, rows, 32);
  add("bosses", { key: boss.key, name: boss.name, description: BOSS_DESCRIPTIONS[boss.key], svg: spriteSvg(rows, boss.name), meta: { role: "weekly_boss" } });
}

for (const e of ELEMENTS) {
  check(e.key, e.rows, 16);
  add("elements", { key: e.key, name: e.name, description: e.description, svg: spriteSvg(e.rows, e.name), meta: { group: e.group } });
}

for (const m of MAPS) {
  const built = buildMap(m);
  add("maps", { key: m.key, name: m.name, description: m.description, svg: built.svg, meta: built.meta });
}

// Sizes come from the generated SVG viewBox.
for (const a of assets) {
  const [, , w, h] = a.svg.match(/viewBox="([\d ]+)"/)[1].split(" ").map(Number);
  a.width = w;
  a.height = h;
  a.file = `svg/${a.category}/${a.key}.svg`;
}

rmSync(join(ROOT, "svg"), { recursive: true, force: true });
for (const a of assets) {
  const out = join(ROOT, a.file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, a.svg + "\n");
}

const manifest = {
  $comment: "Generated by assets/scripts/build.mjs. Do not edit by hand.",
  palette: PALETTE,
  assets: assets.map(({ svg, ...rest }) => rest),
};
writeFileSync(join(ROOT, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

const ts = `/* Generated by assets/scripts/build.mjs. Do not edit by hand. */

export type AssetCategory = "characters" | "bosses" | "elements" | "maps";

export interface MapNode {
  index: number;
  /** Pixel coordinates inside the map SVG (centre of the tile). */
  x: number;
  y: number;
  boss: boolean;
}

export interface GameAsset {
  key: string;
  category: AssetCategory;
  name: string;
  description: string;
  /** Native size in art pixels. Scale by whole numbers and keep \`image-rendering: pixelated\`. */
  width: number;
  height: number;
  /** Path of the SVG file relative to the assets folder. */
  file: string;
  /** Full SVG markup: web \`<img src={toDataUri(svg)}>\` or \`dangerouslySetInnerHTML\`; Expo \`<SvgXml xml={svg} />\` (react-native-svg). */
  svg: string;
  meta: Record<string, unknown> & { nodes?: MapNode[] };
}

/** Shared palette, same values as the web theme. */
export const PALETTE = ${JSON.stringify(PALETTE, null, 2)} as const;

export const ASSETS: readonly GameAsset[] = ${JSON.stringify(assets.map((a) => ({ key: a.key, category: a.category, name: a.name, description: a.description, width: a.width, height: a.height, file: a.file, svg: a.svg, meta: a.meta })), null, 2)};

const BY_KEY = new Map(ASSETS.map((a) => [a.key, a]));

export function getAsset(key: string): GameAsset | undefined {
  return BY_KEY.get(key);
}

export function assetsIn(category: AssetCategory): GameAsset[] {
  return ASSETS.filter((a) => a.category === category);
}

/** Sprite for a weekly boss quest, matched by the boss key from @habit-fire/core WEEKLY_BOSSES. */
export function bossAsset(bossKey: string): GameAsset | undefined {
  return BY_KEY.get(bossKey);
}

/** Cinder companion for a flame skin key from the shop catalog. */
export function cinderAsset(flameSkinKey: string): GameAsset | undefined {
  return ASSETS.find((a) => a.meta.role === "companion" && a.meta.flameSkin === flameSkinKey);
}

export function toDataUri(svg: string): string {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}
`;
writeFileSync(join(ROOT, "index.ts"), ts);

const CATEGORY_LABEL = { characters: "Characters", bosses: "Bosses", elements: "Elements & items", maps: "Maps" };
const card = (a) => {
  const scale = a.category === "maps" ? 3 : a.category === "bosses" ? 4 : 5;
  const nodes = a.meta.nodes ? ` · ${a.meta.nodes.length} stops` : "";
  return `<figure class="card ${a.category}"><div class="art"><img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(a.svg)}" alt="${a.name}" width="${a.width * scale}" height="${a.height * scale}"></div><figcaption><b>${a.name}</b><code>${a.key}</code><span>${a.width}×${a.height}px${nodes}</span><p>${a.description}</p></figcaption></figure>`;
};
const sections = Object.entries(CATEGORY_LABEL)
  .map(([cat, label]) => {
    const list = assets.filter((a) => a.category === cat);
    return `<section><h2>${label} <small>${list.length}</small></h2><div class="grid ${cat}">${list.map(card).join("")}</div></section>`;
  })
  .join("");
const swatches = Object.entries(PALETTE)
  .map(([k, v]) => `<li><i style="background:${v}"></i><code>${k}</code>${v}</li>`)
  .join("");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HabitFire Assets</title>
<style>
  :root { --bg:#0b0c10; --card:#14161d; --line:#262936; --text:#f4f4f5; --muted:#a1a1aa; --ember:#ff6b2c; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--text); font:14px/1.5 ui-sans-serif, system-ui, sans-serif; }
  main { max-width: 1100px; margin: 0 auto; padding: 24px 16px 64px; }
  header h1 { margin:0; font-size: 24px; } header p { color: var(--muted); margin: 4px 0 0; }
  h2 { font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin: 32px 0 12px; }
  h2 small { color: var(--ember); }
  .grid { display:grid; gap:12px; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  .grid.bosses { grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); }
  .grid.maps { grid-template-columns: 1fr; }
  .card { margin:0; background:var(--card); border:1px solid var(--line); border-radius:12px; overflow:hidden; display:flex; flex-direction:column; }
  .art { display:flex; align-items:center; justify-content:center; padding:16px; min-height:120px;
    background: radial-gradient(circle at 50% 60%, rgb(255 107 44 / .10), transparent 70%), repeating-conic-gradient(#101218 0 25%, #0d0f14 0 50%) 0 0/16px 16px; }
  .art img { image-rendering: pixelated; max-width: 100%; height: auto; }
  figcaption { padding: 10px 12px 12px; display:grid; gap:2px; }
  figcaption code { color: var(--ember); font-size: 12px; }
  figcaption span { color: var(--muted); font-size: 12px; }
  figcaption p { margin: 4px 0 0; color: var(--muted); font-size: 12px; }
  .palette { list-style:none; padding:0; display:grid; gap:6px; grid-template-columns: repeat(auto-fill, minmax(140px,1fr)); }
  .palette li { display:flex; gap:8px; align-items:center; font-size:12px; color:var(--muted); }
  .palette i { width:20px; height:20px; border-radius:4px; border:1px solid var(--line); }
</style>
</head>
<body>
<main>
<header><h1>HabitFire asset bundle</h1><p>${assets.length} pixel-art SVGs on one shared palette. Generated by <code>assets/scripts/build.mjs</code>.</p></header>
${sections}
<section><h2>Palette</h2><ul class="palette">${swatches}</ul></section>
</main>
</body>
</html>
`;
writeFileSync(join(ROOT, "preview.html"), html);

const bytes = assets.reduce((n, a) => n + a.svg.length, 0);
console.log(`Built ${assets.length} assets (${(bytes / 1024).toFixed(1)} KB of SVG) into ${relative(process.cwd(), ROOT) || "."}`);
