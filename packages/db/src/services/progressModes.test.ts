import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDbClient, type Db } from "../client.js";
import { runMigrations } from "../migrate.js";
import { registerUser } from "./auth.js";
import { createHabit, listHabits, updateHabit } from "./crud.js";
import { recordHabitProgress } from "./completions.js";
import { logFocusSession } from "./focus.js";
import { getHabitHistory } from "./history.js";
import { habitDayProgress, habits } from "../schema.js";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire_test";
let db: Db;

// Friday 2026-11-27 10:00 in Asia/Saigon (03:00 UTC).
const T0 = new Date("2026-11-27T03:00:00.000Z");

async function newUser() {
  const email = `m${randomUUID().slice(0, 8)}@test.dev`;
  return (await registerUser(db, { email, password: "correct-horse", displayName: "Modes", timezone: "Asia/Saigon" }, T0)).user.id;
}

const todayValue = async (userId: string, id: string) => (await listHabits(db, userId, { now: T0 })).find((h) => h.id === id)!.todayValue;

beforeAll(async () => {
  db = createDbClient(url, { max: 5 });
  await db.execute(sql`drop schema if exists public cascade`);
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await db.execute(sql`create schema public`);
  await runMigrations(db);
});

afterAll(async () => {
  await db.$close();
});

describe("counter count and pomodoros are separate", () => {
  it("switching a habit between Counter and Pomodoro never mixes the two numbers or targets", async () => {
    const userId = await newUser();
    const h = await createHabit(db, userId, {
      title: "Water",
      frequencyRule: "daily",
      trackingType: "counter",
      targetValue: 8,
      unit: "glasses",
      effort: "easy",
      traits: ["healthy"],
      timeBucket: "anytime",
    });
    expect(h.counterTarget).toBe(8);

    await recordHabitProgress(db, userId, h.id, 5, T0);
    expect(await todayValue(userId, h.id)).toBe(5);

    // To Pomodoro: today's 5 glasses are not 5 pomodoros.
    const p = await updateHabit(db, userId, h.id, { trackingType: "pomodoro", targetValue: 3 });
    expect(p.counterTarget).toBe(8);
    expect(p.estimatedPomodoros).toBe(3);
    expect(await todayValue(userId, h.id)).toBe(0);

    const r = await recordHabitProgress(db, userId, h.id, 1, T0);
    expect(r.value).toBe(1);
    await logFocusSession(db, userId, { entityType: "habit", entityId: h.id, plannedSec: 1500, durationSec: 1500, completed: true }, T0);
    expect(await todayValue(userId, h.id)).toBe(2);

    // Back to Counter with its own target: the glasses are still 5, the pomodoros untouched.
    await updateHabit(db, userId, h.id, { trackingType: "counter", targetValue: p.counterTarget });
    expect(await todayValue(userId, h.id)).toBe(5);
    const [row] = await db.select().from(habitDayProgress).where(eq(habitDayProgress.habitId, h.id));
    expect(row).toMatchObject({ value: 5, pomodoros: 2 });

    // The history shows the number of the current mode.
    const hist = await getHabitHistory(db, userId, 2026, T0);
    expect(hist.habits.find((x) => x.id === h.id)!.values).toEqual({ "2026-11-27": 5 });
  });

  it("keeps a raised target as that mode's own target", async () => {
    const userId = await newUser();
    const h = await createHabit(db, userId, { title: "Focus", frequencyRule: "daily", trackingType: "pomodoro", targetValue: 4, effort: "easy", traits: ["career"], timeBucket: "anytime" });
    expect(h.estimatedPomodoros).toBe(4);
    const up = await updateHabit(db, userId, h.id, { targetValue: 6 });
    expect(up.estimatedPomodoros).toBe(6);
    expect(up.counterTarget).toBe(1);
    const [stored] = await db.select().from(habits).where(eq(habits.id, h.id));
    expect(stored!.targetValue).toBe(6);
  });
});
