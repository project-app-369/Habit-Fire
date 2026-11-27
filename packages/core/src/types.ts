export type FlameStage = "cold_ash" | "spark" | "ember" | "blaze" | "inferno";

export type DifficultyTier = "spark" | "ember" | "flame" | "inferno";

export type AttributeTag = "vitality" | "focus" | "craft" | "mind";

export type HabitTrackingType = "binary" | "counter" | "duration";

export type TimeBucket = "morning" | "afternoon" | "evening" | "anytime";

export type TaskStatus = "inbox" | "today" | "scheduled" | "completed" | "extinguished";

export interface AttributeXp {
  vitality: number;
  focus: number;
  craft: number;
  mind: number;
}

export interface FlameStageInfo {
  stage: FlameStage;
  label: string;
  xpMultiplier: number;
  sparksBonusRate: number;
  keepsStreakAlive: boolean;
}

export interface CompletionReward {
  baseXp: number;
  stageMultiplier: number;
  comboMultiplier: number;
  stokeMultiplier: number;
  xpAwarded: number;
  sparksAwarded: number;
}
