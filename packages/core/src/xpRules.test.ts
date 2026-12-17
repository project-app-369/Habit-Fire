import { describe, expect, it } from "vitest";
import {
  BADGES,
  CHAPTER_REWARD_XP,
  badgeRewardXp,
  calculateCompletionReward,
  monthStreakIntact,
  pickXpBoost,
  previousMonthOf,
  weekBoostActive,
  type DayOutcome,
} from "./index.js";

const month = (n: number, o: DayOutcome = "kept"): DayOutcome[] => Array.from({ length: n }, () => o);

describe("week boost", () => {
  it("is on the day after a kept day that made a whole week", () => {
    expect(weekBoostActive({ streak: 7, yesterday: "kept" })).toBe(true);
    expect(weekBoostActive({ streak: 14, yesterday: "kept" })).toBe(true);
    expect(weekBoostActive({ streak: 8, yesterday: "kept" })).toBe(false);
    expect(weekBoostActive({ streak: 0, yesterday: "kept" })).toBe(false);
  });

  it("lasts one day only: a rest or shielded day at 7 does not repeat it", () => {
    expect(weekBoostActive({ streak: 7, yesterday: "rest" })).toBe(false);
    expect(weekBoostActive({ streak: 7, yesterday: "shielded" })).toBe(false);
    expect(weekBoostActive({ streak: 7, yesterday: null })).toBe(false);
  });
});

describe("month boost", () => {
  it("knows the previous month", () => {
    expect(previousMonthOf("2026-12-02")).toMatchObject({ month: "2026-11", days: 30, first: "2026-11-01", last: "2026-11-30" });
    expect(previousMonthOf("2027-01-03")).toMatchObject({ month: "2026-12", days: 31 });
    expect(previousMonthOf("2028-03-01").days).toBe(29);
  });

  it("needs every day recorded, none broken, half of them kept", () => {
    expect(monthStreakIntact(month(30), 30)).toBe(true);
    expect(monthStreakIntact([...month(29), "shielded"], 30)).toBe(true);
    expect(monthStreakIntact([...month(29), "broken"], 30)).toBe(false);
    expect(monthStreakIntact(month(29), 30)).toBe(false);
    expect(monthStreakIntact([...month(29), null], 30)).toBe(false);
    expect(monthStreakIntact([...month(10), ...month(20, "rest")], 30)).toBe(false);
  });

  it("pays x2 on the first 3 days only, and beats the week boost", () => {
    const base = { streak: 14, yesterday: "kept" as const, monthIntact: true, previousMonthDays: 30 };
    expect(pickXpBoost({ ...base, date: "2026-12-01" })).toEqual({ kind: "month", multiplier: 2, days: 30 });
    expect(pickXpBoost({ ...base, date: "2026-12-03" })?.kind).toBe("month");
    expect(pickXpBoost({ ...base, date: "2026-12-04" })).toEqual({ kind: "week", multiplier: 1.5, days: 14 });
    expect(pickXpBoost({ ...base, date: "2026-12-04", streak: 9 })).toBeNull();
    expect(pickXpBoost({ ...base, date: "2026-12-02", monthIntact: false, streak: 9 })).toBeNull();
  });
});

describe("rewards", () => {
  it("multiplies a completion's XP by the streak boost", () => {
    const plain = calculateCompletionReward({ effort: "hard", dailyCompletionRatio: 0.5, recentCompletionsInWindow: 0 });
    const week = calculateCompletionReward({ effort: "hard", dailyCompletionRatio: 0.5, recentCompletionsInWindow: 0, streakMultiplier: 1.5 });
    const month = calculateCompletionReward({ effort: "hard", dailyCompletionRatio: 0.5, recentCompletionsInWindow: 0, streakMultiplier: 2 });
    expect(plain.xpAwarded).toBe(55);
    expect(week.xpAwarded).toBe(83);
    expect(month.xpAwarded).toBe(110);
    expect(plain.streakMultiplier).toBe(1);
  });

  it("pays chapter XP and badge XP by rank", () => {
    expect(CHAPTER_REWARD_XP).toBe(300);
    expect(badgeRewardXp(0)).toBe(30);
    expect(badgeRewardXp(3)).toBe(500);
    expect(badgeRewardXp(5)).toBe(500);
    expect(BADGES.every((b) => b.rewardXp > 0)).toBe(true);
  });
});
