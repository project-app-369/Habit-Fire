import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { createDbClient, type Db } from "../client.js";
import { runMigrations } from "../migrate.js";
import { registerUser } from "./auth.js";
import { createTask, updateTask, warmTask } from "./crud.js";
import { getColdStone } from "./coldStone.js";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://habitfire:habitfire@localhost:5432/habit_fire_test";
let db: Db;

// Friday 2026-11-27 10:00 in Asia/Saigon (03:00 UTC).
const T0 = new Date("2026-11-27T03:00:00.000Z");
const daysLater = (d: number) => new Date(T0.getTime() + d * 86_400_000);
const base = { effort: "medium" as const, traits: ["creativity"] as ("body" | "discipline" | "creativity" | "intellect")[], isMit: false };

async function newUser() {
  const email = `c${randomUUID().slice(0, 8)}@test.dev`;
  return (await registerUser(db, { email, password: "correct-horse", displayName: "Cold", timezone: "Asia/Saigon" }, T0)).user.id;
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

describe("cold stone", () => {
  it("counts every move of the due day to a later day, but not earlier moves or other edits", async () => {
    const u = await newUser();
    const t = await createTask(db, u, { ...base, title: "Write report", status: "today", dueAt: daysLater(1).toISOString() }, T0);
    expect(t.postponedCount).toBe(0);
    const later = await updateTask(db, u, t.id, { dueAt: daysLater(3).toISOString() }, T0);
    expect(later.postponedCount).toBe(1);
    const again = await updateTask(db, u, t.id, { dueAt: daysLater(6).toISOString() }, T0);
    expect(again.postponedCount).toBe(2);
    const earlier = await updateTask(db, u, t.id, { dueAt: daysLater(2).toISOString() }, T0);
    expect(earlier.postponedCount).toBe(2);
    const renamed = await updateTask(db, u, t.id, { title: "Write the report" }, T0);
    expect(renamed.postponedCount).toBe(2);
  });

  it("rates open tasks, then a warm-up resets the task", async () => {
    const u = await newUser();
    expect((await getColdStone(db, u, T0)).score).toBe(0);
    const late = await createTask(db, u, { ...base, title: "Tax form", status: "today", dueAt: daysLater(-5).toISOString() }, daysLater(-5));
    await createTask(db, u, { ...base, title: "Fresh", status: "inbox" }, T0);
    const cold = await getColdStone(db, u, T0);
    expect(cold.score).toBeGreaterThan(0);
    expect(cold.overdue).toBe(1);
    expect(cold.coldest.map((c) => c.id)).toEqual([late.id]);
    const warmed = await warmTask(db, u, late.id, T0);
    expect(warmed.status).toBe("today");
    expect(warmed.postponedCount).toBe(0);
    const after = await getColdStone(db, u, T0);
    expect(after.score).toBe(0);
    expect(after.overdue).toBe(0);
  });

  it("will not warm a task that is not open", async () => {
    const u = await newUser();
    await expect(warmTask(db, u, randomUUID(), T0)).rejects.toThrow();
  });
});
