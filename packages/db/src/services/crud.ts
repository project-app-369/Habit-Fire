import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { addDays, resolveLogicalDate } from "@habit-fire/core";
import type {
  CreateHabitInput,
  CreateProjectInput,
  CreateTaskInput,
  UpdateHabitInput,
  UpdateTaskInput,
  UpdateSettingsInput,
} from "@habit-fire/core";
import type { Db } from "../client.js";
import { completionLogs, habitDayProgress, habits, projects, tasks, users } from "../schema.js";
import { ServiceError } from "./errors.js";
import { isValidTimeZone, toPublicUser } from "./auth.js";
import { loadUser, logicalToday } from "./day.js";
import { dayValue, rememberTargets } from "./progressValue.js";

// ---------- Habits ----------

/** The user's habits, each with `todayValue`: today's counter count, or pomodoros done for a pomodoro habit (0 for binary). */
export async function listHabits(db: Db, userId: string, opts: { includeArchived?: boolean; now?: Date } = {}) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, opts.now ?? new Date());
  const rows = await db.query.habits.findMany({
    where: opts.includeArchived ? eq(habits.userId, userId) : and(eq(habits.userId, userId), eq(habits.isArchived, false)),
    orderBy: [asc(habits.createdAt)],
  });
  const ids = rows.map((r) => r.id);
  const progress = ids.length
    ? await db
        .select({ id: habitDayProgress.habitId, value: dayValue })
        .from(habitDayProgress)
        .innerJoin(habits, eq(habits.id, habitDayProgress.habitId))
        .where(and(inArray(habitDayProgress.habitId, ids), eq(habitDayProgress.logicalDate, today)))
    : [];
  const byId = new Map(progress.map((p) => [p.id, p.value]));
  return rows.map((r) => ({ ...r, todayValue: byId.get(r.id) ?? 0 }));
}

export type NewHabitInput = Omit<CreateHabitInput, "pomodoroMinutes" | "estimatedPomodoros" | "customTraits"> &
  Partial<Pick<CreateHabitInput, "pomodoroMinutes" | "estimatedPomodoros" | "customTraits">>;

export async function createHabit(db: Db, userId: string, input: NewHabitInput) {
  const [row] = await db
    .insert(habits)
    .values({ ...rememberTargets(input, input.trackingType), icon: input.icon ?? null, unit: input.unit ?? null, userId })
    .returning();
  return row!;
}

export async function updateHabit(db: Db, userId: string, id: string, input: UpdateHabitInput) {
  if (Object.keys(input).length === 0) throw new ServiceError("bad_request", "Nothing to update");
  // A new target is also kept as that mode's own target (counter / pomodoro), see rememberTargets.
  let mode: string | undefined = input.trackingType;
  if (input.targetValue !== undefined && !mode) {
    mode = (await db.query.habits.findFirst({ where: and(eq(habits.id, id), eq(habits.userId, userId)), columns: { trackingType: true } }))?.trackingType;
  }
  const [row] = await db
    .update(habits)
    .set(rememberTargets(input, mode))
    .where(and(eq(habits.id, id), eq(habits.userId, userId)))
    .returning();
  if (!row) throw new ServiceError("not_found", "Habit not found");
  return row;
}

/**
 * Days each habit was completed in the last `days` logical days (today included), for the
 * week and month views on the Habits screen, plus each day's counter value. Dates are "YYYY-MM-DD", oldest first.
 */
export async function habitHistory(db: Db, userId: string, days: number, now = new Date()) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const from = addDays(today, -(Math.max(1, Math.min(days, 2000)) - 1));
  const rows = await db
    .select({ id: completionLogs.entityId, date: completionLogs.logicalDate })
    .from(completionLogs)
    .where(and(eq(completionLogs.userId, userId), eq(completionLogs.entityType, "habit"), gte(completionLogs.logicalDate, from)))
    .orderBy(asc(completionLogs.logicalDate));
  const done: Record<string, string[]> = {};
  for (const r of rows) (done[r.id] ??= []).push(r.date);
  // Counter values / pomodoros done per day, so past days can be shown and edited.
  const progress = await db
    .select({ id: habitDayProgress.habitId, date: habitDayProgress.logicalDate, value: dayValue })
    .from(habitDayProgress)
    .innerJoin(habits, eq(habits.id, habitDayProgress.habitId))
    .where(and(eq(habits.userId, userId), gte(habitDayProgress.logicalDate, from)));
  const values: Record<string, Record<string, number>> = {};
  for (const p of progress) if (p.value > 0) (values[p.id] ??= {})[p.date] = p.value;
  return { today, from, done, values };
}

export async function deleteHabit(db: Db, userId: string, id: string) {
  const [row] = await db
    .delete(habits)
    .where(and(eq(habits.id, id), eq(habits.userId, userId)))
    .returning({ id: habits.id });
  if (!row) throw new ServiceError("not_found", "Habit not found");
}

// ---------- Tasks ----------

const TASK_STATUSES = ["inbox", "today", "scheduled", "completed", "extinguished"] as const;
export type TaskStatusFilter = (typeof TASK_STATUSES)[number];

export function isTaskStatus(s: string): s is TaskStatusFilter {
  return (TASK_STATUSES as readonly string[]).includes(s);
}

export async function listTasks(db: Db, userId: string, statuses?: TaskStatusFilter[]) {
  return db.query.tasks.findMany({
    where:
      statuses && statuses.length > 0
        ? and(eq(tasks.userId, userId), inArray(tasks.status, statuses))
        : eq(tasks.userId, userId),
    orderBy: [desc(tasks.isMit), asc(tasks.dueAt), desc(tasks.createdAt)],
    limit: 500,
  });
}

async function assertProject(db: Db, userId: string, projectId: string | null | undefined) {
  if (!projectId) return;
  const p = await db.query.projects.findFirst({ where: and(eq(projects.id, projectId), eq(projects.userId, userId)) });
  if (!p) throw new ServiceError("bad_request", "Unknown project");
}

type PlanKey = "priority" | "estimatedPomodoros" | "pomodoroMinutes" | "reminderAt" | "repeatRule" | "tags" | "subtasks" | "customTraits";
/** Planning fields are optional for internal callers; the API schema fills their defaults. */
export type NewTaskInput = Omit<CreateTaskInput, PlanKey> & Partial<Pick<CreateTaskInput, PlanKey>>;

/** Today or Scheduled, depending on whether the due date's logical day has arrived. */
async function statusForDue(db: Db, userId: string, dueAt: Date, now: Date): Promise<"today" | "scheduled"> {
  const user = await loadUser(db, userId);
  return resolveLogicalDate(dueAt, user.timezone, user.dayResetHour) <= logicalToday(user, now) ? "today" : "scheduled";
}

export async function createTask(db: Db, userId: string, input: NewTaskInput, now = new Date()) {
  await assertProject(db, userId, input.projectId);
  if (input.status === "scheduled" && !input.dueAt) {
    throw new ServiceError("bad_request", "Scheduled tasks need a due date");
  }
  const dueAt = input.dueAt ? new Date(input.dueAt) : null;
  // An inbox task that gets a date lands in Today or Scheduled automatically.
  const status = dueAt && input.status === "inbox" ? await statusForDue(db, userId, dueAt, now) : input.status;
  const [row] = await db
    .insert(tasks)
    .values({
      userId,
      title: input.title,
      icon: input.icon ?? null,
      notes: input.notes,
      status,
      effort: input.effort,
      traits: input.traits,
      customTraits: input.customTraits ?? [],
      isMit: input.isMit,
      dueAt,
      projectId: input.projectId ?? null,
      priority: input.priority ?? 0,
      estimatedPomodoros: input.estimatedPomodoros ?? 0,
      pomodoroMinutes: input.pomodoroMinutes ?? 25,
      reminderAt: input.reminderAt ? new Date(input.reminderAt) : null,
      repeatRule: input.repeatRule ?? null,
      tags: input.tags ?? [],
      subtasks: input.subtasks ?? [],
    })
    .returning();
  return row!;
}

export async function updateTask(db: Db, userId: string, id: string, input: UpdateTaskInput, now = new Date()) {
  if (Object.keys(input).length === 0) throw new ServiceError("bad_request", "Nothing to update");
  await assertProject(db, userId, input.projectId);
  const current = await db.query.tasks.findFirst({ where: and(eq(tasks.id, id), eq(tasks.userId, userId)) });
  if (!current) throw new ServiceError("not_found", "Task not found");
  if (current.status === "completed" && input.status) {
    throw new ServiceError("conflict", "Undo the completion before moving this task");
  }
  const dueAt = input.dueAt === undefined ? current.dueAt : input.dueAt ? new Date(input.dueAt) : null;
  let status = input.status;
  // Changing only the date re-files an open task: dated → Today/Scheduled, undated scheduled → Inbox.
  const open = current.status === "inbox" || current.status === "today" || current.status === "scheduled";
  if (input.dueAt !== undefined && status === undefined && open) {
    if (dueAt) status = await statusForDue(db, userId, dueAt, now);
    else if (current.status === "scheduled") status = "inbox";
  }
  if ((status ?? current.status) === "scheduled" && !dueAt) {
    throw new ServiceError("bad_request", "Scheduled tasks need a due date");
  }
  const { dueAt: _ignored, reminderAt, status: _status, ...rest } = input;
  // Moving an open task's due day later counts as postponing it (the cold-stone score reads this).
  let postponed = false;
  if (open && input.dueAt !== undefined && current.dueAt && dueAt) {
    const user = await loadUser(db, userId);
    postponed = resolveLogicalDate(dueAt, user.timezone, user.dayResetHour) > resolveLogicalDate(current.dueAt, user.timezone, user.dayResetHour);
  }
  const [row] = await db
    .update(tasks)
    .set({
      ...rest,
      ...(postponed ? { postponedCount: sql`${tasks.postponedCount} + 1` } : {}),
      ...(status ? { status } : {}),
      ...(reminderAt !== undefined ? { reminderAt: reminderAt ? new Date(reminderAt) : null } : {}),
      dueAt,
      lastTouchedAt: now,
    })
    .where(eq(tasks.id, id))
    .returning();
  return row!;
}

export async function rekindleTask(db: Db, userId: string, id: string, now = new Date()) {
  const [row] = await db
    .update(tasks)
    .set({ status: "inbox", lastTouchedAt: now })
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId), eq(tasks.status, "extinguished")))
    .returning();
  if (!row) throw new ServiceError("not_found", "No extinguished task with that id");
  return row;
}

/**
 * Warms a cold task up again: it lands on Today with a clean slate (no postponing counted), and a
 * past due day moves to now so it stops showing as late.
 */
export async function warmTask(db: Db, userId: string, id: string, now = new Date()) {
  const current = await db.query.tasks.findFirst({ where: and(eq(tasks.id, id), eq(tasks.userId, userId)) });
  const open = current && (current.status === "inbox" || current.status === "today" || current.status === "scheduled");
  if (!current || !open) throw new ServiceError("not_found", "No open task with that id");
  const user = await loadUser(db, userId);
  const late = current.dueAt && resolveLogicalDate(current.dueAt, user.timezone, user.dayResetHour) < logicalToday(user, now);
  const [row] = await db
    .update(tasks)
    .set({ status: "today", postponedCount: 0, lastTouchedAt: now, ...(late ? { dueAt: now } : {}) })
    .where(eq(tasks.id, id))
    .returning();
  return row!;
}

export async function deleteTask(db: Db, userId: string, id: string) {
  const [row] = await db
    .delete(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .returning({ id: tasks.id });
  if (!row) throw new ServiceError("not_found", "Task not found");
}

// ---------- Projects ----------

export async function listProjects(db: Db, userId: string) {
  return db.query.projects.findMany({ where: eq(projects.userId, userId), orderBy: [asc(projects.name)] });
}

export async function createProject(db: Db, userId: string, input: CreateProjectInput) {
  const [row] = await db.insert(projects).values({ ...input, userId }).returning();
  return row!;
}

export async function deleteProject(db: Db, userId: string, id: string) {
  const [row] = await db
    .delete(projects)
    .where(and(eq(projects.id, id), eq(projects.userId, userId)))
    .returning({ id: projects.id });
  if (!row) throw new ServiceError("not_found", "Project not found");
}

// ---------- Settings ----------

export async function updateSettings(db: Db, userId: string, input: UpdateSettingsInput) {
  if (input.timezone && !isValidTimeZone(input.timezone)) {
    throw new ServiceError("bad_request", "Unknown timezone");
  }
  if (Object.keys(input).length === 0) throw new ServiceError("bad_request", "Nothing to update");
  const [row] = await db.update(users).set(input).where(eq(users.id, userId)).returning();
  if (!row) throw new ServiceError("not_found", "User not found");
  return toPublicUser(row);
}
