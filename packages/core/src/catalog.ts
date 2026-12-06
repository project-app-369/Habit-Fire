import { MAX_STREAK_SHIELDS } from "./streak.js";
import { MAX_TIER, TIERS, TRAITS, getTrait, tierDef, type TraitKey } from "./traits.js";
import { badgeRewardXp } from "./xpRules.js";

// ---------------------------------------------------------------- rewards shop

export type ShopCategory = "pattern" | "shield" | "soundscape";

export interface ShopItem {
  key: string;
  category: ShopCategory;
  name: string;
  description: string;
  price: number;
  /** Consumables can be bought repeatedly (up to a cap); everything else only once. */
  consumable: boolean;
}

/** Background pattern every account starts with (no pattern, just the trait gradient). */
export const DEFAULT_PATTERN = "plain";

export const SHOP_ITEMS: readonly ShopItem[] = [
  { key: "plain", category: "pattern", name: "Plain", description: "Just your trait colours, nothing on top.", price: 0, consumable: false },
  { key: "dots", category: "pattern", name: "Dot grid", description: "A quiet dot grid over your background.", price: 120, consumable: false },
  { key: "contours", category: "pattern", name: "Contours", description: "Topographic lines, like a map of your progress.", price: 200, consumable: false },
  { key: "waves", category: "pattern", name: "Waves", description: "Soft parallel waves that drift with your colours.", price: 200, consumable: false },
  { key: "constellation", category: "pattern", name: "Constellation", description: "Your trait profile drawn as a star map.", price: 350, consumable: false },
  {
    key: "streak_shield",
    category: "shield",
    name: "Streak shield",
    description: `Saves your daily streak on one missed day. Hold up to ${MAX_STREAK_SHIELDS}.`,
    price: 120,
    consumable: true,
  },
  { key: "soft_rain", category: "soundscape", name: "Soft rain", description: "Steady rain for focus sessions.", price: 80, consumable: false },
  { key: "brown_noise", category: "soundscape", name: "Brown noise", description: "A low, even hum that hides distractions.", price: 80, consumable: false },
];

export function getShopItem(key: string): ShopItem | undefined {
  return SHOP_ITEMS.find((i) => i.key === key);
}

// ---------------------------------------------------------------- badges

export interface PlayerStats {
  level: number;
  /** Lifetime XP. */
  totalXp: number;
  longestStreak: number;
  totalTasksCompleted: number;
  totalHabitCompletions: number;
  completeDays: number;
  questsCompleted: number;
  /** Number of traits at Developing tier or above. */
  traitsDeveloped: number;
  /** Highest tier reached by any trait. */
  highestTier: number;
  /** Chapters completed with a review. */
  chaptersCompleted: number;
  /** Returns after a slip (see loop.ts isComeback). */
  comebacks: number;
}

export type BadgeGroup = "milestone" | "streak" | "level" | "balance" | "chapter" | "trait";

export interface BadgeDef {
  key: string;
  group: BadgeGroup;
  name: string;
  description: string;
  rewardCoins: number;
  /** XP paid once on unlock (by rank, see xpRules.ts). */
  rewardXp: number;
  /** Glyph drawn inside the badge (see art.ts BADGE_GLYPHS); trait badges use the trait icon. */
  glyph: string;
  /** Badge frame: tier index for trait badges, otherwise a fixed rank 0-3. */
  rank: number;
  trait?: TraitKey;
  isUnlocked?: (s: PlayerStats) => boolean;
}

type BadgeSeed = Omit<BadgeDef, "rewardXp">;

const GLOBAL_BADGE_SEEDS: readonly BadgeSeed[] = [
  { key: "first_step", group: "milestone", name: "First step", description: "Complete your first habit or task.", rewardCoins: 10, glyph: "flag", rank: 0, isUnlocked: (s) => s.totalHabitCompletions + s.totalTasksCompleted >= 1 },
  { key: "streak_7", group: "streak", name: "One good week", description: "Reach a 7-day streak.", rewardCoins: 50, glyph: "calendar", rank: 1, isUnlocked: (s) => s.longestStreak >= 7 },
  { key: "streak_30", group: "streak", name: "Month of momentum", description: "Reach a 30-day streak.", rewardCoins: 200, glyph: "calendar", rank: 2, isUnlocked: (s) => s.longestStreak >= 30 },
  { key: "streak_100", group: "streak", name: "Hundred days", description: "Reach a 100-day streak.", rewardCoins: 750, glyph: "calendar", rank: 3, isUnlocked: (s) => s.longestStreak >= 100 },
  { key: "level_5", group: "level", name: "Level 5", description: "Reach personal level 5.", rewardCoins: 50, glyph: "chevrons", rank: 1, isUnlocked: (s) => s.level >= 5 },
  { key: "level_10", group: "level", name: "Level 10", description: "Reach personal level 10.", rewardCoins: 150, glyph: "chevrons", rank: 2, isUnlocked: (s) => s.level >= 10 },
  { key: "tasks_10", group: "milestone", name: "Getting things done", description: "Complete 10 tasks.", rewardCoins: 30, glyph: "check", rank: 0, isUnlocked: (s) => s.totalTasksCompleted >= 10 },
  { key: "tasks_100", group: "milestone", name: "Finisher", description: "Complete 100 tasks.", rewardCoins: 250, glyph: "check", rank: 2, isUnlocked: (s) => s.totalTasksCompleted >= 100 },
  { key: "habits_50", group: "milestone", name: "Routine builder", description: "Log 50 habit completions.", rewardCoins: 100, glyph: "repeat", rank: 1, isUnlocked: (s) => s.totalHabitCompletions >= 50 },
  { key: "complete_1", group: "milestone", name: "Complete day", description: "Finish every planned item in a day.", rewardCoins: 25, glyph: "sun", rank: 0, isUnlocked: (s) => s.completeDays >= 1 },
  { key: "complete_7", group: "milestone", name: "Seven complete days", description: "Have 7 complete days.", rewardCoins: 120, glyph: "sun", rank: 2, isUnlocked: (s) => s.completeDays >= 7 },
  { key: "quests_10", group: "milestone", name: "Quest keeper", description: "Complete 10 quests.", rewardCoins: 80, glyph: "scroll", rank: 1, isUnlocked: (s) => s.questsCompleted >= 10 },
  { key: "balanced_3", group: "balance", name: "Well-rounded", description: "Evolve 3 different traits to Developing.", rewardCoins: 120, glyph: "radar", rank: 1, isUnlocked: (s) => s.traitsDeveloped >= 3 },
  { key: "chapter_1", group: "chapter", name: "First chapter", description: "Reach a chapter goal and write its review.", rewardCoins: 60, glyph: "book", rank: 1, isUnlocked: (s) => s.chaptersCompleted >= 1 },
  { key: "chapter_3", group: "chapter", name: "Three chapters", description: "Complete 3 chapters.", rewardCoins: 200, glyph: "book", rank: 2, isUnlocked: (s) => s.chaptersCompleted >= 3 },
  { key: "comeback_1", group: "milestone", name: "Came back", description: "Return after missing a few days.", rewardCoins: 30, glyph: "return", rank: 0, isUnlocked: (s) => s.comebacks >= 1 },
  { key: "comeback_5", group: "milestone", name: "Always returns", description: "Come back 5 times after a slip.", rewardCoins: 150, glyph: "return", rank: 2, isUnlocked: (s) => s.comebacks >= 5 },
  { key: "balanced_6", group: "balance", name: "Many-sided", description: "Evolve 6 different traits to Developing.", rewardCoins: 300, glyph: "radar", rank: 3, isUnlocked: (s) => s.traitsDeveloped >= 6 },
  { key: "streak_14", group: "streak", name: "Two weeks strong", description: "Reach a 14-day streak.", rewardCoins: 100, glyph: "calendar", rank: 1, isUnlocked: (s) => s.longestStreak >= 14 },
  { key: "streak_60", group: "streak", name: "Two months", description: "Reach a 60-day streak.", rewardCoins: 400, glyph: "calendar", rank: 2, isUnlocked: (s) => s.longestStreak >= 60 },
  { key: "streak_365", group: "streak", name: "A full year", description: "Reach a 365-day streak.", rewardCoins: 2000, glyph: "calendar", rank: 3, isUnlocked: (s) => s.longestStreak >= 365 },
  { key: "xp_1000", group: "level", name: "1,000 XP", description: "Earn 1,000 XP in total.", rewardCoins: 60, glyph: "chevrons", rank: 0, isUnlocked: (s) => s.totalXp >= 1000 },
  { key: "xp_10000", group: "level", name: "10,000 XP", description: "Earn 10,000 XP in total.", rewardCoins: 400, glyph: "chevrons", rank: 2, isUnlocked: (s) => s.totalXp >= 10000 },
  { key: "level_20", group: "level", name: "Level 20", description: "Reach personal level 20.", rewardCoins: 400, glyph: "chevrons", rank: 3, isUnlocked: (s) => s.level >= 20 },
  { key: "habits_500", group: "milestone", name: "Habit machine", description: "Log 500 habit completions.", rewardCoins: 500, glyph: "repeat", rank: 3, isUnlocked: (s) => s.totalHabitCompletions >= 500 },
  { key: "complete_30", group: "milestone", name: "Thirty complete days", description: "Have 30 complete days.", rewardCoins: 400, glyph: "sun", rank: 3, isUnlocked: (s) => s.completeDays >= 30 },
  { key: "chapter_5", group: "chapter", name: "Five chapters", description: "Complete 5 chapters: the whole first journey.", rewardCoins: 500, glyph: "book", rank: 3, isUnlocked: (s) => s.chaptersCompleted >= 5 },
];

export const GLOBAL_BADGES: readonly BadgeDef[] = GLOBAL_BADGE_SEEDS.map((b) => ({ ...b, rewardXp: badgeRewardXp(b.rank) }));

export function traitBadgeKey(trait: TraitKey, tier: number): string {
  return `tier:${trait}:${tier}`;
}

/** One badge per trait per evolution tier above Novice. Unlocked when the trait evolves. */
export const TRAIT_BADGES: readonly BadgeDef[] = TRAITS.flatMap((t) =>
  TIERS.filter((tier) => tier.index > 0).map((tier) => ({
    key: traitBadgeKey(t.key, tier.index),
    group: "trait" as const,
    name: `${t.short} · ${tier.name}`,
    description: `Evolve ${t.name} to ${tier.name}.`,
    rewardCoins: tier.rewardCoins,
    rewardXp: badgeRewardXp(tier.index),
    glyph: t.key,
    rank: tier.index,
    trait: t.key,
  })),
);

export const BADGES: readonly BadgeDef[] = [...GLOBAL_BADGES, ...TRAIT_BADGES];

export function getBadge(key: string): BadgeDef | undefined {
  return BADGES.find((b) => b.key === key);
}

export function findNewBadges(stats: PlayerStats, alreadyUnlocked: Iterable<string>): BadgeDef[] {
  const owned = new Set(alreadyUnlocked);
  return GLOBAL_BADGES.filter((b) => !owned.has(b.key) && b.isUnlocked?.(stats));
}

/** Badge keys a trait earns by sitting at `tier` (every tier up to it). */
export function traitBadgesUpTo(trait: TraitKey, tier: number): string[] {
  const keys: string[] = [];
  for (let i = 1; i <= Math.min(tier, MAX_TIER); i++) keys.push(traitBadgeKey(trait, i));
  return keys;
}

export function describeTier(trait: TraitKey, tier: number): string {
  return `${getTrait(trait)?.short ?? trait} · ${tierDef(tier).name}`;
}
