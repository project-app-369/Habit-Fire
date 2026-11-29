import { describe, expect, it } from "vitest";
import { calculateCompletionReward, calculateDayRhythm, calculateLevelFromXp, calculateMomentum } from "./rhythm.js";
import { isTaskStale, resolveLogicalDate } from "./date.js";

describe("rewards", () => {
  it("maps daily completion ratios to day rhythm", () => {
    expect(calculateDayRhythm(0).rhythm).toBe("none");
    expect(calculateDayRhythm(0.2).rhythm).toBe("started");
    expect(calculateDayRhythm(0.5).rhythm).toBe("steady");
    expect(calculateDayRhythm(0.85).rhythm).toBe("strong");
    expect(calculateDayRhythm(1).rhythm).toBe("complete");
  });

  it("applies momentum and the minimum version", () => {
    expect(calculateMomentum(0)).toBe(1);
    expect(calculateMomentum(2)).toBe(1.25);
    expect(calculateMomentum(4)).toBe(1.5);
    const full = calculateCompletionReward({ effort: "hard", dailyCompletionRatio: 0.75, recentCompletionsInWindow: 2 });
    expect(full.xpAwarded).toBe(Math.round(50 * 1.25 * 1.25));
    const minimum = calculateCompletionReward({ effort: "hard", dailyCompletionRatio: 0.75, recentCompletionsInWindow: 2, isMinimum: true });
    expect(minimum.xpAwarded).toBe(Math.round(50 * 1.25 * 1.25 * 0.5));
  });

  it("calculates the personal level curve", () => {
    expect(calculateLevelFromXp(0).level).toBe(1);
    expect(calculateLevelFromXp(100).level).toBe(2);
    expect(calculateLevelFromXp(299).level).toBe(2);
    expect(calculateLevelFromXp(300).level).toBe(3);
  });

  it("resolves logical dates respecting the day-reset hour", () => {
    expect(resolveLogicalDate(new Date("2026-11-26T01:30:00.000Z"), "UTC", 4)).toBe("2026-11-25");
    expect(resolveLogicalDate(new Date("2026-11-26T05:00:00.000Z"), "UTC", 4)).toBe("2026-11-26");
  });

  it("detects stale tasks after 14 days", () => {
    const now = new Date("2026-11-26T12:00:00.000Z");
    expect(isTaskStale(new Date("2026-11-20T12:00:00.000Z"), now)).toBe(false);
    expect(isTaskStale(new Date("2026-11-10T12:00:00.000Z"), now)).toBe(true);
  });
});
