import { describe, expect, it } from "vitest";
import { dailyReflectionSchema } from "./reflection.js";
describe("daily reflection input", () => {
  it("requires a valid emotion and an explicit satisfaction choice", () => {
    for (const input of [
      { mood: 0, satisfied: true },
      { mood: 8, satisfied: false },
      { mood: 3.5, satisfied: true },
      { mood: 4 },
      { mood: 5, satisfied: "yes" },
    ])
      expect(dailyReflectionSchema.safeParse(input).success).toBe(false);
    expect(
      dailyReflectionSchema.parse({
        mood: 1,
        satisfied: false,
        note: "  Chưa ổn hôm nay  ",
      }),
    ).toEqual({ mood: 1, satisfied: false, note: "Chưa ổn hôm nay" });
  });
  it("bounds notes and ignores client-supplied outcome evidence", () => {
    expect(
      dailyReflectionSchema.safeParse({
        mood: 4,
        satisfied: true,
        note: "x".repeat(1001),
      }).success,
    ).toBe(false);
    expect(
      dailyReflectionSchema.parse({
        mood: 7,
        satisfied: true,
        outcome: { tasksDone: 100 },
      }),
    ).toEqual({ mood: 7, satisfied: true, note: "" });
  });
});
