import { describe, expect, it } from "vitest";
import { addDays } from "./calendar.js";
import {
  TIERS,
  TRAITS,
  evaluateTrait,
  splitTraitXp,
  traitConsistency,
  traitLevelFromXp,
  traitLevelThreshold,
} from "./traits.js";
import { buildInsights, classifyTrend, computeAppearance, recentMonths } from "./insights.js";
import { emblemSvg, patternSvg, radarPoints, TRAIT_ICONS } from "./art.js";

const TODAY = "2026-11-29"; // a Sunday

/** Active dates: every `step` days going back `count` times from today. */
function every(step: number, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(TODAY, -i * step));
}

describe("trait XP", () => {
  it("splits XP over linked traits with diminishing shares", () => {
    expect(splitTraitXp(50, ["body"])).toEqual({ body: 50 });
    expect(splitTraitXp(50, ["body", "mind"])).toEqual({ body: 35, mind: 35 });
    expect(splitTraitXp(50, ["body", "mind", "discipline"])).toEqual({ body: 28, mind: 28, discipline: 28 });
    expect(splitTraitXp(50, ["body", "body", "nope"])).toEqual({ body: 50 });
    expect(splitTraitXp(50, [])).toEqual({});
  });

  it("levels traits on a gentle curve", () => {
    expect(traitLevelFromXp(0).level).toBe(1);
    expect(traitLevelFromXp(39).level).toBe(1);
    expect(traitLevelFromXp(40).level).toBe(2);
    expect(traitLevelThreshold(3)).toBe(100);
    expect(traitLevelFromXp(100).level).toBe(3);
  });
});

describe("evolution gates", () => {
  it("counts consistency from active dates", () => {
    const c = traitConsistency({ activeDates: every(2, 30), today: TODAY });
    expect(c.activeDays28).toBe(14);
    expect(c.consistentWeeks).toBeGreaterThanOrEqual(4);
  });

  it("holds the level at the gate until consistency is proven", () => {
    // Plenty of XP (level 8) but only two active days: stuck at Novice, held at the Developing gate level.
    const burst = evaluateTrait(traitLevelThreshold(8), 0, traitConsistency({ activeDates: [TODAY, addDays(TODAY, -1)], today: TODAY }));
    expect(burst.rawLevel).toBe(8);
    expect(burst.tier).toBe(0);
    expect(burst.gated).toBe(true);
    expect(burst.level.level).toBe(TIERS[1]!.minLevel);
    expect(burst.nextGate?.activeDays28.met).toBe(false);
  });

  it("opens gates in a row once XP and consistency are both there", () => {
    const steady = traitConsistency({ activeDates: every(2, 40), today: TODAY });
    const s = evaluateTrait(traitLevelThreshold(11), 0, steady);
    expect(s.tier).toBe(3); // Advanced: level 10, 14 days/28, 4 consistent weeks
    expect(s.level.level).toBe(11);
    expect(s.gated).toBe(false);
  });

  it("never drops a tier that was already reached", () => {
    const quiet = traitConsistency({ activeDates: [], today: TODAY });
    expect(evaluateTrait(traitLevelThreshold(7), 2, quiet).tier).toBe(2);
  });
});

describe("insights", () => {
  it("lists recent months across a year boundary", () => {
    expect(recentMonths("2026-02-10", 4)).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });

  it("classifies trends with a noise floor", () => {
    expect(classifyTrend(0, 0).direction).toBe("idle");
    expect(classifyTrend(50, 0).direction).toBe("new");
    expect(classifyTrend(130, 100).direction).toBe("up");
    expect(classifyTrend(105, 100).direction).toBe("flat");
    expect(classifyTrend(60, 100).direction).toBe("down");
    expect(classifyTrend(10, 4).direction).toBe("flat"); // +150% but under 15 XP
  });

  it("builds month-over-month series and ranking", () => {
    const days = [
      { date: TODAY, traitXp: { discipline: 50, intellect: 20 } },
      { date: addDays(TODAY, -10), traitXp: { discipline: 30 } },
      { date: addDays(TODAY, -40), traitXp: { discipline: 20, body: 90 } },
      { date: "2026-08-15", traitXp: { body: 25 } },
    ];
    const s = buildInsights(days, TODAY, 6);
    expect(s.months).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
    const focus = s.traits.find((t) => t.trait === "discipline")!;
    expect(focus.months.at(-1)!.xp).toBe(80);
    expect(focus.months.at(-2)!.xp).toBe(20);
    expect(focus.trend.direction).toBe("up");
    const fitness = s.traits.find((t) => t.trait === "body")!;
    expect(fitness.trend.direction).toBe("down");
    expect(fitness.months[2]!.xp).toBe(25);
    expect(s.ranking[0]).toBe("discipline");
  });
});

describe("appearance", () => {
  it("is neutral with no history", () => {
    const a = computeAppearance([], {}, TODAY);
    expect(a.stops).toEqual([]);
    expect(a.mood).toBe("quiet");
  });

  it("leans toward recent traits and keeps a lifetime base", () => {
    const days = [{ date: TODAY, traitXp: { discipline: 100 } }, { date: addDays(TODAY, -3), traitXp: { connection: 40 } }];
    const a = computeAppearance(days, { body: 1000 }, TODAY);
    expect(a.stops[0]!.trait).toBe("discipline");
    expect(a.stops.map((s) => s.trait)).toContain("body");
    expect(a.stops.reduce((s, x) => s + x.weight, 0)).toBeCloseTo(1);
    expect(a.mood).toBe("rising");
  });
});

describe("art", () => {
  it("has an icon for every trait and valid SVG output", () => {
    expect(Object.keys(TRAIT_ICONS)).toHaveLength(8);
    expect(emblemSvg({ color: "#38bdf8", tier: 3, glyph: "discipline" })).toMatch(/^<svg[\s\S]*<\/svg>$/);
    expect(patternSvg("plain")).toBeNull();
    expect(patternSvg("dots")).toContain("<circle");
    const pts = radarPoints([1, 0.5, 0, 1], 100, 0);
    expect(pts[0]).toEqual([50, 0]);
  });
});

describe("trait colours", () => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
  };
  it("reach WCAG AA text contrast on both themes", () => {
    for (const t of TRAITS) {
      expect(contrast(t.color, "#151a22"), `${t.key} dark`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.light, "#ffffff"), `${t.key} light`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.light, "#f6f7f9"), `${t.key} light bg`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it("use eight distinct hues", () => {
    const hues = TRAITS.map((t) => t.hue).sort((a, b) => a - b);
    const gaps = hues.map((h, i) => (i === 0 ? h + 360 - hues.at(-1)! : h - hues[i - 1]!));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(20);
  });
});
