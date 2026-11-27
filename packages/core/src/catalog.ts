import { MAX_STREAK_SHIELDS } from "./streak.js";

export type ShopCategory = "flame_skin" | "shield" | "soundscape";

export interface ShopItem {
  key: string;
  category: ShopCategory;
  name: string;
  description: string;
  price: number;
  /** Consumables can be bought repeatedly (up to maxOwned); cosmetics only once. */
  consumable: boolean;
  /** CSS colors used by clients to render a flame skin. */
  colors?: { core: string; glow: string };
}

export const DEFAULT_FLAME_SKIN = "classic_ember";

export const SHOP_ITEMS: readonly ShopItem[] = [
  {
    key: "classic_ember",
    category: "flame_skin",
    name: "Classic Ember",
    description: "The flame every forge starts with.",
    price: 0,
    consumable: false,
    colors: { core: "#ff6b2c", glow: "#ffb84d" },
  },
  {
    key: "verdant_wisp",
    category: "flame_skin",
    name: "Verdant Wisp",
    description: "A calm green flame for steady growers.",
    price: 150,
    consumable: false,
    colors: { core: "#22c55e", glow: "#a3e635" },
  },
  {
    key: "azure_inferno",
    category: "flame_skin",
    name: "Azure Inferno",
    description: "The blue flame of a perfect day, kept forever.",
    price: 250,
    consumable: false,
    colors: { core: "#38bdf8", glow: "#a5f3fc" },
  },
  {
    key: "void_flame",
    category: "flame_skin",
    name: "Void Flame",
    description: "A violet flame forged in the deepest night.",
    price: 400,
    consumable: false,
    colors: { core: "#a855f7", glow: "#f0abfc" },
  },
  {
    key: "streak_shield",
    category: "shield",
    name: "Streak Shield",
    description: `Saves your streak on one missed day. Hold up to ${MAX_STREAK_SHIELDS}.`,
    price: 120,
    consumable: true,
  },
  {
    key: "forge_rain",
    category: "soundscape",
    name: "Forge Rain",
    description: "Rain on the forge roof for focus sessions.",
    price: 80,
    consumable: false,
  },
  {
    key: "crackling_hearth",
    category: "soundscape",
    name: "Crackling Hearth",
    description: "A slow fire for evening routines.",
    price: 80,
    consumable: false,
  },
];

export function getShopItem(key: string): ShopItem | undefined {
  return SHOP_ITEMS.find((i) => i.key === key);
}

export interface PlayerStats {
  level: number;
  longestStreak: number;
  totalTasksCompleted: number;
  totalHabitCompletions: number;
  infernoDays: number;
  questsCompleted: number;
}

export interface AchievementDef {
  key: string;
  name: string;
  description: string;
  rewardSparks: number;
  isUnlocked: (s: PlayerStats) => boolean;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { key: "first_spark", name: "First Spark", description: "Complete your first habit or task.", rewardSparks: 10, isUnlocked: (s) => s.totalHabitCompletions + s.totalTasksCompleted >= 1 },
  { key: "streak_7", name: "Week Ablaze", description: "Reach a 7-day streak.", rewardSparks: 50, isUnlocked: (s) => s.longestStreak >= 7 },
  { key: "streak_30", name: "Moon of Embers", description: "Reach a 30-day streak.", rewardSparks: 200, isUnlocked: (s) => s.longestStreak >= 30 },
  { key: "streak_100", name: "Eternal Flame", description: "Reach a 100-day streak.", rewardSparks: 750, isUnlocked: (s) => s.longestStreak >= 100 },
  { key: "level_5", name: "Apprentice Smith", description: "Reach level 5.", rewardSparks: 50, isUnlocked: (s) => s.level >= 5 },
  { key: "level_10", name: "Journeyman Smith", description: "Reach level 10.", rewardSparks: 150, isUnlocked: (s) => s.level >= 10 },
  { key: "tasks_10", name: "Taskbreaker", description: "Complete 10 tasks.", rewardSparks: 30, isUnlocked: (s) => s.totalTasksCompleted >= 10 },
  { key: "tasks_100", name: "Siegebreaker", description: "Complete 100 tasks.", rewardSparks: 250, isUnlocked: (s) => s.totalTasksCompleted >= 100 },
  { key: "habits_50", name: "Ritualist", description: "Log 50 habit completions.", rewardSparks: 100, isUnlocked: (s) => s.totalHabitCompletions >= 50 },
  { key: "inferno_1", name: "Blue Flame", description: "Finish every item in a day.", rewardSparks: 25, isUnlocked: (s) => s.infernoDays >= 1 },
  { key: "inferno_7", name: "Seven Infernos", description: "Have 7 perfect days.", rewardSparks: 120, isUnlocked: (s) => s.infernoDays >= 7 },
  { key: "quests_10", name: "Questwright", description: "Complete 10 quests.", rewardSparks: 80, isUnlocked: (s) => s.questsCompleted >= 10 },
];

export function findNewAchievements(stats: PlayerStats, alreadyUnlocked: Iterable<string>): AchievementDef[] {
  const owned = new Set(alreadyUnlocked);
  return ACHIEVEMENTS.filter((a) => !owned.has(a.key) && a.isUnlocked(stats));
}
