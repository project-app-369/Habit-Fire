import { addDays, diffDays } from "./calendar.js";
import { TRAITS, TRAIT_KEYS, getTrait, type TraitDef, type TraitKey, type TraitXp } from "./traits.js";

/**
 * Trait insights: how each trait moved over recent months, its trend, and the colour
 * mix the app background takes from the user's traits. Pure functions over per-day XP.
 */

export interface DayTraitXp {
  date: string;
  traitXp: TraitXp;
}

export type TrendDirection = "up" | "down" | "flat" | "new" | "idle";

export interface TraitTrend {
  direction: TrendDirection;
  /** XP in the last 30 days (including today) and the 30 days before that. */
  last30: number;
  prev30: number;
  /** Relative change, e.g. 0.25 = +25%. Null when there is nothing to compare against. */
  change: number | null;
}

export interface MonthPoint {
  /** "YYYY-MM" */
  month: string;
  xp: number;
  activeDays: number;
  /** Current month only: XP projected to month end at the current pace. */
  projected?: number;
}

/** Last `count` months as "YYYY-MM", oldest first, ending with today's month. */
export function recentMonths(today: string, count: number): string[] {
  const [y, m] = today.split("-").map(Number) as [number, number];
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const total = y * 12 + (m - 1) - i;
    out.push(`${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`);
  }
  return out;
}

function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** A move counts only if it is at least 15% and at least 15 XP, so tiny weeks don't flip the arrow. */
export function classifyTrend(last30: number, prev30: number): TraitTrend {
  if (last30 <= 0 && prev30 <= 0) return { direction: "idle", last30, prev30, change: null };
  if (prev30 <= 0) return { direction: "new", last30, prev30, change: null };
  const change = (last30 - prev30) / prev30;
  const moved = Math.abs(last30 - prev30) >= Math.max(15, prev30 * 0.15);
  return { direction: moved ? (last30 > prev30 ? "up" : "down") : "flat", last30, prev30, change };
}

export interface TraitInsight {
  trait: TraitKey;
  months: MonthPoint[];
  trend: TraitTrend;
  /** Share of all trait XP earned in the last 30 days (0..1). */
  recentShare: number;
}

export interface InsightSummary {
  months: string[];
  traits: TraitInsight[];
  /** Whole-person trend over all traits. */
  overall: TraitTrend;
  /** Traits ordered by recent XP, strongest first (only traits with any XP). */
  ranking: TraitKey[];
}

export function buildInsights(days: DayTraitXp[], today: string, monthCount = 6, definitions: readonly TraitDef[] = TRAITS): InsightSummary {
  const months = recentMonths(today, monthCount);
  const monthIndex = new Map(months.map((m, i) => [m, i]));
  const from30 = addDays(today, -29);
  const from60 = addDays(today, -59);

  const per = new Map<TraitKey, { months: MonthPoint[]; activeDates: Set<string>[]; last30: number; prev30: number }>();
  for (const k of definitions.map((t) => t.key)) {
    per.set(k, { months: months.map((month) => ({ month, xp: 0, activeDays: 0 })), activeDates: months.map(() => new Set()), last30: 0, prev30: 0 });
  }

  for (const day of days) {
    if (day.date > today) continue;
    const mi = monthIndex.get(day.date.slice(0, 7));
    for (const [key, xp] of Object.entries(day.traitXp) as [TraitKey, number][]) {
      const p = per.get(key);
      if (!p || !xp) continue;
      if (mi !== undefined) {
        p.months[mi]!.xp += xp;
        p.activeDates[mi]!.add(day.date);
      }
      if (day.date >= from30) p.last30 += xp;
      else if (day.date >= from60) p.prev30 += xp;
    }
  }

  const currentMonth = months.at(-1)!;
  const dayOfMonth = Number(today.slice(8, 10));
  const totalLast30 = [...per.values()].reduce((s, p) => s + p.last30, 0);
  const totalPrev30 = [...per.values()].reduce((s, p) => s + p.prev30, 0);

  const traits: TraitInsight[] = definitions.map((t) => {
    const p = per.get(t.key)!;
    const monthsOut = p.months.map((m, i) => {
      const point: MonthPoint = { ...m, activeDays: p.activeDates[i]!.size };
      if (m.month === currentMonth) point.projected = Math.round((m.xp / Math.max(1, dayOfMonth)) * daysInMonth(currentMonth));
      return point;
    });
    return {
      trait: t.key,
      months: monthsOut,
      trend: classifyTrend(p.last30, p.prev30),
      recentShare: totalLast30 > 0 ? p.last30 / totalLast30 : 0,
    };
  });

  const ranking = traits
    .filter((t) => t.trend.last30 > 0 || t.months.some((m) => m.xp > 0))
    .sort((a, b) => b.trend.last30 - a.trend.last30 || b.months.reduce((s, m) => s + m.xp, 0) - a.months.reduce((s, m) => s + m.xp, 0))
    .map((t) => t.trait);

  return { months, traits, overall: classifyTrend(totalLast30, totalPrev30), ranking };
}

// ---------------------------------------------------------------- app background

export interface AppearanceStop {
  trait: TraitKey;
  color: string;
  weight: number;
}

export interface Appearance {
  /** Up to three trait colours with weights summing to 1, strongest first. Empty = neutral theme. */
  stops: AppearanceStop[];
  /** Colour for active states and primary buttons. */
  accent: string;
  /** 0.35..1: how vivid the background is; rises while the user is trending up. */
  intensity: number;
  mood: "rising" | "steady" | "easing" | "quiet";
  /** Short line for the UI, e.g. "Shaped by Focus and Knowledge". */
  caption: string;
}

export const NEUTRAL_ACCENT = "#8b93ff";

/**
 * The background drifts with the user's traits: recent XP weighs most (linear decay over
 * 60 days) and lifetime XP adds a small steady base, so the colours change gradually
 * instead of jumping with every completion.
 */
export function computeAppearance(days: DayTraitXp[], lifetimeXp: TraitXp, today: string, definitions: readonly TraitDef[] = TRAITS): Appearance {
  const findTrait = (key: string) => definitions.find((t) => t.key === key) ?? getTrait(key);
  const weight = new Map<TraitKey, number>();
  let recent = 0;
  let previous = 0;
  for (const day of days) {
    const age = diffDays(day.date, today);
    if (age < 0 || age >= 60) continue;
    const decay = 1 - age / 60;
    for (const [key, xp] of Object.entries(day.traitXp) as [TraitKey, number][]) {
      if (!findTrait(key) || !xp) continue;
      weight.set(key, (weight.get(key) ?? 0) + xp * decay);
      if (age < 30) recent += xp;
      else previous += xp;
    }
  }
  const lifetimeTotal = Object.values(lifetimeXp).reduce<number>((s, v) => s + (v ?? 0), 0);
  const recentTotal = [...weight.values()].reduce((s, v) => s + v, 0);
  if (lifetimeTotal > 0) {
    // Lifetime identity is ~20% of the mix (more when there's little recent activity).
    const base = Math.max(recentTotal * 0.25, 1);
    for (const [key, xp] of Object.entries(lifetimeXp) as [TraitKey, number][]) {
      if (!findTrait(key) || !xp) continue;
      weight.set(key, (weight.get(key) ?? 0) + (xp / lifetimeTotal) * base);
    }
  }

  const ranked = [...weight.entries()].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3);
  const sum = ranked.reduce((s, [, w]) => s + w, 0);
  if (ranked.length === 0 || sum <= 0) {
    return { stops: [], accent: NEUTRAL_ACCENT, intensity: 0.35, mood: "quiet", caption: "Complete habits to colour your space" };
  }
  const stops = ranked.map(([trait, w]) => ({ trait, color: findTrait(trait)!.color, weight: w / sum }));
  const trend = classifyTrend(recent, previous);
  const mood = trend.direction === "up" || trend.direction === "new" ? "rising" : trend.direction === "down" ? "easing" : recent > 0 ? "steady" : "quiet";
  const intensity = mood === "rising" ? 0.9 : mood === "steady" ? 0.7 : mood === "easing" ? 0.5 : 0.4;
  const names = stops.slice(0, 2).map((s) => findTrait(s.trait)!.short);
  return {
    stops,
    accent: stops[0]!.color,
    intensity,
    mood,
    caption: `Shaped by ${names.join(" and ")}`,
  };
}
