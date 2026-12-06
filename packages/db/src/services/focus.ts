import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { addDays, type LogFocusInput } from "@habit-fire/core";
import type { Db } from "../client.js";
import { focusSessions, habits, tasks } from "../schema.js";
import { ServiceError } from "./errors.js";
import { loadUser, logicalToday } from "./day.js";
import { recordHabitProgress } from "./completions.js";

/**
 * Logs one focus block. A full block on a task bumps its pomodoro count; focus time on a
 * pomodoro habit counts one block toward today's target when it runs to the end.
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
  const startedAt = input.startedAt ? new Date(input.startedAt) : new Date(now.getTime() - durationSec * 1000);
  const [session] = await db
    .insert(focusSessions)
    .values({
      userId,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      plannedSec: input.plannedSec,
      durationSec,
      completed: input.completed,
      mode: input.mode ?? "pomodoro",
      logicalDate: today,
      startedAt,
      endedAt: now,
    })
    .returning();

  let task: typeof tasks.$inferSelect | undefined;
  if (input.entityType === "task" && input.completed) {
    [task] = await db
      .update(tasks)
      .set({ completedPomodoros: sql`${tasks.completedPomodoros} + 1`, lastTouchedAt: now })
      .where(eq(tasks.id, input.entityId!))
      .returning();
  }

  let progress: Awaited<ReturnType<typeof recordHabitProgress>> | null = null;
  // A full pomodoro on a pomodoro habit counts one block toward its target.
  if (habit && habit.trackingType === "pomodoro" && !habit.isArchived && input.completed) {
    progress = await recordHabitProgress(db, userId, habit.id, 1, now).catch(() => null);
  }

  // How many pomodoros the target asks for and how many are done now, for "auto next" on the timer.
  let rounds: { done: number; goal: number } | null = null;
  if (input.entityType === "task") {
    const t = task ?? (await db.query.tasks.findFirst({ where: and(eq(tasks.id, input.entityId!), eq(tasks.userId, userId)) }));
    if (t && t.estimatedPomodoros > 0) rounds = { done: t.completedPomodoros, goal: t.estimatedPomodoros };
  } else if (habit && habit.trackingType === "pomodoro" && progress && progress.target > 0) {
    rounds = { done: progress.value, goal: progress.target };
  }

  return { session: session!, task: task ?? null, progress, rounds };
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
  return { date: today, seconds, pomodoros, byEntity, breakMinutes: user.breakMinutes, longBreakMinutes: user.longBreakMinutes };
}

/** Longest range the history view asks for, in days. */
export const MAX_FOCUS_HISTORY_DAYS = 366;

/**
 * Focus history for the last `days` logical days (today included): a total per day (zero days
 * included, oldest first) and every session, newest first, with the habit or task it was for.
 */
export async function getFocusHistory(db: Db, userId: string, days = 30, now = new Date()) {
  const span = Math.min(MAX_FOCUS_HISTORY_DAYS, Math.max(1, Math.round(days)));
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const from = addDays(today, -(span - 1));
  const rows = await db
    .select()
    .from(focusSessions)
    .where(and(eq(focusSessions.userId, userId), gte(focusSessions.logicalDate, from)))
    .orderBy(desc(focusSessions.startedAt))
    .limit(2000);

  const habitIds = [...new Set(rows.filter((r) => r.entityType === "habit" && r.entityId).map((r) => r.entityId!))];
  const taskIds = [...new Set(rows.filter((r) => r.entityType === "task" && r.entityId).map((r) => r.entityId!))];
  const titles = new Map<string, { title: string; icon: string | null }>();
  if (habitIds.length) {
    const hs = await db
      .select({ id: habits.id, name: habits.title, icon: habits.icon })
      .from(habits)
      .where(and(eq(habits.userId, userId), inArray(habits.id, habitIds)));
    for (const h of hs) titles.set(`habit:${h.id}`, { title: h.name, icon: h.icon ?? null });
  }
  if (taskIds.length) {
    const ts = await db.select({ id: tasks.id, title: tasks.title, icon: tasks.icon }).from(tasks).where(and(eq(tasks.userId, userId), inArray(tasks.id, taskIds)));
    for (const t of ts) titles.set(`task:${t.id}`, { title: t.title, icon: t.icon ?? null });
  }

  const byDay = new Map<string, { date: string; seconds: number; pomodoros: number; sessions: number }>();
  for (let i = 0; i < span; i++) {
    const d = addDays(from, i);
    byDay.set(d, { date: d, seconds: 0, pomodoros: 0, sessions: 0 });
  }
  let seconds = 0;
  let pomodoros = 0;
  let countUp = 0;
  for (const r of rows) {
    const day = byDay.get(r.logicalDate);
    if (day) {
      day.seconds += r.durationSec;
      day.sessions += 1;
      if (r.completed) day.pomodoros += 1;
    }
    seconds += r.durationSec;
    if (r.completed) pomodoros += 1;
    if (r.mode === "countup") countUp += 1;
  }
  const daysList = [...byDay.values()];
  const activeDays = daysList.filter((d) => d.seconds > 0).length;
  const best = daysList.reduce<(typeof daysList)[number] | null>((b, d) => (d.seconds > (b?.seconds ?? 0) ? d : b), null);

  return {
    from,
    to: today,
    totals: { seconds, pomodoros, sessions: rows.length, countUp, activeDays, bestDay: best ? { date: best.date, seconds: best.seconds } : null },
    days: daysList,
    sessions: rows.map((r) => {
      const t = r.entityType && r.entityId ? titles.get(`${r.entityType}:${r.entityId}`) : undefined;
      return {
        id: r.id,
        entityType: r.entityType as "habit" | "task" | null,
        entityId: r.entityId,
        title: t?.title ?? null,
        icon: t?.icon ?? null,
        mode: r.mode === "countup" ? ("countup" as const) : ("pomodoro" as const),
        plannedSec: r.plannedSec,
        durationSec: r.durationSec,
        completed: r.completed,
        logicalDate: r.logicalDate,
        startedAt: r.startedAt,
        endedAt: r.endedAt,
      };
    }),
  };
}
