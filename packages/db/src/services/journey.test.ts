import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDbClient, type Db } from "../client.js";
import { runMigrations } from "../migrate.js";
import { registerUser } from "./auth.js";
import { createHabit } from "./crud.js";
import { recordCompletion } from "./completions.js";
import { getTodayState } from "./state.js";
import { getTraitOverview } from "./traits.js";
import {
  acceptLevelUp,
  completeChapter,
  createChapter,
  createInspiration,
  dismissReason,
  getJourney,
  scheduleComeback,
  updateChapter,
} from "./journey.js";
import { chapters, habits, tasks } from "../schema.js";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire_test";
let db: Db;
const T0 = new Date("2026-11-27T03:00:00.000Z");
const daysLater = (d: number) => new Date(T0.getTime() + d * 86_400_000);
const START = daysLater(-40);

async function newUser() {
  const res = await registerUser(db, { email: `j${randomUUID().slice(0, 8)}@test.dev`, password: "correct-horse", displayName: "J", timezone: "Asia/Saigon" }, START);
  return res.user.id;
}

async function habitAt(userId: string, input: Partial<Parameters<typeof createHabit>[2]> = {}, at = START) {
  const row = await createHabit(db, userId, {
    title: "Read",
    icon: null,
    frequencyRule: "daily",
    trackingType: "binary",
    targetValue: 1,
    minimumValue: null,
    effort: "medium",
    traits: ["knowledge"],
    timeBucket: "anytime",
    ...input,
  });
  const [dated] = await db.update(habits).set({ createdAt: at }).where(eq(habits.id, row.id)).returning();
  return dated!;
}

const complete = (userId: string, habitId: string, now: Date) =>
  recordCompletion(db, userId, { entityType: "habit", entityId: habitId, idempotencyKey: randomUUID(), isMinimum: false }, now);

beforeAll(async () => {
  db = createDbClient(url, { max: 5 });
  // services.test.ts owns schema setup when run together; migrate defensively for standalone runs.
  await db.execute(sql`create schema if not exists public`);
  await runMigrations(db);
});

afterAll(async () => {
  await db.$close();
});

describe("growth loop", () => {
  it("starts at Aspiration, then Inspiration once a chapter exists, then Motivation", async () => {
    const userId = await newUser();
    await habitAt(userId);
    expect((await getTodayState(db, userId, T0)).loop.stage).toBe("aspiration");
    await createChapter(db, userId, { title: "Reader", identity: "someone who reads daily", why: "", focusTraits: ["knowledge"], goalKind: "completions", goalTrait: null, goalTarget: 2, dueOn: null }, T0);
    expect((await getTodayState(db, userId, T0)).loop.stage).toBe("inspiration");
    await createInspiration(db, userId, { kind: "quote", text: "Small steps, every day.", author: null, imageUrl: null, traits: [] });
    const today = await getTodayState(db, userId, T0);
    expect(today.loop.milestone).toMatchObject({ stage: "discipline", value: 0, target: 7 });
    expect(today.loop.stage).toBe("motivation");
    expect(today.loop.nextStep).not.toBeNull();
    expect(today.loop.inspiration?.text).toBe("Small steps, every day.");
    await expect(
      createChapter(db, userId, { title: "Again", identity: "", why: "", focusTraits: ["focus"], goalKind: "completions", goalTrait: null, goalTarget: 2, dueOn: null }, T0),
    ).rejects.toMatchObject({ code: "conflict" });
  });

  it("only moves forward: a slip offers a comeback but keeps the stage", async () => {
    const userId = await newUser();
    const h = await habitAt(userId, { minimumValue: null });
    await createInspiration(db, userId, { kind: "quote", text: "Keep going.", author: null, imageUrl: null, traits: [] });
    await createChapter(db, userId, { title: "Steady", identity: "", why: "", focusTraits: [], goalKind: "completions", goalTrait: null, goalTarget: 99, dueOn: null }, daysLater(-14));
    for (let d = -14; d < -6; d++) await complete(userId, h.id, daysLater(d));
    const state = await getTodayState(db, userId, T0);
    expect(state.loop.stage).toBe("discipline");
    expect(state.loop.comebackNow).toBe(true);
    expect(state.loop.milestone).toMatchObject({ stage: "persistence", value: 8, target: 21 });
  });

  it("reaches a chapter goal, pays coins and a badge on review", async () => {
    const userId = await newUser();
    const h1 = await habitAt(userId);
    const h2 = await habitAt(userId, { title: "Course" });
    const ch = await createChapter(db, userId, { title: "Learner", identity: "", why: "Grow", focusTraits: ["knowledge"], goalKind: "completions", goalTrait: null, goalTarget: 2, dueOn: null }, T0);
    await expect(completeChapter(db, userId, ch.id, { wentWell: "", hard: "", carryOver: "" }, T0)).rejects.toMatchObject({ code: "bad_request" });
    expect((await complete(userId, h1.id, T0)).chapterGoalReached).toBeNull();
    expect((await complete(userId, h2.id, T0)).chapterGoalReached).toMatchObject({ title: "Learner" });
    expect((await getTodayState(db, userId, T0)).loop.stage).toBe("achievement");
    const done = await completeChapter(db, userId, ch.id, { wentWell: "Daily reading", hard: "Weekends", carryOver: "Morning slot" }, T0);
    expect(done.coins).toBe(150);
    expect(done.badgesUnlocked.map((b) => b.key)).toContain("chapter_1");
    const journey = await getJourney(db, userId, T0);
    expect(journey.chapter).toBeNull();
    expect(journey.pastChapters[0]?.review?.wentWell).toBe("Daily reading");
  });

  it("detects a slip and counts the comeback once", async () => {
    const userId = await newUser();
    const h = await habitAt(userId, { minimumValue: null });
    await complete(userId, h.id, daysLater(-5));
    const state = await getTodayState(db, userId, T0);
    expect(state.loop.slip.slipped).toBe(true);
    expect(state.loop.slip.habits[0]?.id).toBe(h.id);
    expect(state.loop.comebackNow).toBe(true);
    const res = await complete(userId, h.id, T0);
    expect(res.comeback).toMatchObject({ daysAway: 5, count: 1 });
    expect(res.badgesUnlocked.map((b) => b.key)).toContain("comeback_1");
    const after = await getTodayState(db, userId, T0);
    expect(after.loop.slip.slipped).toBe(false);
    expect(after.loop.comebackToday).toBe(true);
    expect(after.loop.comebackNow).toBe(false);

    const planned = await scheduleComeback(db, userId, h.id, 2, T0);
    expect(planned.status).toBe("scheduled");
    const [row] = await db.select().from(tasks).where(eq(tasks.id, planned.id));
    expect(row?.title).toContain("Return to Read");
  });

  it("suggests a level-up after a steady three weeks and applies it once", async () => {
    const userId = await newUser();
    const h = await habitAt(userId, { trackingType: "counter", targetValue: 20, traits: ["fitness"] });
    for (let d = -21; d < 0; d++) await complete(userId, h.id, daysLater(d));
    const state = await getTodayState(db, userId, T0);
    const s = state.loop.accelerations.find((a) => a.habitId === h.id);
    expect(s).toMatchObject({ kind: "target", from: 20, to: 25 });
    const updated = await acceptLevelUp(db, userId, h.id, T0);
    expect(updated.targetValue).toBe(25);
    expect((await getTodayState(db, userId, T0)).loop.accelerations).toHaveLength(0);
    await expect(acceptLevelUp(db, userId, h.id, T0)).rejects.toMatchObject({ code: "bad_request" });
  });

  it("shows evidence of action per trait", async () => {
    const userId = await newUser();
    const h = await habitAt(userId, { title: "Run", traits: ["fitness"] });
    await complete(userId, h.id, daysLater(-20));
    await complete(userId, h.id, daysLater(-2));
    await complete(userId, h.id, T0);
    const overview = await getTraitOverview(db, userId, T0);
    const fitness = overview.traits.find((t) => t.key === "fitness")!;
    expect(fitness.evidence.activeDays).toBe(3);
    expect(fitness.evidence.returns).toBe(1);
    expect(fitness.evidence.recent[0]?.title).toBe("Run");
  });
});

describe("chapter plan", () => {
  it("measures a prefilled chapter, keeps met criteria and closes it on review", async () => {
    const userId = await newUser();
    const ch = await createChapter(
      db,
      userId,
      {
        title: "Foundation",
        selfNow: "Busy",
        want: "Calm",
        identity: "someone steady",
        why: "",
        focusTraits: [],
        goalKind: "criteria",
        goalTrait: null,
        goalTarget: 3,
        dueOn: null,
        templateKey: "foundation",
        lengthDays: 7,
        criteria: [
          { id: "c1", kind: "setup", target: 4 },
          { id: "c2", kind: "habits", target: 1 },
          { id: "c3", kind: "active_days", target: 2 },
        ],
      },
      T0,
    );
    expect(ch.number).toBe(1);
    expect(ch.dueOn).toBe("2026-12-03");
    expect(ch.criteria.map((c) => c.metOn ?? null)).toEqual([null, null, null]);
    const h = await habitAt(userId, {}, T0);
    await complete(userId, h.id, T0);
    await complete(userId, h.id, daysLater(1));
    let journey = await getJourney(db, userId, daysLater(1));
    expect(journey.chapter?.criteria.map((c) => Boolean(c.metOn))).toEqual([false, true, true]);
    expect(journey.stage).not.toBe("achievement");
    await updateChapter(db, userId, ch.id, { why: "Finish what I start" }, daysLater(1));
    journey = await getJourney(db, userId, daysLater(1));
    expect(journey.chapter?.progress.met).toBe(true);
    expect(journey.stage).toBe("achievement");
    // Archiving the habit drops the live count, but a met criterion stays met.
    await db.update(habits).set({ isArchived: true }).where(eq(habits.id, h.id));
    journey = await getJourney(db, userId, daysLater(2));
    expect(journey.chapter?.progress.met).toBe(true);
    await completeChapter(db, userId, ch.id, { wentWell: "", hard: "", carryOver: "" }, daysLater(2));
    const next = await getJourney(db, userId, daysLater(2));
    expect(next.plan.nextNumber).toBe(2);
    expect(next.plan.template?.key).toBe("tiny");
    expect(next.plan.previousAnswers?.why).toBe("Finish what I start");
  });

  it("shows your reason after two days away until dismissed", async () => {
    const userId = await newUser();
    await createChapter(db, userId, { title: "Mine", identity: "a runner", why: "to feel strong", focusTraits: [], goalKind: "criteria", goalTrait: null, goalTarget: 1, dueOn: null, criteria: [{ id: "f", kind: "free", target: 1, label: "Run 5k" }] }, T0);
    expect((await getTodayState(db, userId, T0)).loop.reason).toBeNull();
    expect((await getTodayState(db, userId, daysLater(1))).loop.reason).toBeNull();
    const away = await getTodayState(db, userId, daysLater(5));
    expect(away.loop.reason).toMatchObject({ daysAway: 4, level: 2, why: "to feel strong" });
    expect((await getTodayState(db, userId, daysLater(5))).loop.reason).not.toBeNull();
    await dismissReason(db, userId);
    expect((await getTodayState(db, userId, daysLater(5))).loop.reason).toBeNull();
  });

  it("refuses a prefilled template from chapter 6", async () => {
    const userId = await newUser();
    for (let i = 0; i < 5; i++) {
      await db.insert(chapters).values({ userId, title: `C${i}`, goalKind: "criteria", goalTarget: 1, status: "completed", startedOn: "2026-10-01" });
    }
    const input = { title: "Next", identity: "", why: "", focusTraits: [], goalKind: "criteria" as const, goalTrait: null, goalTarget: 1, dueOn: null, criteria: [{ id: "a", kind: "streak" as const, target: 7 }] };
    await expect(createChapter(db, userId, { ...input, templateKey: "grit" }, T0)).rejects.toMatchObject({ code: "bad_request" });
    expect((await createChapter(db, userId, input, T0)).number).toBe(6);
  });
});
