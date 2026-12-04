import { progressColumn } from "./progressValue.js";
import { and, count, eq, gte, sql } from "drizzle-orm";
import {
  addDays,
  calculateCompletionReward,
  diffDays,
  isHabitDueOn,
  nextRepeatDate,
  REPEAT_RULES,
  resolveLogicalDate,
  splitTraitXp,
  type Effort,
  type RecordCompletionInput,
  type XpBoost,
  type RepeatRule,
  type TraitXp,
} from "@habit-fire/core";
import type { Db, Tx } from "../client.js";
import { completionLogs, habitDayProgress, habits, tasks } from "../schema.js";
import { ServiceError } from "./errors.js";
import {
  computeTodayCounts,
  ensureDayReady,
  loadUser,
  lockProfile,
  logicalToday,
  refreshTodayRecord,
  type UserRow,
} from "./day.js";
import { applyQuestProgress } from "./quests.js";
import { applyRewards, applyTraitXp, unlockBadges, type TraitGain } from "./progression.js";
import { activeChapter, chapterCurrent, detectComeback, evaluateChapter, loadStatuses } from "./journey.js";
import { currentXpBoost } from "./xpBoost.js";
import { chapterProgress, criteriaProgress, type ChapterGoalKind, type QuestMetric } from "@habit-fire/core";

const COMBO_WINDOW_MS = 60 * 60 * 1000;

interface Entity {
  entityType: "habit" | "task";
  id: string;
  effort: Effort;
  traits: string[];
  isMit: boolean;
  minimumValue: number | null;
}

async function loadEntity(tx: Tx, userId: string, entityType: "habit" | "task", id: string) {
  if (entityType === "habit") {
    const h = await tx.query.habits.findFirst({ where: and(eq(habits.id, id), eq(habits.userId, userId)) });
    if (!h) throw new ServiceError("not_found", "Habit not found");
    if (h.isArchived) throw new ServiceError("bad_request", "Habit is archived");
    return {
      entity: {
        entityType,
        id,
        effort: h.effort as Effort,
        traits: h.traits,
        isMit: false,
        minimumValue: h.minimumValue,
      } satisfies Entity,
      habit: h,
    };
  }
  const t = await tx.query.tasks.findFirst({ where: and(eq(tasks.id, id), eq(tasks.userId, userId)) });
  if (!t) throw new ServiceError("not_found", "Task not found");
  return {
    entity: {
      entityType,
      id,
      effort: t.effort as Effort,
      traits: t.traits,
      isMit: t.isMit,
      minimumValue: null,
    } satisfies Entity,
    task: t,
  };
}

/** Per-habit streak: consecutive scheduled days with a completion. */
async function nextHabitStreak(tx: Tx, habit: typeof habits.$inferSelect, today: string) {
  let prev = addDays(today, -1);
  for (let i = 0; i < 7 && !isHabitDueOn(habit.frequencyRule, prev); i++) prev = addDays(prev, -1);
  const done = await tx.query.completionLogs.findFirst({
    where: and(
      eq(completionLogs.entityType, "habit"),
      eq(completionLogs.entityId, habit.id),
      eq(completionLogs.logicalDate, prev),
    ),
  });
  return done ? habit.currentHabitStreak + 1 : 1;
}

/**
 * Completing a repeating task schedules a fresh copy for the next date in its rule
 * (keeping the time of day), with an unticked checklist and no pomodoros yet.
 */
async function spawnNextOccurrence(tx: Tx, user: UserRow, task: typeof tasks.$inferSelect, today: string, now: Date) {
  const rule = task.repeatRule as RepeatRule;
  if (!(REPEAT_RULES as readonly string[]).includes(rule)) return;
  const base = task.dueAt ?? now;
  const baseDay = resolveLogicalDate(base, user.timezone, user.dayResetHour);
  let next = nextRepeatDate(baseDay, rule);
  while (next <= today) next = nextRepeatDate(next, rule);
  const shift = diffDays(baseDay, next) * 86_400_000;
  await tx.insert(tasks).values({
    userId: task.userId,
    projectId: task.projectId,
    title: task.title,
    icon: task.icon,
    notes: task.notes,
    status: "scheduled",
    effort: task.effort,
    traits: task.traits,
    customTraits: task.customTraits,
    isMit: task.isMit,
    dueAt: new Date(base.getTime() + shift),
    priority: task.priority,
    estimatedPomodoros: task.estimatedPomodoros,
    pomodoroMinutes: task.pomodoroMinutes,
    reminderAt: task.reminderAt ? new Date(task.reminderAt.getTime() + shift) : null,
    repeatRule: task.repeatRule,
    repeatFromId: task.id,
    tags: task.tags,
    subtasks: task.subtasks.map((s) => ({ ...s, done: false })),
    lastTouchedAt: now,
  });
}

export interface CompletionResult {
  duplicate: boolean;
  xpAwarded: number;
  coinsAwarded: number;
  momentumMultiplier: number;
  rhythmMultiplier: number;
  /** Week or month streak boost that applied to this completion (see core xpRules.ts), or null. */
  streakBoost: XpBoost | null;
  leveledUp: boolean;
  level: number;
  /** XP each linked trait received, with level-ups and evolutions. */
  traitGains: TraitGain[];
  /** Coins from trait level-ups and evolutions (on top of coinsAwarded). */
  traitCoins: number;
  questsCompleted: { id: string; title: string; questType: string; metric: QuestMetric; targetCount: number; rewardXp: number; rewardCoins: number }[];
  badgesUnlocked: { key: string; name: string; rewardCoins: number; rewardXp: number; trait: string | null; rank: number; glyph: string }[];
  /** Set when this completion is a return after a slip (first completion of the day only). */
  comeback: { daysAway: number; count: number } | null;
  /** Set when this completion reached the active chapter's goal. */
  chapterGoalReached: { id: string; title: string } | null;
}

async function completeInTx(tx: Tx, user: UserRow, input: RecordCompletionInput, now: Date): Promise<CompletionResult> {
  const today = logicalToday(user, now);
  let profile = await lockProfile(tx, user.id);

  const previous = await tx.query.completionLogs.findFirst({
    where: and(eq(completionLogs.userId, user.id), eq(completionLogs.idempotencyKey, input.idempotencyKey)),
  });
  if (previous) {
    return {
      duplicate: true,
      xpAwarded: previous.xpAwarded,
      coinsAwarded: previous.coinsAwarded,
      momentumMultiplier: 1,
      rhythmMultiplier: previous.multiplierApplied,
      streakBoost: null,
      leveledUp: false,
      level: profile.level,
      traitGains: [],
      traitCoins: 0,
      questsCompleted: [],
      badgesUnlocked: [],
      comeback: null,
      chapterGoalReached: null,
    };
  }

  const loaded = await loadEntity(tx, user.id, input.entityType, input.entityId);
  const { entity } = loaded;

  if (loaded.task && (loaded.task.status === "completed" || loaded.task.status === "extinguished")) {
    throw new ServiceError("conflict", loaded.task.status === "completed" ? "Task already completed" : "Rekindle the task first");
  }
  if (loaded.habit) {
    const doneToday = await tx.query.completionLogs.findFirst({
      where: and(
        eq(completionLogs.entityType, "habit"),
        eq(completionLogs.entityId, entity.id),
        eq(completionLogs.logicalDate, today),
      ),
    });
    if (doneToday) throw new ServiceError("conflict", "Habit already completed today");
  }

  // Mark task done first so today's ratio counts it as due.
  if (loaded.task) {
    await tx
      .update(tasks)
      .set({ status: "completed", completedAt: now, completedOn: today, lastTouchedAt: now })
      .where(eq(tasks.id, entity.id));
    if (loaded.task.repeatRule) await spawnNextOccurrence(tx, user, loaded.task, today, now);
  }

  const [recent] = await tx
    .select({ n: count() })
    .from(completionLogs)
    .where(and(eq(completionLogs.userId, user.id), gte(completionLogs.createdAt, new Date(now.getTime() - COMBO_WINDOW_MS))));
  const counts = await computeTodayCounts(tx, user, today);
  const returned = await detectComeback(tx, profile, today, counts.completedCount);
  profile = returned.profile;
  const chapter = await activeChapter(tx, user.id);
  // A criteria chapter is met when every criterion is (sticky, see evaluateChapter); the others by their single metric.
  const goalMet = async () => {
    const ch = chapter ? await activeChapter(tx, user.id) : null; // fresh row: sticky metOn from the first evaluation counts
    if (!ch) return false;
    if (ch.goalKind === "criteria") return criteriaProgress((await evaluateChapter(tx, user, ch, today)).criteria).met;
    return chapterProgress({
      goalKind: ch.goalKind as ChapterGoalKind,
      goalTarget: ch.goalTarget,
      baseline: ch.baseline,
      current: await chapterCurrent(tx, ch, await loadStatuses(tx, user.id, today)),
    }).met;
  };
  const goalMetBefore = await goalMet();
  const ratioAfter = counts.dueCount > 0 ? (counts.completedCount + 1) / counts.dueCount : 1;

  const boost = await currentXpBoost(tx, profile, today);
  const reward = calculateCompletionReward({
    effort: entity.effort,
    dailyCompletionRatio: ratioAfter,
    recentCompletionsInWindow: Number(recent?.n ?? 0),
    isMinimum: input.isMinimum,
    streakMultiplier: boost?.multiplier,
  });
  const traitXp = splitTraitXp(reward.xpAwarded, entity.traits);
  const traits = Object.keys(traitXp);

  await tx.insert(completionLogs).values({
    userId: user.id,
    entityType: entity.entityType,
    entityId: entity.id,
    traits,
    traitXp,
    isMit: entity.isMit,
    logicalDate: today,
    idempotencyKey: input.idempotencyKey,
    xpAwarded: reward.xpAwarded,
    coinsAwarded: reward.coinsAwarded,
    multiplierApplied: reward.rhythmMultiplier * reward.momentumMultiplier * reward.minimumMultiplier * reward.streakMultiplier,
    isMinimum: input.isMinimum,
    createdAt: now,
  });

  if (loaded.habit) {
    const streak = await nextHabitStreak(tx, loaded.habit, today);
    await tx.update(habits).set({ currentHabitStreak: streak }).where(eq(habits.id, entity.id));
  }

  const startLevel = profile.level;
  const trait = await applyTraitXp(tx, user.id, today, traitXp, now);
  ({ profile } = await applyRewards(tx, profile, { xp: reward.xpAwarded + trait.badgeXp, coins: reward.coinsAwarded + trait.coins }));

  const finishedQuests = await applyQuestProgress(
    tx,
    user.id,
    today,
    { entityType: entity.entityType, traits, isMit: entity.isMit },
    1,
    now,
  );
  for (const q of finishedQuests) {
    ({ profile } = await applyRewards(tx, profile, { xp: q.rewardXp, coins: q.rewardCoins }));
  }

  await refreshTodayRecord(tx, user, today);
  const unlocked = await unlockBadges(tx, profile, now);
  profile = unlocked.profile;
  const reachedGoal = chapter && !goalMetBefore && (await goalMet()) ? { id: chapter.id, title: chapter.title } : null;

  const badgeOut = (b: (typeof unlocked.unlocked)[number]) => ({ key: b.key, name: b.name, rewardCoins: b.rewardCoins, rewardXp: b.rewardXp, trait: b.trait ?? null, rank: b.rank, glyph: b.glyph });
  return {
    duplicate: false,
    xpAwarded: reward.xpAwarded,
    coinsAwarded: reward.coinsAwarded,
    momentumMultiplier: reward.momentumMultiplier,
    rhythmMultiplier: reward.rhythmMultiplier,
    streakBoost: boost,
    leveledUp: profile.level > startLevel,
    level: profile.level,
    traitGains: trait.gains,
    traitCoins: trait.coins,
    questsCompleted: finishedQuests.map((q) => ({ id: q.id, title: q.title, questType: q.questType, metric: q.metric, targetCount: q.targetCount, rewardXp: q.rewardXp, rewardCoins: q.rewardCoins })),
    badgesUnlocked: [...trait.badges, ...unlocked.unlocked].map(badgeOut),
    comeback: returned.comeback,
    chapterGoalReached: reachedGoal,
  };
}

/** Records a habit or task completion and pays out XP (overall and per trait), coins, quests and badges atomically. */
export async function recordCompletion(db: Db, userId: string, input: RecordCompletionInput, now = new Date()) {
  await ensureDayReady(db, userId, now);
  try {
    return await db.transaction(async (tx) => {
      const user = await loadUser(tx, userId);
      return completeInTx(tx, user, input, now);
    });
  } catch (err) {
    // A concurrent duplicate can still race past the check; the unique indexes make it a conflict.
    if (err instanceof Error && /unique|duplicate key/i.test(err.message)) {
      throw new ServiceError("conflict", "Already completed");
    }
    throw err;
  }
}

/** Reverts today's completion of a habit or task, taking back its XP (overall and per trait) and coins. */
export async function undoCompletion(db: Db, userId: string, entityType: "habit" | "task", entityId: string, now = new Date()) {
  await ensureDayReady(db, userId, now);
  return db.transaction(async (tx) => {
    const user = await loadUser(tx, userId);
    const today = logicalToday(user, now);
    let profile = await lockProfile(tx, userId);
    const log = await tx.query.completionLogs.findFirst({
      where: and(
        eq(completionLogs.userId, userId),
        eq(completionLogs.entityType, entityType),
        eq(completionLogs.entityId, entityId),
        eq(completionLogs.logicalDate, today),
      ),
    });
    if (!log) throw new ServiceError("not_found", "Nothing to undo today");

    await tx.delete(completionLogs).where(eq(completionLogs.id, log.id));
    const negative: TraitXp = Object.fromEntries(Object.entries(log.traitXp).map(([k, v]) => [k, -(v ?? 0)]));
    await applyTraitXp(tx, userId, today, negative, now);
    ({ profile } = await applyRewards(tx, profile, { xp: -log.xpAwarded, coins: -log.coinsAwarded }));

    if (entityType === "task") {
      await tx
        .update(tasks)
        .set({ status: "today", completedAt: null, completedOn: null, lastTouchedAt: now })
        .where(eq(tasks.id, entityId));
      // Take back the next occurrence a repeating task spawned, unless it has been worked on.
      await tx
        .delete(tasks)
        .where(and(eq(tasks.repeatFromId, entityId), eq(tasks.status, "scheduled"), eq(tasks.completedPomodoros, 0)));
    } else {
      await tx
        .update(habits)
        .set({ currentHabitStreak: sql`greatest(${habits.currentHabitStreak} - 1, 0)` })
        .where(eq(habits.id, entityId));
    }

    await applyQuestProgress(
      tx,
      userId,
      today,
      { entityType, traits: log.traits, isMit: log.isMit },
      -1,
      now,
    );
    await refreshTodayRecord(tx, user, today);
    return { xpRemoved: log.xpAwarded, coinsRemoved: log.coinsAwarded, level: profile.level };
  });
}

/**
 * Changes a counter or pomodoro habit's value for today: adds `delta`, or sets `value` outright
 * (typed in). Reaching the target completes the habit (full reward); a pomodoro habit counts
 * blocks, so its target is the number of pomodoros. Dropping back under the target undoes
 * today's completion, so streaks and stats only count days that really reached it.
 */
export async function recordHabitProgress(
  db: Db,
  userId: string,
  habitId: string,
  change: number | { delta?: number; value?: number },
  now = new Date(),
) {
  const { delta, value: absolute } = typeof change === "number" ? { delta: change, value: undefined } : change;
  await ensureDayReady(db, userId, now);
  const { value, target, shouldComplete, shouldUndo, today } = await db.transaction(async (tx) => {
    const user = await loadUser(tx, userId);
    const today = logicalToday(user, now);
    await lockProfile(tx, userId);
    const habit = await tx.query.habits.findFirst({ where: and(eq(habits.id, habitId), eq(habits.userId, userId)) });
    if (!habit) throw new ServiceError("not_found", "Habit not found");
    if (habit.trackingType === "binary") throw new ServiceError("bad_request", "Binary habits are completed directly");

    // Counter count and pomodoros done are separate columns: each mode only touches its own.
    const col = progressColumn(habit.trackingType);
    const start = absolute ?? Math.max(0, delta ?? 0);
    const [row] = await tx
      .insert(habitDayProgress)
      .values({ habitId, logicalDate: today, [col]: start, updatedAt: now })
      .onConflictDoUpdate({
        target: [habitDayProgress.habitId, habitDayProgress.logicalDate],
        set: {
          [col]: absolute !== undefined ? absolute : sql`greatest(${habitDayProgress[col]} + ${delta ?? 0}, 0)`,
          updatedAt: now,
        },
      })
      .returning();
    const done = await tx.query.completionLogs.findFirst({
      where: and(eq(completionLogs.entityType, "habit"), eq(completionLogs.entityId, habitId), eq(completionLogs.logicalDate, today)),
    });
    const v = row![col];
    const floor = done?.isMinimum ? (habit.minimumValue ?? habit.targetValue) : habit.targetValue;
    return {
      value: v,
      target: habit.targetValue,
      shouldComplete: !done && v >= habit.targetValue,
      shouldUndo: !!done && v < floor,
      today,
    };
  });

  let completion: CompletionResult | null = null;
  if (shouldComplete) {
    completion = await recordCompletion(
      db,
      userId,
      { entityType: "habit", entityId: habitId, idempotencyKey: progressKey(habitId, today), isMinimum: false },
      now,
    );
  } else if (shouldUndo) {
    await undoCompletion(db, userId, "habit", habitId, now);
  }
  return { value, target, completion, undone: shouldUndo };
}

/** Deterministic UUID-shaped key so an auto-completion from progress can only happen once per day. */
function progressKey(habitId: string, day: string): string {
  const hex = (habitId.replace(/-/g, "") + day.replace(/-/g, "")).slice(0, 32).padEnd(32, "0");
  // Mix the date into the tail so different days give different keys.
  const tail = day.replace(/-/g, "").padStart(12, "0").slice(-12);
  const h = hex.slice(0, 20) + tail;
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
