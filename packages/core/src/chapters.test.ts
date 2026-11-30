import { describe, expect, it } from "vitest";
import {
  CHAPTER_TEMPLATES,
  createChapterSchema,
  criteriaProgress,
  criterionValue,
  evaluateCriteria,
  quickReturns,
  reasonLevel,
  templateForNumber,
  type ChapterMetrics,
} from "./index.js";

const base: ChapterMetrics = {
  setupAnswers: 0,
  habits: 0,
  tinyHabits: 0,
  activeDays: 0,
  bestStreak: 0,
  tasksTotal: 0,
  tasksDone: 0,
  priorityTotal: 0,
  priorityDone: 0,
  cuedHabits: 0,
  pomodoros: 0,
  focusMinutes: 0,
  daysIn: 1,
  quickReturns: 0,
  habitDueDays: 0,
  habitDoneDays: 0,
  hasReflection: false,
};

describe("chapter plan", () => {
  it("prefills five chapters of about 91 days, none from chapter 6", () => {
    expect(CHAPTER_TEMPLATES.map((t) => t.number)).toEqual([1, 2, 3, 4, 5]);
    expect(CHAPTER_TEMPLATES.reduce((n, t) => n + t.lengthDays, 0)).toBe(91);
    expect(templateForNumber(6)).toBeNull();
  });

  it("measures rates only with enough items, and focus per week", () => {
    expect(criterionValue({ kind: "task_rate" }, { ...base, tasksTotal: 2, tasksDone: 2 })).toBe(0);
    expect(criterionValue({ kind: "task_rate" }, { ...base, tasksTotal: 10, tasksDone: 7 })).toBe(70);
    expect(criterionValue({ kind: "focus_week" }, { ...base, focusMinutes: 300, daysIn: 14 })).toBe(150);
    expect(criterionValue({ kind: "focus_week" }, { ...base, focusMinutes: 300, daysIn: 15 })).toBe(100);
  });

  it("keeps a criterion met once reached, so progress never goes back", () => {
    const first = evaluateCriteria([{ id: "a", kind: "streak", target: 7 }], { ...base, bestStreak: 7 }, "2026-12-01");
    expect(first[0]).toMatchObject({ met: true, newlyMet: true, metOn: "2026-12-01" });
    const later = evaluateCriteria([{ ...first[0]!, newlyMet: undefined } as never], { ...base, bestStreak: 0 }, "2026-12-05");
    expect(later[0]).toMatchObject({ met: true, newlyMet: false, metOn: "2026-12-01" });
    expect(criteriaProgress(later).met).toBe(true);
  });

  it("counts quick returns after one or two missed days", () => {
    expect(quickReturns(["2026-12-01", "2026-12-03", "2026-12-04", "2026-12-10"])).toBe(1);
  });

  it("steps the reason card at 2, 4 and 7 days away", () => {
    expect([1, 2, 3, 4, 6, 7, 30].map(reasonLevel)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });

  it("accepts a criteria chapter without focus traits, rejects one without criteria", () => {
    const ok = createChapterSchema.safeParse({ title: "Mine", goalKind: "criteria", criteria: [{ id: "x", kind: "free", target: 1, label: "Run 5k" }] });
    expect(ok.success).toBe(true);
    expect(createChapterSchema.safeParse({ title: "Mine", goalKind: "criteria", criteria: [] }).success).toBe(false);
    expect(createChapterSchema.safeParse({ title: "Old", goalKind: "completions", goalTarget: 10 }).success).toBe(false);
  });
});
