import { computePeriodStreak } from "./activity.js";
import { addDays } from "./calendar.js";

/**
 * Personal traits: the qualities a person builds through their habits and tasks.
 * Every habit or task is linked to up to three traits; completing it grows those traits.
 */
export const TRAIT_KEYS = [
  "fitness",
  "energy",
  "intellect",
  "resilience",
  "focus",
  "knowledge",
  "charisma",
  "creativity",
] as const;
export type TraitKey = (typeof TRAIT_KEYS)[number] | `custom_${string}`;

export interface TraitDef {
  icon?: string | null;
  key: TraitKey;
  name: string;
  /** One-word label for tight spaces (chips, radar axes). */
  short: string;
  description: string;
  /** Examples shown when picking traits for a habit. */
  examples: string;
  /** Base colour (works on the dark UI); also drives the app background. */
  color: string;
  /** Hue in degrees, for blending backgrounds. */
  hue: number;
}

export const TRAITS: readonly TraitDef[] = [
  { key: "fitness", name: "Physical", short: "Physical", description: "Strength, stamina and a body that carries you.", examples: "Workouts, walks, sleep, stretching", color: "#4ade80", hue: 142 },
  { key: "energy", name: "Mental", short: "Mental", description: "Fuel for the day: rest, recovery and drive.", examples: "Sleep routine, breaks, hydration, sunlight", color: "#60a5fa", hue: 217 },
  { key: "intellect", name: "Intellect", short: "Intellect", description: "Reasoning, problem solving and sharp thinking.", examples: "Puzzles, coding, maths, strategy", color: "#818cf8", hue: 234 },
  { key: "resilience", name: "Discipline", short: "Discipline", description: "Staying steady under pressure and bouncing back.", examples: "Journaling, meditation, cold showers, therapy", color: "#a3e635", hue: 84 },
  { key: "focus", name: "Career", short: "Career", description: "Attention you can aim and hold.", examples: "Deep work, pomodoros, no-phone hours", color: "#38bdf8", hue: 199 },
  { key: "knowledge", name: "Wellbeing", short: "Wellbeing", description: "What you know and keep learning.", examples: "Reading, courses, languages, notes", color: "#2dd4bf", hue: 172 },
  { key: "charisma", name: "Connection", short: "Connection", description: "Connection, voice and presence with people.", examples: "Calls with friends, public speaking, networking", color: "#fb7185", hue: 351 },
  { key: "creativity", name: "Creativity", short: "Creativity", description: "Making new things and seeing new angles.", examples: "Drawing, music, writing, side projects", color: "#e879f9", hue: 292 },
];

const TRAIT_BY_KEY = new Map(TRAITS.map((t) => [t.key, t]));

export function getTrait(key: string): TraitDef | undefined {
  return TRAIT_BY_KEY.get(key as TraitKey) ?? (isCustomTraitKey(key) ? { key, name: "Custom trait", short: "Custom trait", color: "#818cf8", hue: 234, description: "", examples: "" } : undefined);
}
export function isCustomTraitKey(key: string): key is `custom_${string}` { return /^custom_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(key); }

export function isTraitKey(key: string): key is TraitKey {
  return TRAIT_BY_KEY.has(key as TraitKey) || isCustomTraitKey(key);
}

/** A habit or task may train at most this many traits. */
export const MAX_TRAITS_PER_ITEM = 3;

/**
 * Share of a completion's XP each linked trait receives. Linking more traits spreads the
 * effort (so one item can't max every trait) but rewards genuinely multi-skill work a little.
 */
const TRAIT_SHARE: Record<number, number> = { 1: 1, 2: 0.7, 3: 0.55 };

export type TraitXp = Partial<Record<TraitKey, number>>;

/** Splits one completion's XP over the traits it trains. */
export function splitTraitXp(xp: number, traits: readonly string[]): TraitXp {
  const keys = Array.from(new Set(traits.filter(isTraitKey))).slice(0, MAX_TRAITS_PER_ITEM);
  if (keys.length === 0 || xp <= 0) return {};
  const share = TRAIT_SHARE[keys.length] ?? 0.55;
  const out: TraitXp = {};
  for (const k of keys) out[k] = Math.max(1, Math.round(xp * share));
  return out;
}

export function sumTraitXp(...parts: TraitXp[]): TraitXp {
  const out: TraitXp = {};
  for (const p of parts) for (const [k, v] of Object.entries(p)) out[k as TraitKey] = (out[k as TraitKey] ?? 0) + (v ?? 0);
  return out;
}

// ---------------------------------------------------------------- levels

/** XP from trait level n to n+1: 40, 60, 80, ... (gentler than the overall level). */
export function traitLevelSpan(level: number): number {
  return 40 + 20 * (level - 1);
}

/** Total XP needed to reach a trait level. */
export function traitLevelThreshold(level: number): number {
  let total = 0;
  for (let l = 1; l < level; l++) total += traitLevelSpan(l);
  return total;
}

export interface LevelInfo {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progress: number;
}

export function traitLevelFromXp(totalXp: number): LevelInfo {
  const xp = Math.max(0, totalXp);
  let level = 1;
  let threshold = 0;
  for (;;) {
    const span = traitLevelSpan(level);
    if (xp < threshold + span) {
      return { level, currentLevelXp: xp - threshold, nextLevelXp: span, progress: (xp - threshold) / span };
    }
    threshold += span;
    level += 1;
  }
}

// ---------------------------------------------------------------- evolution gates

/**
 * Evolution tiers. Reaching a tier needs XP (a minimum level) AND proof of consistency:
 * active days on that trait in the last 28 days and consecutive "consistent weeks"
 * (weeks with at least TRAIT_WEEK_TARGET active days on it). A burst of XP alone can't evolve a trait.
 * Until the gate opens the trait's level stays at the gate level; extra XP is banked, not lost.
 */
export interface TierDef {
  index: number;
  key: string;
  name: string;
  minLevel: number;
  activeDays28: number;
  consistentWeeks: number;
  /** Coins paid once when a trait first evolves into this tier. */
  rewardCoins: number;
}

export const TIERS: readonly TierDef[] = [
  { index: 0, key: "novice", name: "Novice", minLevel: 1, activeDays28: 0, consistentWeeks: 0, rewardCoins: 0 },
  { index: 1, key: "developing", name: "Developing", minLevel: 3, activeDays28: 6, consistentWeeks: 1, rewardCoins: 40 },
  { index: 2, key: "proficient", name: "Proficient", minLevel: 6, activeDays28: 10, consistentWeeks: 2, rewardCoins: 80 },
  { index: 3, key: "advanced", name: "Advanced", minLevel: 10, activeDays28: 14, consistentWeeks: 4, rewardCoins: 150 },
  { index: 4, key: "expert", name: "Expert", minLevel: 15, activeDays28: 18, consistentWeeks: 8, rewardCoins: 250 },
  { index: 5, key: "master", name: "Master", minLevel: 22, activeDays28: 20, consistentWeeks: 12, rewardCoins: 400 },
];

export const MAX_TIER = TIERS.length - 1;
/** Active days in a week on a trait for that week to count as consistent. */
export const TRAIT_WEEK_TARGET = 2;

export interface TraitActivity {
  /** Distinct logical dates on which something linked to the trait was completed. */
  activeDates: Iterable<string>;
  today: string;
}

export interface TraitConsistency {
  activeDays28: number;
  consistentWeeks: number;
  longestConsistentWeeks: number;
  /** Active days so far this week. */
  thisWeekDays: number;
}

export function traitConsistency({ activeDates, today }: TraitActivity): TraitConsistency {
  const dates = Array.from(new Set(activeDates)).filter((d) => d <= today);
  const from = addDays(today, -27);
  const weekly = computePeriodStreak(dates, today, "week", TRAIT_WEEK_TARGET);
  return {
    activeDays28: dates.filter((d) => d >= from).length,
    consistentWeeks: weekly.current,
    longestConsistentWeeks: weekly.longest,
    thisWeekDays: weekly.currentPeriod.activeDays,
  };
}

export interface GateCheck {
  tier: TierDef;
  level: { need: number; have: number; met: boolean };
  activeDays28: { need: number; have: number; met: boolean };
  consistentWeeks: { need: number; have: number; met: boolean };
  met: boolean;
}

export function checkGate(tier: TierDef, rawLevel: number, c: TraitConsistency): GateCheck {
  const level = { need: tier.minLevel, have: rawLevel, met: rawLevel >= tier.minLevel };
  const activeDays28 = { need: tier.activeDays28, have: c.activeDays28, met: c.activeDays28 >= tier.activeDays28 };
  const consistentWeeks = { need: tier.consistentWeeks, have: c.consistentWeeks, met: c.consistentWeeks >= tier.consistentWeeks };
  return { tier, level, activeDays28, consistentWeeks, met: level.met && activeDays28.met && consistentWeeks.met };
}

export interface TraitStatus {
  xp: number;
  /** Level the XP alone would give. */
  rawLevel: number;
  /** Level shown to the user: held at the next gate's level until that gate opens. */
  level: LevelInfo;
  /** Tier after applying any gates that are now open (never below the stored tier). */
  tier: number;
  /** True when XP has reached the next gate but consistency hasn't yet. */
  gated: boolean;
  /** Next tier's requirements, or null at Master. */
  nextGate: GateCheck | null;
  consistency: TraitConsistency;
}

/**
 * Works out a trait's tier and visible level. Tiers only ever go up: a stored tier is kept
 * even if consistency later drops. Several gates can open at once (e.g. after a back-fill).
 */
export function evaluateTrait(xp: number, storedTier: number, consistency: TraitConsistency): TraitStatus {
  const raw = traitLevelFromXp(xp);
  let tier = Math.max(0, Math.min(MAX_TIER, storedTier));
  while (tier < MAX_TIER && checkGate(TIERS[tier + 1]!, raw.level, consistency).met) tier += 1;

  const next = tier < MAX_TIER ? TIERS[tier + 1]! : null;
  const nextGate = next ? checkGate(next, raw.level, consistency) : null;
  const gated = Boolean(next && raw.level >= next.minLevel && !nextGate!.met);

  let level = raw;
  if (next && raw.level > next.minLevel && !nextGate!.met) {
    // Hold at the gate level with a full bar; XP above it is banked.
    level = { level: next.minLevel, currentLevelXp: traitLevelSpan(next.minLevel), nextLevelXp: traitLevelSpan(next.minLevel), progress: 1 };
  } else if (gated) {
    level = { ...raw, progress: Math.min(1, raw.progress) };
  }
  return { xp, rawLevel: raw.level, level, tier, gated, nextGate, consistency };
}

export function tierDef(index: number): TierDef {
  return TIERS[Math.max(0, Math.min(MAX_TIER, index))]!;
}

/** Coins paid when a trait reaches a new visible level for the first time. */
export function traitLevelReward(level: number): number {
  return 4 + level * 2;
}
