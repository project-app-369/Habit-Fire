import type { CompletionReward, DayRhythmInfo, Effort } from "./types.js";

export const EFFORTS: readonly Effort[] = ["easy", "medium", "hard", "intense"];
export const EFFORT_LABEL: Record<Effort, string> = { easy: "Easy", medium: "Medium", hard: "Hard", intense: "Intense" };

const EFFORT_BASE_XP: Record<Effort, number> = { easy: 10, medium: 25, hard: 50, intense: 100 };
const EFFORT_BASE_COINS: Record<Effort, number> = { easy: 2, medium: 5, hard: 10, intense: 20 };

export function effortBaseXp(effort: Effort): number {
  return EFFORT_BASE_XP[effort] ?? EFFORT_BASE_XP.medium;
}

/**
 * Day rhythm from the share of today's planned items that are done (0..1+).
 * A fuller day multiplies XP a little; any completion keeps the daily streak.
 */
export function calculateDayRhythm(completionRatio: number): DayRhythmInfo {
  const ratio = Math.max(0, completionRatio);
  if (ratio <= 0) return { rhythm: "none", label: "Not started", xpMultiplier: 1, coinBonusRate: 0, keepsStreakAlive: false };
  if (ratio < 0.4) return { rhythm: "started", label: "Started", xpMultiplier: 1, coinBonusRate: 0, keepsStreakAlive: true };
  if (ratio < 0.7) return { rhythm: "steady", label: "Steady", xpMultiplier: 1.1, coinBonusRate: 0, keepsStreakAlive: true };
  if (ratio < 1) return { rhythm: "strong", label: "Strong", xpMultiplier: 1.25, coinBonusRate: 0.1, keepsStreakAlive: true };
  return { rhythm: "complete", label: "Complete day", xpMultiplier: 1.5, coinBonusRate: 0.25, keepsStreakAlive: true };
}

/** Momentum: several completions inside a rolling 60-minute window. */
export function calculateMomentum(recentCompletionsInWindow: number): number {
  if (recentCompletionsInWindow >= 4) return 1.5;
  if (recentCompletionsInWindow >= 2) return 1.25;
  return 1;
}

export function momentumLabel(recentCompletionsInWindow: number): string | null {
  if (recentCompletionsInWindow >= 4) return "In the zone x1.5";
  if (recentCompletionsInWindow >= 2) return "Momentum x1.25";
  return null;
}

/**
 * XP and coins for one completion. `isMinimum` = the user did the small fallback version
 * of a habit (e.g. 10 minutes instead of 50): half reward, streak kept.
 */
export function calculateCompletionReward(params: {
  effort: Effort;
  dailyCompletionRatio: number;
  recentCompletionsInWindow: number;
  isMinimum?: boolean;
  /** Streak boost for the day (see xpRules.ts), 1 when none. */
  streakMultiplier?: number;
}): CompletionReward {
  const baseXp = effortBaseXp(params.effort);
  const baseCoins = EFFORT_BASE_COINS[params.effort] ?? EFFORT_BASE_COINS.medium;
  const rhythm = calculateDayRhythm(params.dailyCompletionRatio);
  const momentumMultiplier = calculateMomentum(params.recentCompletionsInWindow);
  const minimumMultiplier = params.isMinimum ? 0.5 : 1;
  const streakMultiplier = params.streakMultiplier && params.streakMultiplier > 1 ? params.streakMultiplier : 1;
  return {
    baseXp,
    rhythmMultiplier: rhythm.xpMultiplier,
    momentumMultiplier,
    minimumMultiplier,
    streakMultiplier,
    xpAwarded: Math.round(baseXp * rhythm.xpMultiplier * momentumMultiplier * minimumMultiplier * streakMultiplier),
    coinsAwarded: Math.max(1, Math.round(baseCoins * (1 + rhythm.coinBonusRate) * minimumMultiplier)),
  };
}

/**
 * Overall personal level from total XP across everything (quadratic curve).
 * Level 1 = 0 XP, Level 2 = 100 XP, Level 3 = 300 XP, ...
 */
export function calculateLevelFromXp(totalXp: number): { level: number; currentLevelXp: number; nextLevelXp: number; progress: number } {
  const xp = Math.max(0, totalXp);
  let level = 1;
  let threshold = 0;
  for (;;) {
    const next = threshold + level * 100;
    if (xp < next) {
      const span = next - threshold;
      return { level, currentLevelXp: xp - threshold, nextLevelXp: span, progress: (xp - threshold) / span };
    }
    threshold = next;
    level += 1;
  }
}
