import type { CompletionReward, DifficultyTier, FlameStageInfo } from "./types.js";

const TIER_BASE_XP: Record<DifficultyTier, number> = {
  spark: 10,
  ember: 25,
  flame: 50,
  inferno: 100,
};

const TIER_BASE_SPARKS: Record<DifficultyTier, number> = {
  spark: 2,
  ember: 5,
  flame: 10,
  inferno: 20,
};

/**
 * Evaluates the user's daily Flame stage from their Daily Ignition completion ratio (0..1+).
 */
export function calculateFlameStage(completionRatio: number): FlameStageInfo {
  const ratio = Math.max(0, completionRatio);

  if (ratio <= 0) {
    return {
      stage: "cold_ash",
      label: "Cold Ash",
      xpMultiplier: 1.0,
      sparksBonusRate: 0,
      keepsStreakAlive: false,
    };
  }
  if (ratio < 0.4) {
    return {
      stage: "spark",
      label: "Spark",
      xpMultiplier: 1.0,
      sparksBonusRate: 0,
      keepsStreakAlive: true,
    };
  }
  if (ratio < 0.7) {
    return {
      stage: "ember",
      label: "Ember",
      xpMultiplier: 1.1,
      sparksBonusRate: 0,
      keepsStreakAlive: true,
    };
  }
  if (ratio < 1.0) {
    return {
      stage: "blaze",
      label: "Blaze",
      xpMultiplier: 1.25,
      sparksBonusRate: 0.1,
      keepsStreakAlive: true,
    };
  }
  return {
    stage: "inferno",
    label: "Inferno (Blue Flame)",
    xpMultiplier: 1.5,
    sparksBonusRate: 0.25,
    keepsStreakAlive: true,
  };
}

/**
 * Computes the combo multiplier based on completions within the rolling 60-minute window.
 */
export function calculateComboMultiplier(recentCompletionsInWindow: number): number {
  if (recentCompletionsInWindow >= 4) return 1.5; // 5th+ item = Unstoppable
  if (recentCompletionsInWindow >= 2) return 1.25; // 3rd-4th item = Hot Streak
  return 1.0;
}

/**
 * Computes deterministic XP and Sparks awarded for a single habit or task completion.
 */
export function calculateCompletionReward(params: {
  tier: DifficultyTier;
  dailyCompletionRatio: number;
  recentCompletionsInWindow: number;
  isStokeFallback?: boolean;
}): CompletionReward {
  const baseXp = TIER_BASE_XP[params.tier];
  const baseSparks = TIER_BASE_SPARKS[params.tier];
  const stageInfo = calculateFlameStage(params.dailyCompletionRatio);
  const comboMultiplier = calculateComboMultiplier(params.recentCompletionsInWindow);
  const stokeMultiplier = params.isStokeFallback ? 0.5 : 1.0;

  const xpAwarded = Math.round(
    baseXp * stageInfo.xpMultiplier * comboMultiplier * stokeMultiplier,
  );
  const sparksAwarded = Math.max(
    1,
    Math.round(baseSparks * (1 + stageInfo.sparksBonusRate) * stokeMultiplier),
  );

  return {
    baseXp,
    stageMultiplier: stageInfo.xpMultiplier,
    comboMultiplier,
    stokeMultiplier,
    xpAwarded,
    sparksAwarded,
  };
}

/**
 * Computes player level from total cumulative XP (quadratic RPG curve).
 * Level 1 = 0 XP, Level 2 = 100 XP, Level 3 = 300 XP, etc.
 */
export function calculateLevelFromXp(totalXp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progress: number;
} {
  const xp = Math.max(0, totalXp);
  let level = 1;
  let threshold = 0;

  while (true) {
    const nextThreshold = threshold + level * 100;
    if (xp < nextThreshold) {
      const span = nextThreshold - threshold;
      return {
        level,
        currentLevelXp: xp - threshold,
        nextLevelXp: span,
        progress: (xp - threshold) / span,
      };
    }
    threshold = nextThreshold;
    level += 1;
  }
}
