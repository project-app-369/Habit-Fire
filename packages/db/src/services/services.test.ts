import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDbClient, type Db } from "../client.js";
import { runMigrations } from "../migrate.js";
import { getUserForToken, loginUser, registerUser } from "./auth.js";
import { createHabit, createTask, updateHabit } from "./crud.js";
import { recordCompletion, recordHabitProgress, undoCompletion } from "./completions.js";
import { getProfile, getTodayState } from "./state.js";
import { getActivity } from "./activity.js";
import { equipFlameSkin, getShop, purchaseItem } from "./shop.js";
import { ServiceError } from "./errors.js";
import { habits, playerProfiles } from "../schema.js";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire_test";
let db: Db;

// A fixed clock: Friday 2026-11-27 10:00 in Asia/Saigon (03:00 UTC).
const T0 = new Date("2026-11-27T03:00:00.000Z");
const hoursLater = (h: number, from = T0) => new Date(from.getTime() + h * 3_600_000);
const daysLater = (d: number) => hoursLater(d * 24);

async function newUser(now = T0) {
  const email = `u${randomUUID().slice(0, 8)}@test.dev`;
  const res = await registerUser(db, { email, password: "correct-horse", displayName: "Tester", timezone: "Asia/Saigon" }, now);
  return { ...res, email };
}

/**
 * Creates a habit as if it were made at the fixed clock. Habits only count as due from the
 * day they were created, so a real-time createdAt after T0 would drop them from T0's queue.
 */
async function habitAtT0(userId: string, input: Parameters<typeof createHabit>[2], at = T0) {
  const row = await createHabit(db, userId, input);
  const [dated] = await db.update(habits).set({ createdAt: at }).where(eq(habits.id, row.id)).returning();
  return dated!;
}

function complete(userId: string, entityType: "habit" | "task", entityId: string, now = T0, extra: Partial<{ isStokeFallback: boolean; idempotencyKey: string }> = {}) {
  return recordCompletion(
    db,
    userId,
    { entityType, entityId, idempotencyKey: extra.idempotencyKey ?? randomUUID(), isStokeFallback: extra.isStokeFallback ?? false },
    now,
  );
}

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

describe("auth", () => {
  it("registers, logs in and resolves sessions", async () => {
    const { user, token, email } = await newUser();
    expect((await getUserForToken(db, token))?.id).toBe(user.id);
    expect(await getUserForToken(db, "bogus")).toBeNull();

    const login = await loginUser(db, { email, password: "correct-horse" });
    expect(login.user.id).toBe(user.id);
    await expect(loginUser(db, { email, password: "wrong-pass" })).rejects.toBeInstanceOf(ServiceError);
    await expect(
      registerUser(db, { email, password: "another-pass", displayName: "Dup" }),
    ).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("completion loop", () => {
  let userId: string;
  beforeEach(async () => {
    userId = (await newUser()).user.id;
  });

  it("awards XP, refuses double completion and is idempotent", async () => {
    const h1 = await habitAtT0(userId, { title: "Read", frequencyRule: "daily", trackingType: "binary", targetValue: 1, difficultyTier: "ember", attributeTag: "mind", timeBucket: "evening" });
    await habitAtT0(userId, { title: "Run", frequencyRule: "daily", trackingType: "binary", targetValue: 1, difficultyTier: "flame", attributeTag: "vitality", timeBucket: "morning" });

    const key = randomUUID();
    const first = await complete(userId, "habit", h1.id, T0, { idempotencyKey: key });
    // 1 of 2 done → ratio 0.5 → ember stage x1.1; no combo. 25 * 1.1 = 27.5 → 28
    expect(first.xpAwarded).toBe(28);
    expect(first.achievementsUnlocked.map((a) => a.key)).toContain("first_spark");

    const replay = await complete(userId, "habit", h1.id, T0, { idempotencyKey: key });
    expect(replay.duplicate).toBe(true);
    await expect(complete(userId, "habit", h1.id)).rejects.toMatchObject({ code: "conflict" });

    const state = await getTodayState(db, userId, T0);
    expect(state.queue).toHaveLength(2);
    expect(state.flame.stage).toBe("ember");
    expect(state.profile.attributeXp.mind).toBe(28);
    expect(state.queue.find((q) => q.id === h1.id)?.done).toBe(true);
  });

  it("applies combo and inferno multipliers", async () => {
    const ids = [];
    for (let i = 0; i < 3; i++) {
      ids.push((await createTask(db, userId, { title: `T${i}`, status: "today", difficultyTier: "ember", attributeTag: "craft", isMit: false })).id);
    }
    await complete(userId, "task", ids[0]!, T0);
    await complete(userId, "task", ids[1]!, hoursLater(0.1));
    const third = await complete(userId, "task", ids[2]!, hoursLater(0.2));
    // 3/3 → inferno x1.5; 2 completions in window → hot streak x1.25
    expect(third.stageMultiplier).toBe(1.5);
    expect(third.comboMultiplier).toBe(1.25);
    expect(third.xpAwarded).toBe(Math.round(25 * 1.5 * 1.25));
    expect(third.achievementsUnlocked.map((a) => a.key)).toContain("inferno_1");
  });

  it("undoes a completion and returns the task to today", async () => {
    const t = await createTask(db, userId, { title: "Ship", status: "today", difficultyTier: "flame", attributeTag: "craft", isMit: true });
    const res = await complete(userId, "task", t.id);
    const before = await getTodayState(db, userId, T0);
    await undoCompletion(db, userId, "task", t.id, T0);
    const after = await getTodayState(db, userId, T0);
    expect(after.profile.totalXp).toBe(before.profile.totalXp - res.xpAwarded - 0); // quest/achievement payouts are kept
    expect(after.queue.find((q) => q.id === t.id)?.done).toBe(false);
  });

  it("auto-completes counter habits at the target", async () => {
    const h = await habitAtT0(userId, { title: "Water", frequencyRule: "daily", trackingType: "counter", targetValue: 8, stokeValue: 4, difficultyTier: "spark", attributeTag: "vitality", timeBucket: "anytime" });
    const a = await recordHabitProgress(db, userId, h.id, 5, T0);
    expect(a.completion).toBeNull();
    const b = await recordHabitProgress(db, userId, h.id, 3, hoursLater(1));
    expect(b.value).toBe(8);
    expect(b.completion?.xpAwarded).toBeGreaterThan(0);
    const c = await recordHabitProgress(db, userId, h.id, 1, hoursLater(2));
    expect(c.completion).toBeNull();
  });

  it("gives half reward for a stoke", async () => {
    const h = await habitAtT0(userId, { title: "Deep work", frequencyRule: "daily", trackingType: "duration", targetValue: 50, stokeValue: 10, difficultyTier: "inferno", attributeTag: "focus", timeBucket: "morning" });
    const res = await complete(userId, "habit", h.id, T0, { isStokeFallback: true });
    // only item → inferno x1.5, stoke x0.5 → 100 * 1.5 * 0.5 = 75
    expect(res.xpAwarded).toBe(75);
  });
});

describe("day rollover", () => {
  it("extends streaks, burns shields and breaks streaks", async () => {
    const { user } = await newUser();
    const h = await habitAtT0(user.id, { title: "Meditate", frequencyRule: "daily", trackingType: "binary", targetValue: 1, difficultyTier: "spark", attributeTag: "mind", timeBucket: "morning" });

    await complete(user.id, "habit", h.id, T0); // day 0 done
    await complete(user.id, "habit", h.id, daysLater(1)); // day 1 done
    let state = await getTodayState(db, user.id, daysLater(2));
    expect(state.profile.currentStreak).toBe(2);
    expect(state.profile.streakShields).toBe(1);

    // day 2 missed → shield burns; day 3 missed → streak breaks
    state = await getTodayState(db, user.id, daysLater(3));
    expect(state.profile.currentStreak).toBe(2);
    expect(state.profile.streakShields).toBe(0);
    state = await getTodayState(db, user.id, daysLater(4));
    expect(state.profile.currentStreak).toBe(0);
    expect(state.profile.longestStreak).toBe(2);

    const profile = await getProfile(db, user.id, daysLater(4));
    const outcomes = profile.heatmap.slice(-5).map((d) => d.outcome);
    expect(outcomes).toEqual(["lit", "lit", "shielded", "broken", "pending"]);
  });

  it("respects the 4 AM reset in the user's timezone", async () => {
    const { user } = await newUser();
    const h = await habitAtT0(user.id, { title: "Journal", frequencyRule: "daily", trackingType: "binary", targetValue: 1, difficultyTier: "spark", attributeTag: "mind", timeBucket: "evening" });
    // 02:00 Saigon on Nov 28 still counts as Nov 27.
    const lateNight = new Date("2026-11-27T19:00:00.000Z");
    await complete(user.id, "habit", h.id, T0);
    await expect(complete(user.id, "habit", h.id, lateNight)).rejects.toMatchObject({ code: "conflict" });
    const state = await getTodayState(db, user.id, lateNight);
    expect(state.today).toBe("2026-11-27");
  });

  it("moves scheduled tasks into today and extinguishes stale ones", async () => {
    const { user } = await newUser();
    const scheduled = await createTask(db, user.id, { title: "Dentist", status: "scheduled", dueAt: daysLater(1).toISOString(), difficultyTier: "spark", attributeTag: "vitality", isMit: false });
    const stale = await createTask(db, user.id, { title: "Someday", status: "inbox", difficultyTier: "spark", attributeTag: "craft", isMit: false });
    let state = await getTodayState(db, user.id, T0);
    expect(state.queue.some((q) => q.id === scheduled.id)).toBe(false);
    state = await getTodayState(db, user.id, daysLater(1));
    expect(state.queue.some((q) => q.id === scheduled.id)).toBe(true);
    // created at real "now"; jump far ahead so it is stale
    await getTodayState(db, user.id, new Date(Date.now() + 15 * 86_400_000));
    const rows = await db.query.tasks.findFirst({ where: (t, { eq }) => eq(t.id, stale.id) });
    expect(rows?.status).toBe("extinguished");
  });
});

describe("quests", () => {
  it("generates daily quests and a weekly boss, and pays out on completion", async () => {
    const { user } = await newUser();
    const h = await habitAtT0(user.id, { title: "Stretch", frequencyRule: "daily", trackingType: "binary", targetValue: 1, difficultyTier: "spark", attributeTag: "vitality", timeBucket: "morning" });
    const state = await getTodayState(db, user.id, T0);
    expect(state.quests.filter((q) => q.questType === "daily")).toHaveLength(3);
    expect(state.quests.filter((q) => q.questType === "weekly_boss")).toHaveLength(1);
    const res = await complete(user.id, "habit", h.id, T0);
    // "complete 1 item" quest is finished by the only item
    expect(res.questsCompleted.length).toBeGreaterThanOrEqual(1);
  });
});

describe("shop", () => {
  it("buys and equips skins, enforces balance and shield cap", async () => {
    const { user } = await newUser();
    await expect(purchaseItem(db, user.id, "verdant_wisp")).rejects.toMatchObject({ code: "insufficient_funds" });
    await db.update(playerProfiles).set({ sparksBalance: 1000 }).where(sql`${playerProfiles.userId} = ${user.id}`);
    await expect(equipFlameSkin(db, user.id, "verdant_wisp")).rejects.toMatchObject({ code: "forbidden" });
    await purchaseItem(db, user.id, "verdant_wisp");
    await expect(purchaseItem(db, user.id, "verdant_wisp")).rejects.toMatchObject({ code: "conflict" });
    const shop = await equipFlameSkin(db, user.id, "verdant_wisp");
    expect(shop.activeFlameSkin).toBe("verdant_wisp");
    await purchaseItem(db, user.id, "streak_shield");
    await purchaseItem(db, user.id, "streak_shield");
    await expect(purchaseItem(db, user.id, "streak_shield")).rejects.toMatchObject({ code: "conflict" });
    const after = await getShop(db, user.id);
    expect(after.sparksBalance).toBe(1000 - 150 - 240);
    expect(after.streakShields).toBe(3);
  });

  it("keeps archived habits out of the queue", async () => {
    const { user } = await newUser();
    const h = await habitAtT0(user.id, { title: "Old", frequencyRule: "daily", trackingType: "binary", targetValue: 1, difficultyTier: "spark", attributeTag: "mind", timeBucket: "anytime" });
    await updateHabit(db, user.id, h.id, { isArchived: true });
    const state = await getTodayState(db, user.id, T0);
    expect(state.queue).toHaveLength(0);
  });

  it("keeps the icon the user picked and never sets one on its own", async () => {
    const { user } = await newUser();
    const plain = await habitAtT0(user.id, { title: "Walk", frequencyRule: "daily", trackingType: "binary", targetValue: 1, difficultyTier: "spark", attributeTag: "vitality", timeBucket: "anytime" });
    expect(plain.icon).toBeNull();
    const h = await habitAtT0(user.id, { title: "Read", icon: "📚", frequencyRule: "daily", trackingType: "binary", targetValue: 1, difficultyTier: "spark", attributeTag: "mind", timeBucket: "anytime" });
    const t = await createTask(db, user.id, { title: "Plan", icon: "🗓️", status: "today", difficultyTier: "spark", attributeTag: "craft", isMit: false });
    const state = await getTodayState(db, user.id, T0);
    expect(state.queue.find((q) => q.id === h.id)?.icon).toBe("📚");
    expect(state.queue.find((q) => q.id === t.id)?.icon).toBe("🗓️");
    expect(state.queue.find((q) => q.id === plain.id)?.icon).toBeNull();
    expect((await updateHabit(db, user.id, h.id, { icon: null })).icon).toBeNull();
  });
});

describe("activity", () => {
  it("sums focus minutes per day and computes period streaks", async () => {
    const { user } = await newUser();
    const deep = await habitAtT0(user.id, { title: "Deep work", frequencyRule: "daily", trackingType: "duration", targetValue: 50, stokeValue: 10, difficultyTier: "flame", attributeTag: "focus", timeBucket: "morning" });
    const read = await habitAtT0(user.id, { title: "Read", frequencyRule: "daily", trackingType: "binary", targetValue: 1, difficultyTier: "spark", attributeTag: "mind", timeBucket: "evening" });

    // Fri 11-27: 20 min; Sat 11-28: 55 min (auto-completes); Sun 11-29: read only.
    await recordHabitProgress(db, user.id, deep.id, 20, T0);
    await recordHabitProgress(db, user.id, deep.id, 55, daysLater(1));
    await complete(user.id, "habit", read.id, daysLater(2));

    const a = await getActivity(db, user.id, daysLater(2));
    const byDate = new Map(a.days.map((d) => [d.date, d]));
    expect(a.today).toBe("2026-11-29");
    expect(a.from <= "2025-12-01").toBe(true);
    expect(byDate.get("2026-11-27")).toMatchObject({ focusMinutes: 20, level: 2, completedCount: 0 });
    expect(byDate.get("2026-11-28")).toMatchObject({ focusMinutes: 55, level: 3, completedCount: 1 });
    expect(byDate.get("2026-11-29")).toMatchObject({ focusMinutes: 0, level: 0, habitIds: [read.id] });
    // Week of Mon 11-23 has 3 active days → meets the default weekly goal of 3.
    expect(a.streaks.weekly.current).toBe(1);
    expect(a.streaks.weekly.currentPeriod.activeDays).toBe(3);
    expect(a.totals).toMatchObject({ focusMinutes: 75, focusDays: 2, activeDays: 3 });
    expect(a.runs.at(-1)).toMatchObject({ start: "2026-11-27", end: "2026-11-29", length: 3 });
  });
});
