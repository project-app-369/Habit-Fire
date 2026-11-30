import { desc, eq } from "drizzle-orm";
import {
  dailyReflectionSchema,
  type DailyReflectionInput,
  type DailyOutcome,
} from "@habit-fire/core";
import type { Db } from "../client.js";
import { dailyReflections } from "../schema.js";
import { loadUser, logicalToday } from "./day.js";
import { getTodayState } from "./state.js";

export async function getDailyReflections(
  db: Db,
  userId: string,
  now = new Date(),
) {
  const today = logicalToday(await loadUser(db, userId), now);
  const state = await getTodayState(db, userId, now);
  const recent = await db
    .select()
    .from(dailyReflections)
    .where(eq(dailyReflections.userId, userId))
    .orderBy(desc(dailyReflections.day))
    .limit(30);
  return {
    today,
    currentOutcome: outcomeOf(state.queue),
    entry: recent.find((r) => r.day === today) ?? null,
    recent,
  };
}
function outcomeOf(queue: { kind: string; done: boolean }[]): DailyOutcome {
  return {
    tasksDone: queue.filter((q) => q.kind === "task" && q.done).length,
    tasksTotal: queue.filter((q) => q.kind === "task").length,
    habitsDone: queue.filter((q) => q.kind === "habit" && q.done).length,
    habitsTotal: queue.filter((q) => q.kind === "habit").length,
  };
}
/** Upsert today's reflection; outcome evidence is computed by the server, never by the client. */
export async function saveDailyReflection(
  db: Db,
  userId: string,
  input: DailyReflectionInput,
  now = new Date(),
) {
  const value = dailyReflectionSchema.parse(input);
  const state = await getTodayState(db, userId, now);
  const outcome = outcomeOf(state.queue);
  await db
    .insert(dailyReflections)
    .values({ userId, day: state.today, ...value, outcome, updatedAt: now })
    .onConflictDoUpdate({
      target: [dailyReflections.userId, dailyReflections.day],
      set: { ...value, outcome, updatedAt: now },
    });
  return getDailyReflections(db, userId, now);
}
