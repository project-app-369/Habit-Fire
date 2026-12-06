import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDbClient, type Db } from "../client.js";
import { runMigrations } from "../migrate.js";
import { registerUser } from "./auth.js";
import { createHabit } from "./crud.js";
import { getHabitHistory } from "./history.js";
import { recordCompletion } from "./completions.js";
import { setHabitDay } from "./habitDay.js";
import { getTodayState } from "./state.js";
import { ServiceError } from "./errors.js";
import { habits } from "../schema.js";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire_test";
let db: Db;

// Friday 2026-11-27 10:00 in Asia/Saigon (03:00 UTC). The habits are made a week earlier.
const T0 = new Date("2026-11-27T03:00:00.000Z");
const daysLater = (d: number) => new Date(T0.getTime() + d * 86_400_000);
const WEEK_AGO = daysLater(-7);

async function newUser() {
  const email = `d${randomUUID().slice(0, 8)}@test.dev`;
  return (await registerUser(db, { email, password: "correct-horse", displayName: "Editor", timezone: "Asia/Saigon" }, WEEK_AGO)).user.id;
}

async function habit(userId: string, input: Partial<Parameters<typeof createHabit>[2]> = {}) {
  const row = await createHabit(db, userId, { title: "Read", frequencyRule: "daily", trackingType: "binary", targetValue: 1, effort: "easy", traits: ["intellect"], timeBucket: "anytime", ...input });
  const [dated] = await db.update(habits).set({ createdAt: WEEK_AGO }).where(eq(habits.id, row.id)).returning();
  return dated!;
}

const xpOf = async (userId: string) => (await getTodayState(db, userId, T0)).profile.totalXp;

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

describe("editing past habit days", () => {
  it("back-fills a past day once, takes it back exactly, and never pays twice", async () => {
    const userId = await newUser();
    const h = await habit(userId);
    const start = await xpOf(userId);

    const a = await setHabitDay(db, userId, h.id, "2026-11-25", { done: true }, T0);
    expect(a.done).toBe(true);
    expect(a.xp).toBeGreaterThan(0);
    const again = await setHabitDay(db, userId, h.id, "2026-11-25", { done: true }, T0);
    expect(again.xp).toBe(0);
    // Badges unlocked by the first fill (First step) pay their XP once and keep it, like their coins.
    const badgeXp = (await xpOf(userId)) - start - a.xp;
    expect(badgeXp).toBeGreaterThanOrEqual(0);

    for (let i = 0; i < 3; i++) {
      await setHabitDay(db, userId, h.id, "2026-11-25", { done: false }, T0);
      await setHabitDay(db, userId, h.id, "2026-11-25", { done: true }, T0);
    }
    expect(await xpOf(userId)).toBe(start + a.xp + badgeXp);
    const off = await setHabitDay(db, userId, h.id, "2026-11-25", { done: false }, T0);
    expect(off.xp).toBe(-a.xp);
    expect(await xpOf(userId)).toBe(start + badgeXp);
    expect((await getHabitHistory(db, userId, 2026, T0)).habits.find((x) => x.id === h.id)?.done).toEqual([]);
  });

  it("refuses future days and days before the habit existed", async () => {
    const userId = await newUser();
    const h = await habit(userId);
    await expect(setHabitDay(db, userId, h.id, "2026-11-28", { done: true }, T0)).rejects.toBeInstanceOf(ServiceError);
    await expect(setHabitDay(db, userId, h.id, "2026-11-01", { done: true }, T0)).rejects.toMatchObject({ code: "bad_request" });
  });

  it("recomputes the habit streak and the daily streak", async () => {
    const userId = await newUser();
    const h = await habit(userId);
    await recordCompletion(db, userId, { entityType: "habit", entityId: h.id, idempotencyKey: randomUUID(), isMinimum: false }, T0);
    expect((await db.query.habits.findFirst({ where: eq(habits.id, h.id) }))!.currentHabitStreak).toBe(1);

    await setHabitDay(db, userId, h.id, "2026-11-26", { done: true }, T0);
    const r = await setHabitDay(db, userId, h.id, "2026-11-25", { done: true }, T0);
    expect(r.streak).toBe(3);
    let state = await getTodayState(db, userId, T0);
    expect(state.profile.currentStreak).toBe(2);

    const gap = await setHabitDay(db, userId, h.id, "2026-11-26", { done: false }, T0);
    expect(gap.streak).toBe(1);
    state = await getTodayState(db, userId, T0);
    expect(state.profile.currentStreak).toBe(0);
  });

  it("sets a past counter value; the day counts once it reaches the target", async () => {
    const userId = await newUser();
    const h = await habit(userId, { title: "Water", trackingType: "counter", targetValue: 8, unit: "glasses" });
    const a = await setHabitDay(db, userId, h.id, "2026-11-24", { value: 5 }, T0);
    expect(a).toMatchObject({ value: 5, done: false, xp: 0 });
    const b = await setHabitDay(db, userId, h.id, "2026-11-24", { value: 9 }, T0);
    expect(b.done).toBe(true);
    expect(b.xp).toBeGreaterThan(0);
    const c = await setHabitDay(db, userId, h.id, "2026-11-24", { value: 10 }, T0);
    expect(c.xp).toBe(0);
    const hist = (await getHabitHistory(db, userId, 2026, T0)).habits.find((x) => x.id === h.id)!;
    expect(hist.values["2026-11-24"]).toBe(10);
    expect(hist.done).toEqual(["2026-11-24"]);
    const d = await setHabitDay(db, userId, h.id, "2026-11-24", { done: false }, T0);
    expect(d).toMatchObject({ value: 7, done: false, xp: -b.xp });
  });

  it("edits today through the normal paths", async () => {
    const userId = await newUser();
    const h = await habit(userId, { title: "Focus", trackingType: "pomodoro", targetValue: 2, pomodoroMinutes: 25 });
    const a = await setHabitDay(db, userId, h.id, "2026-11-27", { value: 2 }, T0);
    expect(a.done).toBe(true);
    expect(a.xp).toBeGreaterThan(0);
    const b = await setHabitDay(db, userId, h.id, "2026-11-27", { value: 1 }, T0);
    expect(b.done).toBe(false);
    expect((await getTodayState(db, userId, T0)).queue.find((q) => q.id === h.id)?.done).toBe(false);
  });
});
