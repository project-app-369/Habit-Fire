import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDbClient, type Db } from "../client.js";
import { runMigrations } from "../migrate.js";
import { registerUser } from "./auth.js";
import { createHabit } from "./crud.js";
import { recordCompletion, undoCompletion } from "./completions.js";
import { getProfile, getTodayState } from "./state.js";
import { completeChapter, createChapter } from "./journey.js";
import { habits, playerProfiles } from "../schema.js";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire_test";
let db: Db;
const day = (iso: string) => new Date(`${iso}T03:00:00.000Z`); // 10:00 in Asia/Saigon
const addDay = (iso: string, n: number) => new Date(day(iso).getTime() + n * 86_400_000).toISOString().slice(0, 10);

async function userWithHabit(createdOn: string) {
  const res = await registerUser(db, { email: `x${randomUUID().slice(0, 8)}@test.dev`, password: "correct-horse", displayName: "X", timezone: "Asia/Saigon" }, day(createdOn));
  const row = await createHabit(db, res.user.id, { title: "Read", icon: null, frequencyRule: "daily", trackingType: "binary", targetValue: 1, minimumValue: null, effort: "medium", traits: ["intellect"], timeBucket: "anytime" });
  await db.update(habits).set({ createdAt: day(createdOn) }).where(eq(habits.id, row.id));
  return { userId: res.user.id, habitId: row.id };
}

const complete = (userId: string, habitId: string, iso: string) =>
  recordCompletion(db, userId, { entityType: "habit", entityId: habitId, idempotencyKey: randomUUID(), isMinimum: false }, day(iso));

async function doDays(userId: string, habitId: string, from: string, count: number) {
  for (let i = 0; i < count; i++) await complete(userId, habitId, addDay(from, i));
}

beforeAll(async () => {
  db = createDbClient(url, { max: 5 });
  await db.execute(sql`create schema if not exists public`);
  await runMigrations(db);
});

afterAll(async () => {
  await db.$close();
});

describe("streak boosts", () => {
  it("pays x1.5 XP for the one day after a 7-day streak", async () => {
    const { userId, habitId } = await userWithHabit("2026-11-01");
    await doDays(userId, habitId, "2026-11-01", 7); // Nov 1..7 -> streak 7 once Nov 7 is settled
    const boosted = await complete(userId, habitId, "2026-11-08");
    expect(boosted.streakBoost).toEqual({ kind: "week", multiplier: 1.5, days: 7 });
    // medium = 25 XP, a complete day x1.5, week boost x1.5
    expect(boosted.xpAwarded).toBe(56);
    expect((await getTodayState(db, userId, day("2026-11-08"))).xpBoost).toMatchObject({ kind: "week" });

    const next = await complete(userId, habitId, "2026-11-09");
    expect(next.streakBoost).toBeNull();
    expect(next.xpAwarded).toBe(38);
  });

  it("takes back exactly the boosted XP on undo", async () => {
    const { userId, habitId } = await userWithHabit("2026-11-01");
    await doDays(userId, habitId, "2026-11-01", 7);
    const before = (await getProfile(db, userId, day("2026-11-08"))).profile.totalXp;
    const c = await complete(userId, habitId, "2026-11-08");
    await undoCompletion(db, userId, "habit", habitId, day("2026-11-08"));
    const after = (await getProfile(db, userId, day("2026-11-08"))).profile.totalXp;
    expect(c.xpAwarded).toBe(56);
    // Badge and quest rewards earned on the way are kept (like their coins); only the completion's own XP goes back.
    const kept = c.badgesUnlocked.reduce((s, b) => s + b.rewardXp, 0) + c.questsCompleted.reduce((s, q) => s + q.rewardXp, 0);
    expect(c.badgesUnlocked.map((b) => b.key)).toContain("streak_7");
    expect(after - before).toBe(kept);
  });

  it("pays x2 XP on the first 3 days after a month without a broken day", async () => {
    const { userId, habitId } = await userWithHabit("2026-10-25");
    await doDays(userId, habitId, "2026-10-25", 37); // Oct 25 .. Nov 30
    const first = await complete(userId, habitId, "2026-12-01");
    expect(first.streakBoost).toEqual({ kind: "month", multiplier: 2, days: 30 });
    expect(first.xpAwarded).toBe(75); // 25 x 1.5 (complete day) x 2
    expect((await complete(userId, habitId, "2026-12-03")).streakBoost?.kind).toBe("month");
    expect((await complete(userId, habitId, "2026-12-04")).streakBoost).toBeNull();
  });

  it("gives no month boost when the month had a gap", async () => {
    const { userId, habitId } = await userWithHabit("2026-10-25");
    await doDays(userId, habitId, "2026-10-25", 14); // up to Nov 7
    await doDays(userId, habitId, "2026-11-12", 19); // gap Nov 8..11, then Nov 12 .. Nov 30
    const first = await complete(userId, habitId, "2026-12-01");
    expect(first.streakBoost).toBeNull();
  });
});

describe("chapter rewards", () => {
  it("reports the goal of a criteria chapter only when its criteria are met", async () => {
    const { userId, habitId } = await userWithHabit("2026-11-01");
    const ch = await createChapter(
      db,
      userId,
      {
        title: "Start",
        identity: "",
        why: "",
        focusTraits: [],
        goalKind: "criteria",
        goalTrait: null,
        goalTarget: 1,
        dueOn: null,
        criteria: [
          { id: "a", kind: "active_days", target: 2 },
          { id: "b", kind: "free", target: 1, label: "Tell a friend" },
        ],
      },
      day("2026-11-01"),
    );
    // More completions than criteria must not count as "goal reached" (the old behaviour compared completions to the criteria count).
    expect((await complete(userId, habitId, "2026-11-01")).chapterGoalReached).toBeNull();
    expect((await complete(userId, habitId, "2026-11-02")).chapterGoalReached).toBeNull();
    await expect(completeChapter(db, userId, ch.id, { wentWell: "", hard: "", carryOver: "" }, day("2026-11-02"))).rejects.toMatchObject({ code: "bad_request" });
  });

  it("pays XP for finishing a chapter, plus the XP of the badges it unlocks", async () => {
    const { userId, habitId } = await userWithHabit("2026-11-01");
    const ch = await createChapter(db, userId, { title: "One day", identity: "", why: "", focusTraits: [], goalKind: "completions", goalTrait: null, goalTarget: 1, dueOn: null }, day("2026-11-01"));
    const c = await complete(userId, habitId, "2026-11-01");
    expect(c.chapterGoalReached).toMatchObject({ title: "One day" });
    const before = (await getProfile(db, userId, day("2026-11-01"))).profile.totalXp;
    const done = await completeChapter(db, userId, ch.id, { wentWell: "a", hard: "b", carryOver: "c" }, day("2026-11-01"));
    const after = (await getProfile(db, userId, day("2026-11-01"))).profile.totalXp;
    expect(done.xp).toBe(300);
    const badgeXp = done.badgesUnlocked.reduce((s, b) => s + b.rewardXp, 0);
    expect(done.badgesUnlocked.map((b) => b.key)).toContain("chapter_1");
    expect(after - before).toBe(300 + badgeXp);
    const [p] = await db.select().from(playerProfiles).where(eq(playerProfiles.userId, userId));
    expect(p!.totalXp).toBe(after);
  });
});
