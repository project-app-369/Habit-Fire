import { describe, expect, it } from "vitest";
import { addDays, diffDays, isHabitDueOn, isValidFrequencyRule, weekStartOf, weekdayOf } from "./calendar.js";
import { settleDay } from "./streak.js";
import { BADGES, findNewBadges, getShopItem } from "./catalog.js";
import { generateDailyQuests, generateWeeklyChallenge, questMatches } from "./quests.js";
import { createHabitSchema } from "./schemas.js";

describe("calendar", () => {
  it("does date math across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(diffDays("2026-11-20", "2026-11-27")).toBe(7);
  });

  it("finds weekdays and week starts", () => {
    expect(weekdayOf("2026-11-27")).toBe("fri");
    expect(weekStartOf("2026-11-27")).toBe("2026-11-23");
    expect(weekStartOf("2026-11-29")).toBe("2026-11-23"); // Sunday belongs to the week starting Monday
    expect(weekStartOf("2026-11-23")).toBe("2026-11-23");
  });

  it("evaluates frequency rules", () => {
    expect(isHabitDueOn("daily", "2026-11-27")).toBe(true);
    expect(isHabitDueOn("days:mon,wed", "2026-11-27")).toBe(false);
    expect(isHabitDueOn("days:fri", "2026-11-27")).toBe(true);
    expect(isValidFrequencyRule("days:mon,xyz")).toBe(false);
    expect(isValidFrequencyRule("days:")).toBe(false);
  });
});

describe("streak settlement", () => {
  const base = { currentStreak: 3, longestStreak: 5, streakShields: 1 };

  it("extends the streak when anything was completed", () => {
    const r = settleDay(base, { date: "2026-11-27", dueCount: 4, completedCount: 1 });
    expect(r.outcome).toBe("kept");
    expect(r.currentStreak).toBe(4);
    expect(r.rhythm).toBe("started");
  });

  it("consumes a shield on a missed day instead of breaking", () => {
    const r = settleDay(base, { date: "2026-11-27", dueCount: 4, completedCount: 0 });
    expect(r.outcome).toBe("shielded");
    expect(r.currentStreak).toBe(3);
    expect(r.streakShields).toBe(0);
  });

  it("breaks the streak without shields", () => {
    const r = settleDay({ ...base, streakShields: 0 }, { date: "2026-11-27", dueCount: 2, completedCount: 0 });
    expect(r.outcome).toBe("broken");
    expect(r.currentStreak).toBe(0);
    expect(r.longestStreak).toBe(5);
  });

  it("treats days with nothing due as rest days", () => {
    const r = settleDay(base, { date: "2026-11-27", dueCount: 0, completedCount: 0 });
    expect(r.outcome).toBe("rest");
    expect(r.currentStreak).toBe(3);
  });

  it("earns a shield every 7 days, capped", () => {
    const r = settleDay({ currentStreak: 6, longestStreak: 6, streakShields: 0 }, { date: "d", dueCount: 1, completedCount: 1 });
    expect(r.shieldEarned).toBe(true);
    expect(r.streakShields).toBe(1);
    expect(r.rhythm).toBe("complete");
    const capped = settleDay({ currentStreak: 13, longestStreak: 13, streakShields: 3 }, { date: "d", dueCount: 1, completedCount: 1 });
    expect(capped.streakShields).toBe(3);
  });
});

describe("catalog & badges", () => {
  it("looks up shop items", () => {
    expect(getShopItem("streak_shield")?.consumable).toBe(true);
    expect(getShopItem("nope")).toBeUndefined();
  });

  it("unlocks only new badges", () => {
    const stats = { level: 5, totalXp: 0, longestStreak: 8, totalTasksCompleted: 1, totalHabitCompletions: 0, completeDays: 0, questsCompleted: 0, traitsDeveloped: 3, highestTier: 1, chaptersCompleted: 0, comebacks: 0 };
    const keys = findNewBadges(stats, ["first_step"]).map((a) => a.key);
    expect(keys).toEqual(["streak_7", "level_5", "balanced_3"]);
  });

  it("has one badge per trait per tier above Novice", () => {
    expect(BADGES.filter((b) => b.group === "trait")).toHaveLength(8 * 5);
    expect(new Set(BADGES.map((b) => b.key)).size).toBe(BADGES.length);
  });
});

describe("quests", () => {
  it("generates deterministic daily quests", () => {
    const params = { seed: "u1:2026-11-27", dueToday: 5, traitsInPlay: ["discipline", "intellect"], hasTasks: true };
    const a = generateDailyQuests(params);
    const b = generateDailyQuests(params);
    expect(a).toEqual(b);
    expect(a).toHaveLength(3);
    expect(a[0]!.targetCount).toBe(3);
    expect(a[1]!.metric.kind).toBe("complete_trait");
  });

  it("aims the weekly challenge at the trait with the least recent XP", () => {
    const q = generateWeeklyChallenge({ weeklyPlanned: 20, plannedByTrait: { discipline: 10, body: 6, connection: 1 }, recentXpByTrait: { discipline: 300, body: 40 } });
    expect(q.metric).toEqual({ kind: "complete_trait", trait: "body" });
    expect(q.targetCount).toBe(4);
    expect(generateWeeklyChallenge({ weeklyPlanned: 20, plannedByTrait: {}, recentXpByTrait: {} }).targetCount).toBe(14);
    expect(generateWeeklyChallenge({ weeklyPlanned: 0, plannedByTrait: {}, recentXpByTrait: {} }).targetCount).toBe(5);
  });

  it("matches completions to quest metrics", () => {
    const fact = { entityType: "task" as const, traits: ["creativity", "discipline"], isMit: true };
    expect(questMatches({ kind: "complete_mit" }, fact)).toBe(true);
    expect(questMatches({ kind: "complete_habits" }, fact)).toBe(false);
    expect(questMatches({ kind: "complete_trait", trait: "discipline" }, fact)).toBe(true);
    expect(questMatches({ kind: "complete_trait", trait: "connection" }, fact)).toBe(false);
  });
});

describe("schemas", () => {
  it("validates habit input", () => {
    expect(createHabitSchema.safeParse({ title: "Read", frequencyRule: "days:mon,fri" }).success).toBe(true);
    expect(createHabitSchema.safeParse({ title: "Read", frequencyRule: "weekly" }).success).toBe(false);
    expect(createHabitSchema.parse({ title: "Read" }).icon).toBeUndefined();
    expect(createHabitSchema.parse({ title: "Read", icon: " 📚 " }).icon).toBe("📚");
    expect(createHabitSchema.parse({ title: "Read", icon: "" }).icon).toBeNull();
    expect(createHabitSchema.safeParse({ title: "Read", icon: "x".repeat(17) }).success).toBe(false);
    expect(
      createHabitSchema.safeParse({ title: "Run", trackingType: "counter", targetValue: 30, minimumValue: 40 }).success,
    ).toBe(false);
    expect(createHabitSchema.parse({ title: "Water", trackingType: "counter", targetValue: 8, unit: " glasses " }).unit).toBe("glasses");
    expect(createHabitSchema.parse({ title: "Water", unit: "" }).unit).toBeNull();
    expect(createHabitSchema.safeParse({ title: "Read", trackingType: "duration" }).success).toBe(false);
    expect(createHabitSchema.safeParse({ title: "Focus", trackingType: "pomodoro", targetValue: 4, pomodoroMinutes: 25 }).success).toBe(true);
    expect(createHabitSchema.safeParse({ title: "Focus", trackingType: "pomodoro", targetValue: 30 }).success).toBe(false);
    expect(createHabitSchema.parse({ title: "Run", traits: ["body", "body", "mind"] }).traits).toEqual(["body", "mind"]);
    expect(createHabitSchema.safeParse({ title: "Run", traits: ["body", "mind", "discipline", "connection"] }).success).toBe(false);
    expect(createHabitSchema.safeParse({ title: "Run", traits: ["vitality"] }).success).toBe(false);
  });
});
