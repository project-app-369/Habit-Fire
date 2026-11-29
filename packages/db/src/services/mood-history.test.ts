import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { HABIT_COLORS } from "@habit-fire/core";
import { createDbClient, type Db } from "../client.js";
import { runMigrations } from "../migrate.js";
import { registerUser } from "./auth.js";
import { createHabit } from "./crud.js";
import { recordCompletion } from "./completions.js";
import { getHabitHistory } from "./history.js";
import { getTodayMood, setMood } from "./mood.js";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire_test";
let db: Db;

// Friday 2026-11-27 10:00 in Asia/Saigon (03:00 UTC).
const T0 = new Date("2026-11-27T03:00:00.000Z");
const daysLater = (d: number) => new Date(T0.getTime() + d * 86_400_000);

async function newUser() {
  const email = `m${randomUUID().slice(0, 8)}@test.dev`;
  return (await registerUser(db, { email, password: "correct-horse", displayName: "Mood", timezone: "Asia/Saigon" }, T0)).user.id;
}

const habit = { frequencyRule: "daily", trackingType: "binary" as const, targetValue: 1, effort: "easy" as const, traits: [], timeBucket: "anytime" as const };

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

describe("mood check-ins", () => {
  it("keeps one mood per day; the last tap wins", async () => {
    const userId = await newUser();
    expect((await getTodayMood(db, userId, T0)).mood).toBeNull();
    await setMood(db, userId, 2, T0);
    await setMood(db, userId, 6, T0);
    expect(await getTodayMood(db, userId, T0)).toEqual({ date: "2026-11-27", mood: 6 });
    expect((await getTodayMood(db, userId, daysLater(1))).mood).toBeNull();
  });
});

describe("habit colours and history", () => {
  it("gives new habits the next palette colour unless one is picked", async () => {
    const userId = await newUser();
    const a = await createHabit(db, userId, { ...habit, title: "A" });
    const b = await createHabit(db, userId, { ...habit, title: "B" });
    const c = await createHabit(db, userId, { ...habit, title: "C", color: "#123456" });
    expect([a.color, b.color, c.color]).toEqual([HABIT_COLORS[0], HABIT_COLORS[1], "#123456"]);
  });

  it("returns a year of done dates per habit and the moods", async () => {
    const userId = await newUser();
    const h = await createHabit(db, userId, { ...habit, title: "Read" });
    for (const d of [0, 1]) {
      await recordCompletion(db, userId, { entityType: "habit", entityId: h.id, idempotencyKey: randomUUID(), isMinimum: false }, daysLater(d));
    }
    await setMood(db, userId, 5, T0);
    const year = await getHabitHistory(db, userId, 2026, daysLater(1));
    expect(year.today).toBe("2026-11-28");
    expect(year.habits).toHaveLength(1);
    expect(year.habits[0]).toMatchObject({ id: h.id, done: ["2026-11-27", "2026-11-28"] });
    expect(year.moods).toEqual([{ date: "2026-11-27", mood: 5 }]);
    expect((await getHabitHistory(db, userId, 2025, daysLater(1))).habits[0]!.done).toEqual([]);
  });
});
