import { describe, expect, it } from "vitest";
import { computePeriodStreak, findActiveRuns, focusLevel, monthStartOf } from "./activity.js";

describe("focusLevel", () => {
  it("maps minutes to GitHub-style levels", () => {
    expect([0, 1, 14, 15, 29, 30, 59, 60, 240].map(focusLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe("computePeriodStreak", () => {
  // 2026-11-02 and 2026-11-09 are Mondays.
  const weekDays = (monday: string, n: number) =>
    Array.from({ length: n }, (_, i) => {
      const d = new Date(`${monday}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + i);
      return d.toISOString().slice(0, 10);
    });

  it("counts consecutive weeks that reach the target", () => {
    const active = [...weekDays("2026-10-26", 3), ...weekDays("2026-11-02", 4), ...weekDays("2026-11-09", 3)];
    const s = computePeriodStreak(active, "2026-11-20", "week", 3);
    // Week of 11-16 is in progress with 0 days: it does not break the streak.
    expect(s.current).toBe(3);
    expect(s.longest).toBe(3);
    expect(s.currentPeriod).toMatchObject({ start: "2026-11-16", activeDays: 0, inProgress: true, met: false });
  });

  it("resets after a finished week below target", () => {
    const active = [...weekDays("2026-10-26", 5), ...weekDays("2026-11-02", 1), ...weekDays("2026-11-09", 3)];
    const s = computePeriodStreak(active, "2026-11-15", "week", 3);
    // 11-09 week is the current one (Sunday 11-15) and already met.
    expect(s.current).toBe(1);
    expect(s.longest).toBe(1);
  });

  it("handles monthly streaks across a year boundary", () => {
    const days = (month: string, n: number) => Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
    const active = [...days("2025-11", 12), ...days("2025-12", 15), ...days("2026-01", 12)];
    const s = computePeriodStreak(active, "2026-01-20", "month", 12);
    expect(s.periods.map((p) => p.start)).toEqual(["2025-11-01", "2025-12-01", "2026-01-01"]);
    expect(s.current).toBe(3);
  });

  it("ignores future and duplicate dates", () => {
    const s = computePeriodStreak(["2026-11-02", "2026-11-02", "2026-11-03", "2026-12-01"], "2026-11-04", "week", 2);
    expect(s.currentPeriod.activeDays).toBe(2);
    expect(s.current).toBe(1);
  });

  it("monthStartOf", () => {
    expect(monthStartOf("2026-02-28")).toBe("2026-02-01");
  });
});

describe("findActiveRuns", () => {
  const day = (date: string, active: boolean, shield = false) => ({ date, active, shield });

  it("splits on inactive days and bridges shield days", () => {
    const runs = findActiveRuns(
      [
        day("2026-11-01", true),
        day("2026-11-02", true),
        day("2026-11-03", false, true),
        day("2026-11-04", true),
        day("2026-11-05", false),
        day("2026-11-06", true),
      ],
      (d) => d.active,
      (d) => d.shield,
    );
    expect(runs).toEqual([
      { start: "2026-11-01", end: "2026-11-04", length: 3 },
      { start: "2026-11-06", end: "2026-11-06", length: 1 },
    ]);
  });

  it("breaks runs on missing dates", () => {
    const runs = findActiveRuns([day("2026-11-01", true), day("2026-11-03", true)], (d) => d.active);
    expect(runs).toHaveLength(2);
  });
});
