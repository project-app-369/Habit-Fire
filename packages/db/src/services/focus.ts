import { and, eq, sql } from "drizzle-orm";
import type { LogFocusInput } from "@habit-fire/core";
import type { Db } from "../client.js";
import { focusSessions, habits, tasks } from "../schema.js";
import { ServiceError } from "./errors.js";
import { loadUser, logicalToday } from "./day.js";
import { recordHabitProgress } from "./completions.js";

/**
 * Logs one focus block. A full block on a task bumps its pomodoro count; focus time on a
 * duration habit (tracked in minutes) is added to today's progress, which can complete it.
 */
export async function logFocusSession(db: Db, userId: string, input: LogFocusInput, now = new Date()) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  let habit: typeof habits.$inferSelect | undefined;

  if (input.entityType === "task") {
    const t = await db.query.tasks.findFirst({ where: and(eq(tasks.id, input.entityId!), eq(tasks.userId, userId)) });
    if (!t) throw new ServiceError("not_found", "Task not found");
  } else if (input.entityType === "habit") {
    habit = await db.query.habits.findFirst({ where: and(eq(habits.id, input.entityId!), eq(habits.userId, userId)) });
    if (!habit) throw new ServiceError("not_found", "Habit not found");
  }

  const durationSec = Math.min(input.durationSec, input.plannedSec);
  const completed = input.completed && durationSec === input.plannedSec;
  const startedAt = input.startedAt ? new Date(input.startedAt) : new Date(now.getTime() - durationSec * 1000);
  const [session] = await db
    .insert(focusSessions)
    .values({
      userId,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      plannedSec: input.plannedSec,
      durationSec,
      completed,
      logicalDate: today,
      startedAt,
      endedAt: now,
    })
    .returning();

  let task: typeof tasks.$inferSelect | undefined;
  if (input.entityType === "task" && completed) {
    [task] = await db
      .update(tasks)
      .set({ completedPomodoros: sql`${tasks.completedPomodoros} + 1`, lastTouchedAt: now })
      .where(eq(tasks.id, input.entityId!))
      .returning();
  }

  let progress: Awaited<ReturnType<typeof recordHabitProgress>> | null = null;
  const minutes = Math.floor(durationSec / 60);
  if (habit && habit.trackingType === "duration" && !habit.isArchived && minutes > 0) {
    progress = await recordHabitProgress(db, userId, habit.id, minutes, now).catch(() => null);
  }
  if (habit && habit.trackingType === "pomodoro" && !habit.isArchived && completed && durationSec >= habit.pomodoroMinutes * 60) {
    progress = await recordHabitProgress(db, userId, habit.id, 1, now);
  }

  return { session: session!, task: task ?? null, progress };
}

/** Today's focus totals, overall and per habit/task. */
export async function getFocusSummary(db: Db, userId: string, now = new Date()) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const rows = await db
    .select({
      entityType: focusSessions.entityType,
      entityId: focusSessions.entityId,
      seconds: sql<number>`coalesce(sum(${focusSessions.durationSec}), 0)::int`,
      pomodoros: sql<number>`count(*) filter (where ${focusSessions.completed})::int`,
    })
    .from(focusSessions)
    .where(and(eq(focusSessions.userId, userId), eq(focusSessions.logicalDate, today)))
    .groupBy(focusSessions.entityType, focusSessions.entityId);

  const byEntity: Record<string, { seconds: number; pomodoros: number }> = {};
  let seconds = 0;
  let pomodoros = 0;
  for (const r of rows) {
    seconds += Number(r.seconds);
    pomodoros += Number(r.pomodoros);
    if (r.entityType && r.entityId) byEntity[`${r.entityType}:${r.entityId}`] = { seconds: Number(r.seconds), pomodoros: Number(r.pomodoros) };
  }
  return { date: today, seconds, pomodoros, byEntity };
}
