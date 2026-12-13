import { describe, expect, it } from "vitest";
import { coldLevel, coldStone, taskCold, type ColdTaskInput } from "./procrastination.js";

const TODAY = "2026-12-13";
const task = (over: Partial<ColdTaskInput> = {}): ColdTaskInput => ({
  id: "t",
  title: "Task",
  priority: 0,
  dueDay: null,
  touchedDay: TODAY,
  postponedCount: 0,
  ...over,
});

describe("taskCold", () => {
  it("is zero for a fresh task and one due later", () => {
    expect(taskCold(task(), TODAY).cold).toBe(0);
    expect(taskCold(task({ dueDay: "2026-12-20" }), TODAY).cold).toBe(0);
    expect(taskCold(task({ dueDay: TODAY }), TODAY).overdueDays).toBe(0);
  });

  it("cools by overdue days up to a cap", () => {
    expect(taskCold(task({ dueDay: "2026-12-10" }), TODAY)).toMatchObject({ overdueDays: 3, cold: 18 });
    expect(taskCold(task({ dueDay: "2026-01-01" }), TODAY).cold).toBe(60);
  });

  it("counts postponing and idle days (after a grace period)", () => {
    expect(taskCold(task({ postponedCount: 2 }), TODAY).cold).toBe(16);
    expect(taskCold(task({ postponedCount: 9 }), TODAY).cold).toBe(25);
    expect(taskCold(task({ touchedDay: "2026-12-11" }), TODAY).cold).toBe(0);
    expect(taskCold(task({ touchedDay: "2026-12-03" }), TODAY)).toMatchObject({ idleDays: 10, cold: 18 });
  });

  it("weighs high priority heavier and never passes 100", () => {
    const base = task({ dueDay: "2026-12-10" });
    expect(taskCold({ ...base, priority: 3 }, TODAY).cold).toBeGreaterThan(taskCold(base, TODAY).cold);
    const worst = task({ dueDay: "2026-01-01", postponedCount: 20, touchedDay: "2026-01-01", priority: 3 });
    expect(taskCold(worst, TODAY).cold).toBe(100);
  });
});

describe("coldStone", () => {
  it("is 0 and warm with nothing open or nothing late", () => {
    expect(coldStone([], TODAY)).toMatchObject({ score: 0, level: "warm", overdue: 0, postponed: 0, coldest: [] });
    expect(coldStone([task(), task({ id: "b", dueDay: "2026-12-14" })], TODAY).score).toBe(0);
  });

  it("grows with more cold tasks but stays within 0-100", () => {
    const late = (id: string) => task({ id, dueDay: "2026-12-03" }); // 10 days late → 60
    const one = coldStone([late("a")], TODAY).score;
    const three = coldStone([late("a"), late("b"), late("c")], TODAY).score;
    const many = coldStone(Array.from({ length: 30 }, (_, i) => late(`t${i}`)), TODAY).score;
    expect(one).toBe(36);
    expect(three).toBeGreaterThan(one);
    expect(many).toBeLessThanOrEqual(100);
    expect(many).toBeGreaterThan(three);
  });

  it("lists the coldest first and counts overdue and postponed tasks", () => {
    const r = coldStone(
      [
        task({ id: "a", dueDay: "2026-12-12" }),
        task({ id: "b", dueDay: "2026-12-01", postponedCount: 2 }),
        task({ id: "c", postponedCount: 1 }),
        task({ id: "d" }),
      ],
      TODAY,
      2,
    );
    expect(r.coldest.map((t) => t.id)).toEqual(["b", "c"]);
    expect(r.overdue).toBe(2);
    expect(r.postponed).toBe(2);
  });
});

describe("coldLevel", () => {
  it("maps scores to four levels", () => {
    expect([0, 19, 20, 44, 45, 69, 70, 100].map(coldLevel)).toEqual(["warm", "warm", "cool", "cool", "cold", "cold", "frozen", "frozen"]);
  });
});
