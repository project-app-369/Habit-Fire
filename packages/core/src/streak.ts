import { calculateDayRhythm } from "./rhythm.js";
import type { DayRhythm } from "./types.js";

export const MAX_STREAK_SHIELDS = 3;
/** A free shield is granted every N consecutive days of streak. */
export const SHIELD_EARN_INTERVAL = 7;

export interface StreakState {
  currentStreak: number;
  longestStreak: number;
  streakShields: number;
}

export interface DaySettlement extends StreakState {
  date: string;
  rhythm: DayRhythm;
  completionRatio: number;
  /** "kept" = the day kept the streak alive, "shielded" = a shield was consumed, "broken" = streak reset, "rest" = nothing was due. */
  outcome: "kept" | "shielded" | "broken" | "rest";
  shieldEarned: boolean;
}

/**
 * Settles one finished logical day.
 * - A day with nothing due is a rest day: the streak is neither extended nor broken.
 * - Any completion (ratio > 0) keeps the streak alive and extends the streak.
 * - A day with due items and zero completions consumes a shield if available, otherwise the streak resets.
 */
export function settleDay(
  state: StreakState,
  day: { date: string; dueCount: number; completedCount: number },
): DaySettlement {
  const ratio = day.dueCount > 0 ? day.completedCount / day.dueCount : day.completedCount > 0 ? 1 : 0;
  const rhythm = calculateDayRhythm(ratio).rhythm;

  if (day.dueCount === 0 && day.completedCount === 0) {
    return { ...state, date: day.date, rhythm, completionRatio: 0, outcome: "rest", shieldEarned: false };
  }

  if (ratio > 0) {
    const currentStreak = state.currentStreak + 1;
    const shieldEarned =
      currentStreak % SHIELD_EARN_INTERVAL === 0 && state.streakShields < MAX_STREAK_SHIELDS;
    return {
      date: day.date,
      rhythm,
      completionRatio: ratio,
      outcome: "kept",
      shieldEarned,
      currentStreak,
      longestStreak: Math.max(state.longestStreak, currentStreak),
      streakShields: state.streakShields + (shieldEarned ? 1 : 0),
    };
  }

  if (state.streakShields > 0 && state.currentStreak > 0) {
    return {
      ...state,
      date: day.date,
      rhythm,
      completionRatio: 0,
      outcome: "shielded",
      shieldEarned: false,
      streakShields: state.streakShields - 1,
    };
  }

  return {
    ...state,
    date: day.date,
    rhythm,
    completionRatio: 0,
    outcome: "broken",
    shieldEarned: false,
    currentStreak: 0,
  };
}
