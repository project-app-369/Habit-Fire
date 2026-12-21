import { describe, expect, it } from "vitest";
import { addDays } from "./calendar.js";
import {
  currentValue,
  daysToTarget,
  goalEndDate,
  goalMonthTargets,
  daysLeftInYear,
  defaultPlanYear,
  monthTargets,
  orderedRange,
  parseNumber,
  plannedOn,
  planTouchesMonth,
  progressOf,
  remaining,
  type PlannerGoal,
  type PlannerLog,
} from "./goalPlan.js";

const goal: PlannerGoal = { id: "g", year: 2027, title: "Weight", unit: "kg", start: 80, target: 68, vision: "" };

describe("goal planner", () => {
  it("splits the gap evenly, ending exactly on the target", () => {
    const t = monthTargets(80, 68);
    expect(t).toHaveLength(12);
    expect(t[0]).toBe(79);
    expect(t[5]).toBe(74);
    expect(t[11]).toBe(68);
    expect(monthTargets(0, 1200)[2]).toBe(300);
  });

  it("uses the newest log as the current value and falls back to the start", () => {
    const logs: PlannerLog[] = [
      { id: "1", goalId: "g", date: "2027-02-01", value: 78, note: "" },
      { id: "2", goalId: "g", date: "2027-03-01", value: 76.5, note: "" },
      { id: "3", goalId: "other", date: "2027-04-01", value: 1, note: "" },
    ];
    expect(currentValue(goal, logs)).toBe(76.5);
    expect(currentValue(goal, logs, "2027-02-15")).toBe(78);
    expect(currentValue(goal, [])).toBe(80);
  });

  it("measures progress and what is left, up or down", () => {
    expect(progressOf(goal, 74)).toBe(0.5);
    expect(progressOf(goal, 90)).toBe(0);
    expect(progressOf(goal, 60)).toBe(1);
    expect(remaining(goal, 74)).toBe(6);
    expect(remaining(goal, 60)).toBe(0);
    expect(remaining({ start: 0, target: 100 }, 40)).toBe(60);
  });

  it("plans a straight line inside each month", () => {
    expect(plannedOn(goal, "2026-12-31")).toBe(80);
    expect(plannedOn(goal, "2027-01-31")).toBe(79);
    expect(plannedOn(goal, "2027-12-31")).toBe(68);
    expect(plannedOn(goal, "2028-03-01")).toBe(68);
  });

  it("counts days to 31 December", () => {
    expect(daysLeftInYear(2027, "2027-12-30")).toBe(1);
    expect(daysLeftInYear(2027, "2027-12-31")).toBe(0);
    expect(daysLeftInYear(2027, "2028-01-05")).toBe(0);
    expect(daysLeftInYear(2027, "2027-01-01")).toBe(364);
  });

  it("handles dates, ranges and typed numbers", () => {
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(orderedRange("2027-05-09", "2027-05-02")).toEqual({ start: "2027-05-02", end: "2027-05-09" });
    expect(planTouchesMonth({ start: "2027-01-30", end: "2027-02-02" }, 2027, 1)).toBe(true);
    expect(planTouchesMonth({ start: "2027-01-30", end: "2027-02-02" }, 2027, 2)).toBe(false);
    expect(parseNumber("12,5")).toBe(12.5);
    expect(parseNumber(" 1 000 ")).toBe(1000);
    expect(parseNumber("-3")).toBe(-3);
    expect(parseNumber("abc")).toBeNull();
    expect(parseNumber("")).toBeNull();
  });

  it("plans for next year once December starts", () => {
    expect(defaultPlanYear(new Date(2026, 11, 20))).toBe(2027);
    expect(defaultPlanYear(new Date(2026, 5, 1))).toBe(2026);
  });

  it("ends the goal on its target date instead of 31 December", () => {
    const mid: PlannerGoal = { ...goal, targetDate: "2027-06-30" };
    expect(goalEndDate(goal)).toBe("2027-12-31");
    expect(goalEndDate(mid)).toBe("2027-06-30");
    expect(goalEndDate({ ...goal, targetDate: "2026-06-30" })).toBe("2027-12-31");
    expect(goalEndDate({ ...goal, targetDate: "2027-02-31" })).toBe("2027-12-31");
    const t = goalMonthTargets(mid);
    expect(t[0]).toBe(78);
    expect(t[5]).toBe(68);
    expect(t[6]).toBe(68);
    expect(t[11]).toBe(68);
    expect(plannedOn(mid, "2027-03-31")).toBe(74);
    expect(plannedOn(mid, "2027-06-15")).toBe(69);
    expect(plannedOn(mid, "2027-06-30")).toBe(68);
    expect(plannedOn(mid, "2027-09-01")).toBe(68);
    expect(daysToTarget(mid, "2027-06-20")).toBe(10);
    expect(daysToTarget(mid, "2027-07-20")).toBe(0);
    expect(daysToTarget(goal, "2027-12-30")).toBe(1);
  });
});
