import { describe, expect, it } from "vitest";
import {
  calculateComboMultiplier,
  calculateCompletionReward,
  calculateFlameStage,
  calculateLevelFromXp,
} from "./flame.js";
import { isTaskStale, resolveLogicalDate } from "./date.js";

describe("Habit Fire Core Engine", () => {
  it("maps daily completion ratios to the correct Flame stages", () => {
    expect(calculateFlameStage(0).stage).toBe("cold_ash");
    expect(calculateFlameStage(0.2).stage).toBe("spark");
    expect(calculateFlameStage(0.5).stage).toBe("ember");
    expect(calculateFlameStage(0.85).stage).toBe("blaze");
    expect(calculateFlameStage(1.0).stage).toBe("inferno");
  });

  it("applies combo multipliers and stoke fallback accurately", () => {
    expect(calculateComboMultiplier(0)).toBe(1.0);
    expect(calculateComboMultiplier(2)).toBe(1.25);
    expect(calculateComboMultiplier(4)).toBe(1.5);

    const fullReward = calculateCompletionReward({
      tier: "flame",
      dailyCompletionRatio: 0.75, // blaze = 1.25x
      recentCompletionsInWindow: 2, // hot streak = 1.25x
      isStokeFallback: false,
    });
    expect(fullReward.xpAwarded).toBe(Math.round(50 * 1.25 * 1.25));

    const stokeReward = calculateCompletionReward({
      tier: "flame",
      dailyCompletionRatio: 0.75,
      recentCompletionsInWindow: 2,
      isStokeFallback: true,
    });
    expect(stokeReward.xpAwarded).toBe(Math.round(50 * 1.25 * 1.25 * 0.5));
  });

  it("calculates RPG level progression curve", () => {
    expect(calculateLevelFromXp(0).level).toBe(1);
    expect(calculateLevelFromXp(100).level).toBe(2);
    expect(calculateLevelFromXp(299).level).toBe(2);
    expect(calculateLevelFromXp(300).level).toBe(3);
  });

  it("resolves logical dates respecting custom day-reset hour", () => {
    // 2026-11-26T01:30:00Z in UTC with 4 AM reset -> counts as 2026-11-25
    const lateNight = new Date("2026-11-26T01:30:00.000Z");
    expect(resolveLogicalDate(lateNight, "UTC", 4)).toBe("2026-11-25");

    // 2026-11-26T05:00:00Z in UTC with 4 AM reset -> counts as 2026-11-26
    const morning = new Date("2026-11-26T05:00:00.000Z");
    expect(resolveLogicalDate(morning, "UTC", 4)).toBe("2026-11-26");
  });

  it("detects stale tasks after 14 days", () => {
    const now = new Date("2026-11-26T12:00:00.000Z");
    const recent = new Date("2026-11-20T12:00:00.000Z");
    const stale = new Date("2026-11-10T12:00:00.000Z");

    expect(isTaskStale(recent, now)).toBe(false);
    expect(isTaskStale(stale, now)).toBe(true);
  });
});
