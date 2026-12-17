import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDbClient, type Db } from "../client.js";
import { runMigrations } from "../migrate.js";
import { registerUser } from "./auth.js";
import { createTask, updateSettings } from "./crud.js";
import { getFocusHistory, logFocusSession } from "./focus.js";
import { getLeaderboard } from "./leaderboard.js";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire_test";
let db: Db;

// Friday 2026-11-27 10:00 in Asia/Saigon (03:00 UTC).
const T0 = new Date("2026-11-27T03:00:00.000Z");
const daysLater = (d: number) => new Date(T0.getTime() + d * 86_400_000);

async function newUser(name = "Focuser") {
  const email = `f${randomUUID().slice(0, 8)}@test.dev`;
  return (await registerUser(db, { email, password: "correct-horse", displayName: name, timezone: "Asia/Saigon" }, T0)).user.id;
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

describe("focus history", () => {
  it("lists sessions newest first with titles, mode and per-day totals", async () => {
    const userId = await newUser();
    const task = await createTask(db, userId, { title: "Write report", effort: "medium", traits: ["intellect"], isMit: false }, T0);
    await logFocusSession(db, userId, { plannedSec: 1500, durationSec: 1500, completed: true }, T0);
    await logFocusSession(db, userId, { entityType: "task", entityId: task.id, plannedSec: 2400, durationSec: 2400, completed: true, mode: "countup" }, daysLater(1));
    await logFocusSession(db, userId, { plannedSec: 1500, durationSec: 600, completed: false }, daysLater(1));

    const h = await getFocusHistory(db, userId, 7, daysLater(1));
    expect(h.days).toHaveLength(7);
    expect(h.to).toBe("2026-11-28");
    expect(h.days.at(-1)).toMatchObject({ date: "2026-11-28", seconds: 3000, pomodoros: 1, sessions: 2 });
    expect(h.days.at(-2)).toMatchObject({ date: "2026-11-27", seconds: 1500, pomodoros: 1 });
    expect(h.totals).toMatchObject({ seconds: 4500, pomodoros: 2, sessions: 3, countUp: 1, activeDays: 2 });
    expect(h.sessions[0]!.mode).toBe("pomodoro");
    const counted = h.sessions.find((s) => s.mode === "countup")!;
    expect(counted).toMatchObject({ entityType: "task", title: "Write report", durationSec: 2400 });

    // A 1-day window only covers today.
    const today = await getFocusHistory(db, userId, 1, daysLater(1));
    expect(today.sessions).toHaveLength(2);
  });
});

describe("leaderboard", () => {
  it("ranks only accounts that joined, always shows the viewer, and honours the period", async () => {
    const a = await newUser("An");
    const b = await newUser("Bình");
    const c = await newUser("Chi");
    await updateSettings(db, a, { onLeaderboard: true });
    await updateSettings(db, b, { onLeaderboard: true });
    await logFocusSession(db, a, { plannedSec: 1500, durationSec: 1500, completed: true }, T0);
    await logFocusSession(db, b, { plannedSec: 3000, durationSec: 3000, completed: true }, daysLater(-20));
    await logFocusSession(db, c, { plannedSec: 1500, durationSec: 1500, completed: true }, T0);

    const week = await getLeaderboard(db, c, "week", T0);
    expect(week.joined).toBe(false);
    const names = week.entries.map((e) => e.name);
    expect(names).toContain("An");
    expect(names).toContain("Chi");
    const an = week.entries.find((e) => e.name === "An")!;
    const chi = week.entries.find((e) => e.isMe)!;
    expect(an.seconds).toBe(1500);
    expect(chi.rank).toBe(an.rank); // same time, same place
    expect(week.entries.find((e) => e.name === "Bình")!.seconds).toBe(0); // 20 days ago is outside the week

    const month = await getLeaderboard(db, a, "month", T0);
    expect(month.joined).toBe(true);
    expect(month.entries.find((e) => e.name === "Bình")!.seconds).toBe(3000);
    expect(month.entries.some((e) => e.name === "Chi")).toBe(false); // Chi has not joined
  });
});
