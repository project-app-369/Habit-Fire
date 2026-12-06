import { describe, expect, it } from "vitest";
import { breakMinutesAfter, countUpBreakMinutes, formatMinutes, groupTasksByDay, matchesSmartList, nextRepeatDate, parseQuickAdd, relativeDayLabel, remainingMinutes } from "./tasks.js";

const day = (d: string | Date) => String(d).slice(0, 10);
const task = (over: Partial<{ status: string; dueAt: string | null; priority: number; estimatedPomodoros: number; completedPomodoros: number }> = {}) => ({
  status: "today",
  dueAt: null as string | null,
  priority: 0,
  estimatedPomodoros: 0,
  completedPomodoros: 0,
  pomodoroMinutes: 25,
  ...over,
});
const TODAY = "2026-11-27"; // Friday

describe("nextRepeatDate", () => {
  it("handles each rule", () => {
    expect(nextRepeatDate(TODAY, "daily")).toBe("2026-11-28");
    expect(nextRepeatDate(TODAY, "weekdays")).toBe("2026-11-30");
    expect(nextRepeatDate(TODAY, "weekly")).toBe("2026-12-04");
    expect(nextRepeatDate("2026-01-31", "monthly")).toBe("2026-02-28");
    expect(nextRepeatDate("2026-12-15", "monthly")).toBe("2027-01-15");
  });
});

describe("smart lists", () => {
  it("sorts tasks into Today / Overdue / Tomorrow / Inbox / priority lists", () => {
    const overdue = task({ dueAt: "2026-11-25T09:00:00Z" });
    const tomorrow = task({ status: "scheduled", dueAt: "2026-11-28T09:00:00Z" });
    const inbox = task({ status: "inbox", priority: 3 });
    const done = task({ status: "completed" });
    expect(matchesSmartList(overdue, "today", TODAY, day)).toBe(true);
    expect(matchesSmartList(overdue, "overdue", TODAY, day)).toBe(true);
    expect(matchesSmartList(tomorrow, "tomorrow", TODAY, day)).toBe(true);
    expect(matchesSmartList(tomorrow, "today", TODAY, day)).toBe(false);
    expect(matchesSmartList(tomorrow, "week", TODAY, day)).toBe(true);
    expect(matchesSmartList(inbox, "inbox", TODAY, day)).toBe(true);
    expect(matchesSmartList(inbox, "high", TODAY, day)).toBe(true);
    expect(matchesSmartList(done, "today", TODAY, day)).toBe(false);
    expect(matchesSmartList(done, "completed", TODAY, day)).toBe(true);
  });

  it("groups by day with overdue first and per-group estimates", () => {
    const groups = groupTasksByDay(
      [
        task({ status: "inbox" }),
        task({ dueAt: "2026-11-28T09:00:00Z", estimatedPomodoros: 2 }),
        task({ dueAt: "2026-11-20T09:00:00Z", estimatedPomodoros: 3, completedPomodoros: 1 }),
        task(),
      ],
      TODAY,
      day,
    );
    expect(groups.map((g) => g.label)).toEqual(["Overdue", "Today", "Tomorrow", "No date"]);
    expect(groups[0]!.overdue).toBe(true);
    expect(groups[0]!.minutes).toBe(50);
    expect(groups[2]!.minutes).toBe(50);
  });
});

describe("helpers", () => {
  it("parses quick-add shorthand", () => {
    expect(parseQuickAdd("Write essay !3 *4 #school")).toEqual({ title: "Write essay", priority: 3, pomodoros: 4, tags: ["school"] });
    expect(parseQuickAdd("Buy milk")).toEqual({ title: "Buy milk", priority: undefined, pomodoros: undefined, tags: [] });
  });

  it("formats durations and labels", () => {
    expect(remainingMinutes(task({ estimatedPomodoros: 4, completedPomodoros: 1 }))).toBe(75);
    expect(formatMinutes(75)).toBe("1h 15m");
    expect(formatMinutes(120)).toBe("2h");
    expect(relativeDayLabel("2026-11-26", TODAY)).toBe("Yesterday");
    expect(relativeDayLabel("2026-11-30", TODAY)).toBe("Mon");
    expect(relativeDayLabel("2026-12-25", TODAY)).toBe("Dec 25");
  });
});

describe("breakMinutesAfter", () => {
  it("uses the chosen break after each pomodoro, default 5", () => {
    expect(breakMinutesAfter(1)).toEqual({ long: false, minutes: 5 });
    expect(breakMinutesAfter(2, 8)).toEqual({ long: false, minutes: 8 });
  });
  it("makes every 4th break the long break, default 20", () => {
    expect(breakMinutesAfter(4)).toEqual({ long: true, minutes: 20 });
    expect(breakMinutesAfter(8, 5, 30)).toEqual({ long: true, minutes: 30 });
    expect(breakMinutesAfter(5, 5, 30)).toEqual({ long: false, minutes: 5 });
  });
});

describe("countUpBreakMinutes", () => {
  it("earns a fifth of the focus time, between one minute and the long break", () => {
    expect(countUpBreakMinutes(25 * 60, 20)).toEqual({ long: false, minutes: 5 });
    expect(countUpBreakMinutes(50 * 60, 20)).toEqual({ long: false, minutes: 10 });
    expect(countUpBreakMinutes(60, 20)).toEqual({ long: false, minutes: 1 });
    expect(countUpBreakMinutes(3 * 3600, 20)).toEqual({ long: true, minutes: 20 });
  });
});
