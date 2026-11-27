import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type {
  CreateHabitInput,
  CreateProjectInput,
  CreateTaskInput,
  UpdateHabitInput,
  UpdateTaskInput,
  UpdateSettingsInput,
} from "@habit-fire/core";
import type { Db } from "../client.js";
import { habits, projects, tasks, users } from "../schema.js";
import { ServiceError } from "./errors.js";
import { isValidTimeZone, toPublicUser } from "./auth.js";

// ---------- Habits ----------

export async function listHabits(db: Db, userId: string, opts: { includeArchived?: boolean } = {}) {
  const rows = await db.query.habits.findMany({
    where: opts.includeArchived ? eq(habits.userId, userId) : and(eq(habits.userId, userId), eq(habits.isArchived, false)),
    orderBy: [asc(habits.createdAt)],
  });
  return rows;
}

export async function createHabit(db: Db, userId: string, input: CreateHabitInput) {
  const [row] = await db
    .insert(habits)
    .values({ ...input, stokeValue: input.stokeValue ?? null, userId })
    .returning();
  return row!;
}

export async function updateHabit(db: Db, userId: string, id: string, input: UpdateHabitInput) {
  if (Object.keys(input).length === 0) throw new ServiceError("bad_request", "Nothing to update");
  const [row] = await db
    .update(habits)
    .set(input)
    .where(and(eq(habits.id, id), eq(habits.userId, userId)))
    .returning();
  if (!row) throw new ServiceError("not_found", "Habit not found");
  return row;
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

export async function createTask(db: Db, userId: string, input: CreateTaskInput) {
  await assertProject(db, userId, input.projectId);
  if (input.status === "scheduled" && !input.dueAt) {
    throw new ServiceError("bad_request", "Scheduled tasks need a due date");
  }
  const [row] = await db
    .insert(tasks)
    .values({
      userId,
      title: input.title,
      notes: input.notes,
      status: input.status,
      difficultyTier: input.difficultyTier,
      attributeTag: input.attributeTag,
      isMit: input.isMit,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      projectId: input.projectId ?? null,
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
  if ((input.status ?? current.status) === "scheduled" && !dueAt) {
    throw new ServiceError("bad_request", "Scheduled tasks need a due date");
  }
  const { dueAt: _ignored, ...rest } = input;
  const [row] = await db
    .update(tasks)
    .set({ ...rest, dueAt, lastTouchedAt: now })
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
