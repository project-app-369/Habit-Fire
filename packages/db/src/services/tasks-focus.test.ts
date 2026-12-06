import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";
import { createDbClient, type Db } from "../client.js";
import { runMigrations } from "../migrate.js";
import { registerUser } from "./auth.js";
import { createHabit, createTask, updateSettings, updateTask } from "./crud.js";
import { recordCompletion, undoCompletion } from "./completions.js";
import { getFocusSummary, logFocusSession } from "./focus.js";
import { getTodayState } from "./state.js";
import { getAppearance } from "./traits.js";
import { updateSettingsSchema } from "@habit-fire/core";
import { tasks } from "../schema.js";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire_test";
let db: Db;

// Friday 2026-11-27 10:00 in Asia/Saigon (03:00 UTC).
const T0 = new Date("2026-11-27T03:00:00.000Z");
const daysLater = (d: number) => new Date(T0.getTime() + d * 86_400_000);

async function newUser() {
  const email = `t${randomUUID().slice(0, 8)}@test.dev`;
  return (await registerUser(db, { email, password: "correct-horse", displayName: "Tasker", timezone: "Asia/Saigon" }, T0)).user.id;
}

const base = { effort: "medium" as const, traits: ["creativity"] as ("body" | "discipline" | "creativity" | "intellect")[], isMit: false };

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

describe("task planning fields", () => {
  it("stores priority, pomodoro estimate, tags and subtasks", async () => {
    const userId = await newUser();
    const t = await createTask(
      db,
      userId,
      {
        ...base,
        title: "Write report",
        status: "today",
        priority: 3,
        estimatedPomodoros: 4,
        pomodoroMinutes: 30,
        tags: ["work"],
        subtasks: [{ id: "a", title: "Outline", done: false }],
      },
      T0,
    );
    expect(t).toMatchObject({ priority: 3, estimatedPomodoros: 4, completedPomodoros: 0, pomodoroMinutes: 30, tags: ["work"] });
    expect(t.subtasks).toHaveLength(1);
  });

  it("files an inbox task by its date and re-files when the date changes", async () => {
    const userId = await newUser();
    const t = await createTask(db, userId, { ...base, title: "Call bank", status: "inbox", dueAt: daysLater(3).toISOString() }, T0);
    expect(t.status).toBe("scheduled");
    expect((await updateTask(db, userId, t.id, { dueAt: T0.toISOString() }, T0)).status).toBe("today");
    expect((await updateTask(db, userId, t.id, { dueAt: daysLater(2).toISOString() }, T0)).status).toBe("scheduled");
    expect((await updateTask(db, userId, t.id, { dueAt: null }, T0)).status).toBe("inbox");
  });
});

describe("repeating tasks", () => {
  it("schedules the next occurrence on completion and removes it on undo", async () => {
    const userId = await newUser();
    const t = await createTask(
      db,
      userId,
      {
        ...base,
        title: "Water plants",
        status: "today",
        dueAt: T0.toISOString(),
        repeatRule: "daily",
        estimatedPomodoros: 1,
        subtasks: [{ id: "x", title: "Balcony", done: true }],
      },
      T0,
    );
    await recordCompletion(db, userId, { entityType: "task", entityId: t.id, idempotencyKey: randomUUID() }, T0);

    const next = await db.query.tasks.findFirst({ where: eq(tasks.repeatFromId, t.id) });
    expect(next).toBeDefined();
    expect(next!.status).toBe("scheduled");
    expect(next!.dueAt!.toISOString()).toBe(daysLater(1).toISOString());
    expect(next!.subtasks[0]!.done).toBe(false);
    expect(next!.completedPomodoros).toBe(0);

    await undoCompletion(db, userId, "task", t.id, T0);
    expect(await db.query.tasks.findFirst({ where: eq(tasks.repeatFromId, t.id) })).toBeUndefined();
  });

  it("skips weekends for weekday repeats", async () => {
    const userId = await newUser();
    // T0 is a Friday, so the next weekday is Monday.
    const t = await createTask(db, userId, { ...base, title: "Standup", status: "today", dueAt: T0.toISOString(), repeatRule: "weekdays" }, T0);
    await recordCompletion(db, userId, { entityType: "task", entityId: t.id, idempotencyKey: randomUUID() }, T0);
    const next = await db.query.tasks.findFirst({ where: and(eq(tasks.repeatFromId, t.id), eq(tasks.userId, userId)) });
    expect(next!.dueAt!.toISOString()).toBe(daysLater(3).toISOString());
  });
});

describe("trait colours", () => {
  it("starts with the built-in colours and saves the user's own per trait", async () => {
    const userId = await newUser();
    expect((await getAppearance(db, userId, T0)).traitColors).toEqual({});
    const user = await updateSettings(db, userId, { traitColors: { body: "#f87171", mind: "#38bdf8" } });
    expect(user.traitColors).toEqual({ body: "#f87171", mind: "#38bdf8" });
    expect((await getAppearance(db, userId, T0)).traitColors).toEqual({ body: "#f87171", mind: "#38bdf8" });
    expect((await updateSettings(db, userId, { traitColors: {} })).traitColors).toEqual({});
  });

  it("only takes known traits and #rrggbb colours", () => {
    expect(updateSettingsSchema.safeParse({ traitColors: { body: "#f87171" } }).success).toBe(true);
    expect(updateSettingsSchema.safeParse({ traitColors: { wizardry: "#f87171" } }).success).toBe(false);
    expect(updateSettingsSchema.safeParse({ traitColors: { body: "red" } }).success).toBe(false);
  });
});

describe("focus sessions", () => {
  it("keeps a 5 minute break by default and saves the user's own length", async () => {
    const userId = await newUser();
    expect((await getFocusSummary(db, userId, T0)).breakMinutes).toBe(5);
    const user = await updateSettings(db, userId, { breakMinutes: 10 });
    expect(user.breakMinutes).toBe(10);
    expect((await getFocusSummary(db, userId, T0)).breakMinutes).toBe(10);
    expect((await getFocusSummary(db, userId, T0)).longBreakMinutes).toBe(20);
    expect((await updateSettings(db, userId, { longBreakMinutes: 30 })).longBreakMinutes).toBe(30);
  });

  it("counts full pomodoros on the task and sums focus time", async () => {
    const userId = await newUser();
    const t = await createTask(db, userId, { ...base, title: "Deep work", status: "today", estimatedPomodoros: 3 }, T0);
    const full = await logFocusSession(db, userId, { entityType: "task", entityId: t.id, plannedSec: 1500, durationSec: 1500, completed: true }, T0);
    expect(full.task?.completedPomodoros).toBe(1);
    const partial = await logFocusSession(db, userId, { entityType: "task", entityId: t.id, plannedSec: 1500, durationSec: 600, completed: false }, T0);
    expect(partial.task).toBeNull();
    await logFocusSession(db, userId, { plannedSec: 1500, durationSec: 1500, completed: true }, T0);

    const summary = await getFocusSummary(db, userId, T0);
    expect(summary.pomodoros).toBe(2);
    expect(summary.seconds).toBe(1500 + 600 + 1500);
    expect(summary.byEntity[`task:${t.id}`]).toEqual({ seconds: 2100, pomodoros: 1 });

    const state = await getTodayState(db, userId, T0);
    expect(state.queue.find((q) => q.id === t.id)?.completedPomodoros).toBe(1);
  });

  it("counts a full pomodoro on a pomodoro habit and completes it at the target", async () => {
    const userId = await newUser();
    const h = await createHabit(db, userId, {
      title: "Study",
      frequencyRule: "daily",
      trackingType: "pomodoro",
      targetValue: 1,
        effort: "medium",
      traits: ["intellect"],
      timeBucket: "anytime",
    });
    const res = await logFocusSession(db, userId, { entityType: "habit", entityId: h.id, plannedSec: 1500, durationSec: 1500, completed: true }, T0);
    expect(res.progress?.value).toBe(1);
    expect(res.progress?.completion?.xpAwarded).toBeGreaterThan(0);
  });

  it("rejects a task that belongs to someone else", async () => {
    const owner = await newUser();
    const other = await newUser();
    const t = await createTask(db, owner, { ...base, title: "Private", status: "today" }, T0);
    await expect(
      logFocusSession(db, other, { entityType: "task", entityId: t.id, plannedSec: 1500, durationSec: 1500, completed: true }, T0),
    ).rejects.toMatchObject({ code: "not_found" });
  });
});
