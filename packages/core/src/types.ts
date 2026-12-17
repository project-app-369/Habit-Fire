/** How full a logical day is: share of planned items done. Replaces the old flame stages. */
export type DayRhythm = "none" | "started" | "steady" | "strong" | "complete";

/** How demanding one habit or task is. Sets its base XP and coins. */
export type Effort = "easy" | "medium" | "hard" | "intense";

export type HabitTrackingType = "binary" | "counter" | "pomodoro";

export type TimeBucket = "morning" | "afternoon" | "evening" | "anytime";

export type TaskStatus = "inbox" | "today" | "scheduled" | "completed" | "extinguished";

export interface DayRhythmInfo {
  rhythm: DayRhythm;
  label: string;
  xpMultiplier: number;
  coinBonusRate: number;
  keepsStreakAlive: boolean;
}

export interface CompletionReward {
  baseXp: number;
  rhythmMultiplier: number;
  momentumMultiplier: number;
  minimumMultiplier: number;
  /** Week / month streak boost, 1 when none. */
  streakMultiplier: number;
  xpAwarded: number;
  coinsAwarded: number;
}
