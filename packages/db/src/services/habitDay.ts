import { progressColumn, rowValue } from "./progressValue.js";
import { and, asc, count, desc, eq, lte } from "drizzle-orm";
import { addDays, calculateCompletionReward, calculateDayRhythm, isHabitDueOn, resolveLogicalDate, splitTraitXp, type Effort, type TraitXp } from "@habit-fire/core";
import type { Db, Executor, Tx } from "../client.js";
import { completionLogs, dailyRecords, habitDayProgress, habits, playerProfiles } from "../schema.js";
import { ServiceError } from "./errors.js";
import { ensureDayReady, habitsDueOn, loadUser, lockProfile, logicalToday, type UserRow } from "./day.js";
import { recordCompletion, recordHabitProgress, undoCompletion, type CompletionResult } from "./completions.js";
import { applyRewards, applyTraitXp, unlockBadges } from "./progression.js";

export interface HabitDayChange {
  /** Binary habits: done or not. Counter / pomodoro habits: done fills the value to the target, not done drops it under. */
  done?: boolean;
  /** Counter value / pomodoros done that day. Reaching the target makes the day done. */
  value?: number;
}

export interface HabitDayResult {
  date: string;
  value: number;
  done: boolean;
  /** XP and coins this change added (negative when a day was taken back). */
  xp: number;
  coins: number;
  streak: number;
}

/**
 * Sets one day of a habit, today or any day since the habit was created; never a future day.
 * Today goes through the normal tick / progress paths (full reward, quests, comebacks).
 * A past day is back-filled: one completion row per habit and day (a unique index), paid the
 * base reward for that day and taken back exactly on undo, so editing a day again and again
 * can never pay twice. The day's record, the habit's streak and the daily streak are recomputed.
 */
export async function setHabitDay(db: Db, userId: string, habitId: string, date: string, change: HabitDayChange, now = new Date()): Promise<HabitDayResult> {
  if (change.done === undefined && change.value === undefined) throw new ServiceError("bad_request", "Send done or value");
  await ensureDayReady(db, userId, now);
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  if (date > today) throw new ServiceError("bad_request", "Future days can't be changed");
  const habit = await db.query.habits.findFirst({ where: and(eq(habits.id, habitId), eq(habits.userId, userId)) });
  if (!habit) throw new ServiceError("not_found", "Habit not found");
  if (habit.isArchived) throw new ServiceError("bad_request", "Habit is archived");
  if (date < resolveLogicalDate(habit.createdAt, user.timezone, user.dayResetHour)) throw new ServiceError("bad_request", "The habit didn't exist yet");
  const measured = habit.trackingType !== "binary";

  if (date === today) return setToday(db, user, habit, today, change, now);

  return db.transaction(async (tx) => {
    let profile = await lockProfile(tx, userId);
    const log = await findLog(tx, habitId, date);
    let value = 0;
    let shouldBeDone: boolean;
    if (measured) {
      const row = await tx.query.habitDayProgress.findFirst({ where: and(eq(habitDayProgress.habitId, habitId), eq(habitDayProgress.logicalDate, date)) });
      const col = progressColumn(habit.trackingType);
      const current = rowValue(habit.trackingType, row);
      value =
        change.value !== undefined ? change.value : change.done ? Math.max(current, habit.targetValue) : Math.min(current, Math.max(0, habit.targetValue - 1));
      await tx
        .insert(habitDayProgress)
        .values({ habitId, logicalDate: date, [col]: value, updatedAt: now })
        .onConflictDoUpdate({ target: [habitDayProgress.habitId, habitDayProgress.logicalDate], set: { [col]: value, updatedAt: now } });
      const floor = log?.isMinimum ? (habit.minimumValue ?? habit.targetValue) : habit.targetValue;
      shouldBeDone = value >= floor;
    } else {
      shouldBeDone = !!change.done;
    }

    let xp = 0;
    let coins = 0;
    if (shouldBeDone && !log) {
      const counts = await pastDayCounts(tx, user, date);
      const ratioAfter = counts.dueCount > 0 ? (counts.completedCount + 1) / counts.dueCount : 1;
      const reward = calculateCompletionReward({ effort: habit.effort as Effort, dailyCompletionRatio: Math.min(1, ratioAfter), recentCompletionsInWindow: 0, isMinimum: false });
      const traitXp = splitTraitXp(reward.xpAwarded, habit.traits);
      await tx.insert(completionLogs).values({
        userId,
        entityType: "habit",
        entityId: habitId,
        traits: Object.keys(traitXp),
        traitXp,
        isMit: false,
        logicalDate: date,
        idempotencyKey: crypto.randomUUID(),
        xpAwarded: reward.xpAwarded,
        coinsAwarded: reward.coinsAwarded,
        multiplierApplied: reward.rhythmMultiplier * reward.minimumMultiplier,
        isMinimum: false,
        // Back-filled rows sit on their own day, so they never count toward today's combo window.
        createdAt: new Date(`${date}T12:00:00Z`),
      });
      const trait = await applyTraitXp(tx, userId, today, traitXp, now);
      ({ profile } = await applyRewards(tx, profile, { xp: reward.xpAwarded, coins: reward.coinsAwarded + trait.coins }));
      ({ profile } = await unlockBadges(tx, profile, now));
      xp = reward.xpAwarded;
      coins = reward.coinsAwarded + trait.coins;
    } else if (!shouldBeDone && log) {
      await tx.delete(completionLogs).where(eq(completionLogs.id, log.id));
      const negative: TraitXp = Object.fromEntries(Object.entries(log.traitXp).map(([k, v]) => [k, -(v ?? 0)]));
      await applyTraitXp(tx, userId, today, negative, now);
      ({ profile } = await applyRewards(tx, profile, { xp: -log.xpAwarded, coins: -log.coinsAwarded }));
      xp = -log.xpAwarded;
      coins = -log.coinsAwarded;
    }

    if (shouldBeDone !== !!log) await resettleDay(tx, user, date);
    const streak = await recomputeHabitStreak(tx, habit, today);
    return { date, value, done: shouldBeDone, xp, coins, streak };
  });
}

async function setToday(db: Db, user: UserRow, habit: typeof habits.$inferSelect, today: string, change: HabitDayChange, now: Date): Promise<HabitDayResult> {
  const doneNow = !!(await findLog(db, habit.id, today));
  let completion: CompletionResult | null = null;
  let removed = 0;
  let removedCoins = 0;
  let value = 0;
  if (habit.trackingType !== "binary") {
    const row = await db.query.habitDayProgress.findFirst({ where: and(eq(habitDayProgress.habitId, habit.id), eq(habitDayProgress.logicalDate, today)) });
    const current = rowValue(habit.trackingType, row);
    const next = change.value !== undefined ? change.value : change.done ? Math.max(current, habit.targetValue) : Math.min(current, Math.max(0, habit.targetValue - 1));
    const res = await recordHabitProgress(db, user.id, habit.id, { value: next }, now);
    completion = res.completion;
    value = res.value;
  } else if (change.done && !doneNow) {
    completion = await recordCompletion(db, user.id, { entityType: "habit", entityId: habit.id, idempotencyKey: crypto.randomUUID(), isMinimum: false }, now);
  } else if (!change.done && doneNow) {
    const res = await undoCompletion(db, user.id, "habit", habit.id, now);
    removed = res.xpRemoved;
    removedCoins = res.coinsRemoved;
  }
  const done = !!(await findLog(db, habit.id, today));
  const fresh = await db.query.habits.findFirst({ where: eq(habits.id, habit.id) });
  return {
    date: today,
    value,
    done,
    xp: (completion?.xpAwarded ?? 0) - removed,
    coins: (completion ? completion.coinsAwarded + completion.traitCoins : 0) - removedCoins,
    streak: fresh?.currentHabitStreak ?? 0,
  };
}

function findLog(tx: Executor, habitId: string, date: string) {
  return tx.query.completionLogs.findFirst({
    where: and(eq(completionLogs.entityType, "habit"), eq(completionLogs.entityId, habitId), eq(completionLogs.logicalDate, date)),
  });
}

/** Due and completed counts for a finished day: its stored snapshot's due count, completions counted fresh. */
async function pastDayCounts(tx: Tx, user: UserRow, date: string) {
  const [logRow] = await tx.select({ n: count() }).from(completionLogs).where(and(eq(completionLogs.userId, user.id), eq(completionLogs.logicalDate, date)));
  const completedCount = Number(logRow?.n ?? 0);
  const snap = await tx.query.dailyRecords.findFirst({ where: and(eq(dailyRecords.userId, user.id), eq(dailyRecords.logicalDate, date)) });
  if (snap) return { dueCount: Math.max(snap.dueCount, 0), completedCount, snap };
  const habitList = await tx.query.habits.findMany({ where: eq(habits.userId, user.id) });
  const [taskRow] = await tx
    .select({ n: count() })
    .from(completionLogs)
    .where(and(eq(completionLogs.userId, user.id), eq(completionLogs.logicalDate, date), eq(completionLogs.entityType, "task")));
  return { dueCount: habitsDueOn(habitList, user, date).length + Number(taskRow?.n ?? 0), completedCount, snap: null };
}

/**
 * Rewrites a finished day's record after a back-fill or undo, then recounts the daily streak.
 * A day that gains its first completion becomes "kept"; one that loses its last becomes
 * "broken" (shields are only spent while a day is being settled, never after the fact).
 */
async function resettleDay(tx: Tx, user: UserRow, date: string) {
  const { dueCount, completedCount, snap } = await pastDayCounts(tx, user, date);
  const due = Math.max(dueCount, completedCount);
  const ratio = due > 0 ? completedCount / due : 0;
  const rhythm = calculateDayRhythm(ratio).rhythm;
  const [profile] = await tx.select().from(playerProfiles).where(eq(playerProfiles.userId, user.id));
  const settled = !!profile?.lastSettledDate && date <= profile.lastSettledDate;
  const outcome = !settled
    ? "pending"
    : completedCount > 0
      ? "kept"
      : due === 0
        ? "rest"
        : snap?.outcome === "shielded"
          ? "shielded"
          : "broken";
  await tx
    .insert(dailyRecords)
    .values({ userId: user.id, logicalDate: date, dueCount: due, completedCount, completionRatio: ratio, rhythm, outcome })
    .onConflictDoUpdate({ target: [dailyRecords.userId, dailyRecords.logicalDate], set: { dueCount: due, completedCount, completionRatio: ratio, rhythm, outcome } });
  if (!settled || !profile) return;

  // Daily streak = kept days since the last broken one, walking back from the last settled day.
  const records = await tx.query.dailyRecords.findMany({
    where: and(eq(dailyRecords.userId, user.id), lte(dailyRecords.logicalDate, profile.lastSettledDate!)),
    orderBy: [desc(dailyRecords.logicalDate)],
    limit: 4000,
  });
  let streak = 0;
  let expect = profile.lastSettledDate!;
  for (const r of records) {
    if (r.logicalDate !== expect || r.outcome === "broken") break;
    if (r.outcome === "kept") streak++;
    expect = addDays(expect, -1);
  }
  await tx
    .update(playerProfiles)
    .set({ currentStreak: streak, longestStreak: Math.max(profile.longestStreak, streak), updatedAt: new Date() })
    .where(eq(playerProfiles.userId, user.id));
}

/** The habit's streak from its completions: due days done in a row, ending today if done, else yesterday. */
export async function recomputeHabitStreak(tx: Tx, habit: typeof habits.$inferSelect, today: string) {
  const rows = await tx
    .select({ date: completionLogs.logicalDate })
    .from(completionLogs)
    .where(and(eq(completionLogs.entityType, "habit"), eq(completionLogs.entityId, habit.id), lte(completionLogs.logicalDate, today)))
    .orderBy(asc(completionLogs.logicalDate));
  const done = new Set(rows.map((r) => r.date));
  const first = rows[0]?.date;
  let n = 0;
  if (first) {
    for (let d = done.has(today) ? today : addDays(today, -1); d >= first; d = addDays(d, -1)) {
      if (done.has(d)) n++;
      else if (isHabitDueOn(habit.frequencyRule, d)) break;
    }
  }
  await tx.update(habits).set({ currentHabitStreak: n }).where(eq(habits.id, habit.id));
  return n;
}
