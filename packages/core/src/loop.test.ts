import { describe, expect, it } from "vitest";
import { accelerationSuggestion, chapterProgress, chapterRhythm, currentStage, nextMilestone, isComeback, nextSmallStep, slipState, type StageInput } from "./loop.js";

describe("chapterProgress", () => {
  it("counts completions from the baseline", () => {
    expect(chapterProgress({ goalKind: "completions", goalTarget: 20, baseline: 100, current: 110 })).toEqual({ value: 10, target: 20, ratio: 0.5, met: false });
  });
  it("treats trait levels as absolute", () => {
    expect(chapterProgress({ goalKind: "trait_level", goalTarget: 8, baseline: 5, current: 8 }).met).toBe(true);
  });
});

describe("slips and comebacks", () => {
  it("is not a slip when active today or after one quiet day", () => {
    expect(slipState({ today: "2026-11-29", lastActive: "2026-11-29", streakJustLost: false }).slipped).toBe(false);
    expect(slipState({ today: "2026-11-29", lastActive: "2026-11-28", streakJustLost: false }).slipped).toBe(false);
  });
  it("is a slip after a lost streak or three days away", () => {
    expect(slipState({ today: "2026-11-29", lastActive: "2026-11-27", streakJustLost: true }).reason).toBe("streak_lost");
    expect(slipState({ today: "2026-11-29", lastActive: "2026-11-26", streakJustLost: false })).toEqual({ slipped: true, daysAway: 3, reason: "away" });
  });
  it("detects comebacks", () => {
    expect(isComeback({ today: "2026-11-29", lastActiveBefore: "2026-11-28", streakJustLost: false })).toBe(false);
    expect(isComeback({ today: "2026-11-29", lastActiveBefore: "2026-11-27", streakJustLost: true })).toBe(true);
    expect(isComeback({ today: "2026-11-29", lastActiveBefore: "2026-11-25", streakJustLost: false })).toBe(true);
    expect(isComeback({ today: "2026-11-29", lastActiveBefore: null, streakJustLost: false })).toBe(false);
  });
});

describe("accelerationSuggestion", () => {
  const base = { trackingType: "counter" as const, targetValue: 20, effort: "medium" as const, dueDays: 21, fullDays: 18, leveledUpOn: null, today: "2026-11-29" };
  it("raises a measured target by about 25%", () => {
    expect(accelerationSuggestion(base)).toMatchObject({ kind: "target", from: 20, to: 25 });
    expect(accelerationSuggestion({ ...base, targetValue: 60, trackingType: "counter" })).toMatchObject({ to: 75 });
    expect(accelerationSuggestion({ ...base, targetValue: 4, trackingType: "pomodoro" })).toMatchObject({ to: 5 });
    expect(accelerationSuggestion({ ...base, targetValue: 2 })).toMatchObject({ to: 3 });
  });
  it("moves binary habits up one effort step", () => {
    expect(accelerationSuggestion({ ...base, trackingType: "binary", targetValue: 1 })).toMatchObject({ kind: "effort", to: "hard" });
    expect(accelerationSuggestion({ ...base, trackingType: "binary", targetValue: 1, effort: "intense" })).toBeNull();
  });
  it("waits for enough consistency and spacing", () => {
    expect(accelerationSuggestion({ ...base, fullDays: 15 })).toBeNull();
    expect(accelerationSuggestion({ ...base, dueDays: 5, fullDays: 5 })).toBeNull();
    expect(accelerationSuggestion({ ...base, leveledUpOn: "2026-11-20" })).toBeNull();
  });
});

describe("nextSmallStep", () => {
  const item = (id: string, over: object = {}) => ({ id, kind: "habit" as const, title: id, traits: [], done: false, effort: "medium" as const, ...over });
  it("prefers focus traits, then the minimum version, then lower effort", () => {
    const q = [item("a", { effort: "easy" }), item("b", { traits: ["discipline"], effort: "hard" }), item("c", { traits: ["discipline"], minimumValue: 5, effort: "hard" })];
    expect(nextSmallStep(q, ["discipline"])?.id).toBe("c");
    expect(nextSmallStep(q, [])?.id).toBe("c");
    expect(nextSmallStep([item("x", { done: true })], [])).toBeNull();
  });
});

describe("currentStage", () => {
  const s: StageInput = { hasChapter: true, inspirationCount: 2, chapterActiveDays: 0, chapterReturns: 0, goalMet: false };
  it("follows the seven-stage order", () => {
    expect(currentStage({ ...s, hasChapter: false, inspirationCount: 0 })).toBe("aspiration");
    expect(currentStage({ ...s, hasChapter: false, goalMet: true })).toBe("aspiration");
    expect(currentStage({ ...s, inspirationCount: 0 })).toBe("inspiration");
    expect(currentStage(s)).toBe("motivation");
    expect(currentStage({ ...s, chapterActiveDays: 6 })).toBe("motivation");
    expect(currentStage({ ...s, chapterActiveDays: 7 })).toBe("discipline");
    expect(currentStage({ ...s, chapterActiveDays: 21 })).toBe("persistence");
    expect(currentStage({ ...s, chapterActiveDays: 21, chapterReturns: 1 })).toBe("resilience");
    expect(currentStage({ ...s, chapterActiveDays: 42 })).toBe("resilience");
    expect(currentStage({ ...s, chapterActiveDays: 3, goalMet: true })).toBe("achievement");
  });
  it("never moves back because of a slip: only counts that grow decide it", () => {
    // A comeback before Persistence does not skip ahead; it waits for the days.
    expect(currentStage({ ...s, chapterActiveDays: 10, chapterReturns: 2 })).toBe("discipline");
  });
  it("names the next milestone", () => {
    expect(nextMilestone({ ...s, hasChapter: false })).toMatchObject({ stage: "inspiration", kind: "chapter" });
    expect(nextMilestone({ ...s, chapterActiveDays: 4 })).toMatchObject({ stage: "discipline", value: 4, target: 7 });
    expect(nextMilestone({ ...s, chapterActiveDays: 25 })).toMatchObject({ stage: "resilience", kind: "comeback_or_days", target: 42 });
    expect(nextMilestone({ ...s, chapterActiveDays: 25, chapterReturns: 1 }, { value: 30, target: 60 })).toMatchObject({ stage: "achievement", value: 30, target: 60 });
    expect(nextMilestone({ ...s, goalMet: true })).toBeNull();
  });
});

describe("chapterRhythm", () => {
  it("counts active days and returns after a gap", () => {
    expect(chapterRhythm([])).toEqual({ activeDays: 0, returns: 0 });
    expect(chapterRhythm(["2026-01-01", "2026-01-02", "2026-01-04", "2026-01-08"])).toEqual({ activeDays: 4, returns: 1 });
  });
});
