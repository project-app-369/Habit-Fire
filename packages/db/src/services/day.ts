import { and, count, eq, inArray, lt, lte, sql } from "drizzle-orm";
import {
  addDays,
  calculateDayRhythm,
  diffDays,
  isHabitDueOn,
  resolveLogicalDate,
  settleDay,
} from "@habit-fire/core";
import type { Db, Executor, Tx } from "../client.js";
import { completionLogs, dailyRecords, habits, playerProfiles, tasks, users } from "../schema.js";
import { ServiceError } from "./errors.js";
import { ensureQuests } from "./quests.js";

export type UserRow = typeof users.$inferSelect;
export type ProfileRow = typeof playerProfiles.$inferSelect;

/** Days are settled one by one up to this many; longer absences simply break the streak. */
const MAX_SETTLE_DAYS = 60;
export const STALE_TASK_DAYS = 14;

export function logicalToday(user: Pick<UserRow, "timezone" | "dayResetHour">, now: Date): string {
  return resolveLogicalDate(now, user.timezone, user.dayResetHour);
}

export async function loadUser(db: Executor, userId: string): Promise<UserRow> {
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user) throw new ServiceError("unauthorized", "User not found");
  return user;
}

/** Locks the player's profile row for the rest of the transaction, serialising writes per user. */
export async function lockProfile(tx: Tx, userId: string): Promise<ProfileRow> {
  const [profile] = await tx
    .select()
    .from(playerProfiles)
    .where(eq(playerProfiles.userId, userId))
    .for("update");
  if (!profile) throw new ServiceError("not_found", "Player profile missing");
  return profile;
}

/** Habits that exist (created on or before `date`) and are scheduled on `date`. */
export function habitsDueOn<H extends { frequencyRule: string; createdAt: Date; isArchived: boolean }>(
  list: H[],
  user: Pick<UserRow, "timezone" | "dayResetHour">,
  date: string,
): H[] {
  return list.filter(
    (h) =>
      !h.isArchived &&
      isHabitDueOn(h.frequencyRule, date) &&
      resolveLogicalDate(h.createdAt, user.timezone, user.dayResetHour) <= date,
  );
}

export interface DayCounts {
  dueCount: number;
  completedCount: number;
  ratio: number;
}

/**
 * Due today = habits scheduled today + tasks planned for today + tasks already completed today.
 * Completed = completions logged today.
 */
export async function computeTodayCounts(db: Executor, user: UserRow, today: string): Promise<DayCounts> {
  const habitList = await db.query.habits.findMany({ where: eq(habits.userId, user.id) });
  const dueHabits = habitsDueOn(habitList, user, today).length;
  const [taskRow] = await db
    .select({ n: count() })
    .from(tasks)
    .where(
      and(
        eq(tasks.userId, user.id),
        sql`(${tasks.status} = 'today' or (${tasks.status} = 'completed' and ${tasks.completedOn} = ${today}))`,
      ),
    );
  const [logRow] = await db
    .select({ n: count() })
    .from(completionLogs)
    .where(and(eq(completionLogs.userId, user.id), eq(completionLogs.logicalDate, today)));
  const dueCount = dueHabits + Number(taskRow?.n ?? 0);
  const completedCount = Number(logRow?.n ?? 0);
  return { dueCount, completedCount, ratio: dueCount > 0 ? completedCount / dueCount : completedCount > 0 ? 1 : 0 };
}

/** Writes the live snapshot for today; settlement later finalises its outcome. */
export async function refreshTodayRecord(db: Executor, user: UserRow, today: string): Promise<DayCounts> {
  const counts = await computeTodayCounts(db, user, today);
  const rhythm = calculateDayRhythm(counts.ratio).rhythm;
  await db
    .insert(dailyRecords)
    .values({
      userId: user.id,
      logicalDate: today,
      dueCount: counts.dueCount,
      completedCount: counts.completedCount,
      completionRatio: counts.ratio,
      rhythm,
      outcome: "pending",
    })
    .onConflictDoUpdate({
      target: [dailyRecords.userId, dailyRecords.logicalDate],
      set: {
        dueCount: counts.dueCount,
        completedCount: counts.completedCount,
        completionRatio: counts.ratio,
        rhythm,
      },
    });
  return counts;
}

/** Counts for a finished day with no live snapshot (e.g. the user never opened the app that day). */
async function reconstructPastDay(tx: Tx, user: UserRow, date: string) {
  const habitList = await tx.query.habits.findMany({ where: eq(habits.userId, user.id) });
  const dueHabits = habitsDueOn(habitList, user, date).length;
  const [logRow] = await tx
    .select({ n: count() })
    .from(completionLogs)
    .where(and(eq(completionLogs.userId, user.id), eq(completionLogs.logicalDate, date)));
  const [taskRow] = await tx
    .select({ n: count() })
    .from(completionLogs)
    .where(
      and(
        eq(completionLogs.userId, user.id),
        eq(completionLogs.logicalDate, date),
        eq(completionLogs.entityType, "task"),
      ),
    );
  return { dueCount: dueHabits + Number(taskRow?.n ?? 0), completedCount: Number(logRow?.n ?? 0) };
}

/** Settles every finished day since the last settlement, updating the streak and shields. */
async function settlePastDays(tx: Tx, user: UserRow, profile: ProfileRow, today: string): Promise<ProfileRow> {
  const yesterday = addDays(today, -1);
  let last = profile.lastSettledDate ?? addDays(today, -1);
  if (last >= yesterday) return profile;

  let state = {
    currentStreak: profile.currentStreak,
    longestStreak: profile.longestStreak,
    streakShields: profile.streakShields,
  };

  const gap = diffDays(last, yesterday);
  if (gap > MAX_SETTLE_DAYS) {
    // Long absence: nothing to replay day by day; the streak is gone.
    state = { ...state, currentStreak: 0 };
    last = addDays(yesterday, -MAX_SETTLE_DAYS);
  }

  const snapshots = await tx.query.dailyRecords.findMany({
    where: and(eq(dailyRecords.userId, user.id), lte(dailyRecords.logicalDate, yesterday), sql`${dailyRecords.logicalDate} > ${last}`),
  });
  const byDate = new Map(snapshots.map((s) => [s.logicalDate, s]));

  for (let d = addDays(last, 1); d <= yesterday; d = addDays(d, 1)) {
    const snap = byDate.get(d);
    const counts = snap ? { dueCount: snap.dueCount, completedCount: snap.completedCount } : await reconstructPastDay(tx, user, d);
    const result = settleDay(state, { date: d, ...counts });
    state = { currentStreak: result.currentStreak, longestStreak: result.longestStreak, streakShields: result.streakShields };
    await tx
      .insert(dailyRecords)
      .values({
        userId: user.id,
        logicalDate: d,
        dueCount: counts.dueCount,
        completedCount: counts.completedCount,
        completionRatio: result.completionRatio,
        rhythm: result.rhythm,
        outcome: result.outcome,
      })
      .onConflictDoUpdate({
        target: [dailyRecords.userId, dailyRecords.logicalDate],
        set: { completionRatio: result.completionRatio, rhythm: result.rhythm, outcome: result.outcome },
      });
  }

  const [updated] = await tx
    .update(playerProfiles)
    .set({ ...state, lastSettledDate: yesterday, updatedAt: new Date() })
    .where(eq(playerProfiles.userId, user.id))
    .returning();
  return updated!;
}

/** Moves scheduled tasks whose day has come into Today and extinguishes long-untouched ones. */
async function maintainTasks(tx: Tx, user: UserRow, today: string, now: Date) {
  const scheduled = await tx.query.tasks.findMany({
    where: and(eq(tasks.userId, user.id), eq(tasks.status, "scheduled")),
  });
  const arrived = scheduled
    .filter((t) => t.dueAt && resolveLogicalDate(t.dueAt, user.timezone, user.dayResetHour) <= today)
    .map((t) => t.id);
  if (arrived.length > 0) {
    await tx.update(tasks).set({ status: "today", lastTouchedAt: now }).where(inArray(tasks.id, arrived));
  }

  const staleBefore = new Date(now.getTime() - STALE_TASK_DAYS * 86_400_000);
  await tx
    .update(tasks)
    .set({ status: "extinguished" })
    .where(
      and(
        eq(tasks.userId, user.id),
        inArray(tasks.status, ["inbox", "today", "scheduled"]),
        lt(tasks.lastTouchedAt, staleBefore),
      ),
    );
}

/**
 * Brings a user's world up to date: settles finished days, rolls tasks forward,
 * generates today's quests and refreshes today's record. Safe to call on every request.
 */
export async function ensureDayReady(db: Db, userId: string, now = new Date()) {
  return db.transaction(async (tx) => {
    const user = await loadUser(tx, userId);
    const today = logicalToday(user, now);
    let profile = await lockProfile(tx, userId);
    profile = await settlePastDays(tx, user, profile, today);
    await maintainTasks(tx, user, today, now);
    await ensureQuests(tx, user, today, now);
    const counts = await refreshTodayRecord(tx, user, today);
    return { user, profile, today, counts };
  });
}
