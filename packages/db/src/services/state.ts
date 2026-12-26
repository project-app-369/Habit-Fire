import { dayValue } from "./progressValue.js";
import { and, asc, count, desc, eq, gte, sql } from "drizzle-orm";
import {
  BADGES,
  addDays,
  calculateDayRhythm,
  calculateLevelFromXp,
  momentumLabel,
  questTrait,
  tierDef,
  TRAIT_KEYS,
  weekStartOf,
} from "@habit-fire/core";
import type { Db } from "../client.js";
import { badges, completionLogs, dailyRecords, habitDayProgress, habits, tasks } from "../schema.js";
import { ensureDayReady, habitsDueOn, type ProfileRow } from "./day.js";
import { activeQuests } from "./quests.js";
import { loadTraitActivity, loadTraitRows, playerStats, traitStatuses } from "./progression.js";
import { toPublicUser } from "./auth.js";
import { loopSummary, recordOpen } from "./journey.js";
import { nextSmallStep, isTraitKey } from "@habit-fire/core";
import { currentXpBoost } from "./xpBoost.js";

const COMBO_WINDOW_MS = 60 * 60 * 1000;

function publicProfile(profile: ProfileRow) {
  return {
    totalXp: profile.totalXp,
    level: calculateLevelFromXp(profile.totalXp),
    coins: profile.coins,
    currentStreak: profile.currentStreak,
    longestStreak: profile.longestStreak,
    streakShields: profile.streakShields,
    activePattern: profile.activePattern,
  };
}

/** Compact per-trait summary (level, tier, XP) for the Today and Profile screens. */
async function traitSnapshot(db: Db, userId: string, today: string) {
  const [rows, activity] = await Promise.all([loadTraitRows(db, userId), loadTraitActivity(db, userId, today)]);
  const statuses = traitStatuses(rows, activity, today);
  return TRAIT_KEYS.map((key) => {
    const s = statuses[key];
    return {
      key,
      xp: s.xp,
      level: s.level.level,
      progress: s.level.progress,
      tier: s.tier,
      tierName: tierDef(s.tier).name,
      gated: s.gated,
      thisWeekDays: s.consistency.thisWeekDays,
    };
  });
}

/** Everything the Today screen needs in one call. */
export async function getTodayState(db: Db, userId: string, now = new Date()) {
  const ready = await ensureDayReady(db, userId, now);
  const { user, today, counts } = ready;
  const profile = await recordOpen(db, ready.profile, today);

  const [habitList, todayTasks, logs, progress, inboxCount, quests, recent, traits, loop] = await Promise.all([
    db.query.habits.findMany({ where: and(eq(habits.userId, userId), eq(habits.isArchived, false)), orderBy: [asc(habits.createdAt), asc(habits.id)] }),
    db.query.tasks.findMany({
      where: and(
        eq(tasks.userId, userId),
        sql`(${tasks.status} = 'today' or (${tasks.status} = 'completed' and ${tasks.completedOn} = ${today}))`,
      ),
      // Ties on created_at (rows made together) fall back to id, so an update never reshuffles them.
      orderBy: [desc(tasks.isMit), asc(tasks.createdAt), asc(tasks.id)],
    }),
    db.query.completionLogs.findMany({ where: and(eq(completionLogs.userId, userId), eq(completionLogs.logicalDate, today)) }),
    db
      .select({ habitId: habitDayProgress.habitId, value: dayValue })
      .from(habitDayProgress)
      .innerJoin(habits, eq(habits.id, habitDayProgress.habitId))
      .where(and(eq(habits.userId, userId), eq(habitDayProgress.logicalDate, today))),
    db
      .select({ n: count() })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), eq(tasks.status, "inbox"))),
    db.transaction((tx) => activeQuests(tx, userId, today)),
    db
      .select({ n: count() })
      .from(completionLogs)
      .where(and(eq(completionLogs.userId, userId), gte(completionLogs.createdAt, new Date(now.getTime() - COMBO_WINDOW_MS)))),
    traitSnapshot(db, userId, today),
    loopSummary(db, user, profile, today, counts),
  ]);

  const logByEntity = new Map(logs.map((l) => [`${l.entityType}:${l.entityId}`, l]));
  const progressByHabit = new Map(progress.map((p) => [p.habitId, p.value]));

  const queue = [
    ...habitsDueOn(habitList, user, today).map((h) => {
      const log = logByEntity.get(`habit:${h.id}`);
      return {
        kind: "habit" as const,
        id: h.id,
        title: h.title,
        icon: h.icon,
        color: h.color as string | null,
        effort: h.effort,
        traits: h.traits,
        customTraits: h.customTraits,
        timeBucket: h.timeBucket,
        trackingType: h.trackingType,
        targetValue: h.targetValue,
        // The unit is kept while a habit is in another mode, but only a counter shows it.
        unit: h.trackingType === "counter" ? h.unit : null,
        minimumValue: h.minimumValue,
        progressValue: progressByHabit.get(h.id) ?? 0,
        habitStreak: h.currentHabitStreak,
        pomodoroMinutes: h.pomodoroMinutes,
        estimatedPomodoros: h.estimatedPomodoros,
        completedPomodoros: 0,
        isMit: false,
        priority: 0,
        projectId: null as string | null,
        dueAt: null as string | Date | null,
        done: Boolean(log),
        minimumDone: log?.isMinimum ?? false,
        xpAwarded: log?.xpAwarded ?? null,
      };
    }),
    ...todayTasks.map((t) => {
      const log = logByEntity.get(`task:${t.id}`);
      return {
        kind: "task" as const,
        id: t.id,
        title: t.title,
        icon: t.icon,
        color: null as string | null,
        effort: t.effort,
        traits: t.traits,
        customTraits: t.customTraits,
        timeBucket: "anytime",
        trackingType: "binary",
        targetValue: 1,
        unit: null as string | null,
        minimumValue: null,
        progressValue: 0,
        habitStreak: 0,
        pomodoroMinutes: t.pomodoroMinutes,
        estimatedPomodoros: t.estimatedPomodoros,
        completedPomodoros: t.completedPomodoros,
        isMit: t.isMit,
        priority: t.priority,
        projectId: t.projectId as string | null,
        dueAt: t.dueAt as string | Date | null,
        done: t.status === "completed",
        minimumDone: false,
        xpAwarded: log?.xpAwarded ?? null,
      };
    }),
  ];

  const step = nextSmallStep(
    queue.map((q) => ({ ...q, traits: q.traits.filter(isTraitKey), effort: q.effort as "easy" | "medium" | "hard" | "intense" })),
    loop.chapter?.focusTraits ?? [],
  );
  const rhythm = calculateDayRhythm(counts.ratio);
  const momentumCount = Number(recent[0]?.n ?? 0);
  const xpBoost = await currentXpBoost(db, profile, today);
  return {
    user: toPublicUser(user),
    today,
    day: { ...rhythm, ratio: counts.ratio, dueCount: counts.dueCount, completedCount: counts.completedCount },
    profile: publicProfile(profile),
    /** Week / month streak boost on today's XP (x1.5 / x2), or null. */
    xpBoost,
    traits,
    // A day that already has a completion keeps the streak alive; show it optimistically.
    streakIncludingToday: profile.currentStreak + (counts.completedCount > 0 ? 1 : 0),
    momentumCount,
    momentum: momentumLabel(momentumCount),
    inboxCount: Number(inboxCount[0]?.n ?? 0),
    queue,
    loop: { ...loop, nextStep: step ? { kind: step.kind, id: step.id } : null },
    quests: quests.map((q) => ({
      id: q.id,
      questType: q.questType,
      title: q.title,
      metric: q.metric,
      targetCount: q.targetCount,
      progressCount: q.progressCount,
      rewardXp: q.rewardXp,
      rewardCoins: q.rewardCoins,
      trait: questTrait(q.metric),
      completed: Boolean(q.completedAt),
    })),
  };
}

/** Weeks of day history on the profile: a full year, so the grid can fill wide screens. */
export const HISTORY_WEEKS = 53;

/** Profile: personal level, lifetime stats, badges and a year of day rhythms (whole Mon..Sun weeks). */
export async function getProfile(db: Db, userId: string, now = new Date()) {
  const { user, profile, today } = await ensureDayReady(db, userId, now);
  const from = addDays(weekStartOf(today), -(HISTORY_WEEKS - 1) * 7);
  const [records, owned, stats, traits] = await Promise.all([
    db.query.dailyRecords.findMany({
      where: and(eq(dailyRecords.userId, userId), gte(dailyRecords.logicalDate, from)),
      orderBy: [asc(dailyRecords.logicalDate)],
    }),
    db.query.badges.findMany({ where: eq(badges.userId, userId) }),
    playerStats(db, profile),
    traitSnapshot(db, userId, today),
  ]);
  const byDate = new Map(records.map((f) => [f.logicalDate, f]));
  const heatmap = [];
  for (let d = from; d <= today; d = addDays(d, 1)) {
    const f = byDate.get(d);
    heatmap.push({ date: d, rhythm: f?.rhythm ?? null, ratio: f?.completionRatio ?? 0, outcome: f?.outcome ?? null });
  }
  const unlockedAt = new Map(owned.map((a) => [a.key, a.unlockedAt]));
  return {
    user: toPublicUser(user),
    today,
    profile: publicProfile(profile),
    traits,
    stats,
    heatmap,
    badges: BADGES.map((a) => ({
      key: a.key,
      group: a.group,
      name: a.name,
      description: a.description,
      rewardCoins: a.rewardCoins,
      rewardXp: a.rewardXp,
      glyph: a.glyph,
      rank: a.rank,
      trait: a.trait ?? null,
      unlockedAt: unlockedAt.get(a.key) ?? null,
    })),
  };
}
