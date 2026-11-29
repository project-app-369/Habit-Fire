import { and, asc, count, desc, eq, gte, sql } from "drizzle-orm";
import {
  ACHIEVEMENTS,
  addDays,
  calculateFlameStage,
  calculateLevelFromXp,
  getShopItem,
  DEFAULT_FLAME_SKIN,
} from "@habit-fire/core";
import type { Db } from "../client.js";
import { achievements, completionLogs, dailyFlames, habitDayProgress, habits, tasks } from "../schema.js";
import { ensureDayReady, habitsDueOn } from "./day.js";
import { activeQuests } from "./quests.js";
import { playerStats } from "./progression.js";
import { toPublicUser } from "./auth.js";

const COMBO_WINDOW_MS = 60 * 60 * 1000;

function flameSkin(key: string) {
  const item = getShopItem(key) ?? getShopItem(DEFAULT_FLAME_SKIN)!;
  return { key: item.key, name: item.name, colors: item.colors! };
}

/** Everything the Ignition Hub needs in one call. */
export async function getTodayState(db: Db, userId: string, now = new Date()) {
  const { user, profile, today, counts } = await ensureDayReady(db, userId, now);

  const [habitList, todayTasks, logs, progress, inboxCount, quests, recent] = await Promise.all([
    db.query.habits.findMany({ where: and(eq(habits.userId, userId), eq(habits.isArchived, false)), orderBy: [asc(habits.createdAt)] }),
    db.query.tasks.findMany({
      where: and(
        eq(tasks.userId, userId),
        sql`(${tasks.status} = 'today' or (${tasks.status} = 'completed' and ${tasks.completedOn} = ${today}))`,
      ),
      orderBy: [desc(tasks.isMit), asc(tasks.createdAt)],
    }),
    db.query.completionLogs.findMany({ where: and(eq(completionLogs.userId, userId), eq(completionLogs.logicalDate, today)) }),
    db
      .select({ habitId: habitDayProgress.habitId, value: habitDayProgress.value })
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
        tier: h.difficultyTier,
        attribute: h.attributeTag,
        timeBucket: h.timeBucket,
        trackingType: h.trackingType,
        targetValue: h.targetValue,
        stokeValue: h.stokeValue,
        progressValue: progressByHabit.get(h.id) ?? 0,
        habitStreak: h.currentHabitStreak,
        pomodoroMinutes: h.pomodoroMinutes,
        estimatedPomodoros: h.estimatedPomodoros,
        completedPomodoros: 0,
        isMit: false,
        done: Boolean(log),
        stoked: log?.isStokeFallback ?? false,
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
        tier: t.difficultyTier,
        attribute: t.attributeTag,
        timeBucket: "anytime",
        trackingType: "binary",
        targetValue: 1,
        stokeValue: null,
        progressValue: 0,
        habitStreak: 0,
        pomodoroMinutes: t.pomodoroMinutes,
        estimatedPomodoros: t.estimatedPomodoros,
        completedPomodoros: t.completedPomodoros,
        isMit: t.isMit,
        dueAt: t.dueAt,
        done: t.status === "completed",
        stoked: false,
        xpAwarded: log?.xpAwarded ?? null,
      };
    }),
  ];

  const flame = calculateFlameStage(counts.ratio);
  return {
    user: toPublicUser(user),
    today,
    flame: { ...flame, ratio: counts.ratio, dueCount: counts.dueCount, completedCount: counts.completedCount },
    profile: {
      totalXp: profile.totalXp,
      level: calculateLevelFromXp(profile.totalXp),
      sparksBalance: profile.sparksBalance,
      currentStreak: profile.currentStreak,
      longestStreak: profile.longestStreak,
      streakShields: profile.streakShields,
      attributeXp: profile.attributeXp,
      flameSkin: flameSkin(profile.activeFlameSkin),
    },
    // A day that already has a completion keeps the streak alive; show it optimistically.
    streakIncludingToday: profile.currentStreak + (counts.completedCount > 0 ? 1 : 0),
    comboCount: Number(recent[0]?.n ?? 0),
    inboxCount: Number(inboxCount[0]?.n ?? 0),
    queue,
    quests: quests.map((q) => ({
      id: q.id,
      questType: q.questType,
      title: q.title,
      targetCount: q.targetCount,
      progressCount: q.progressCount,
      rewardXp: q.rewardXp,
      rewardSparks: q.rewardSparks,
      completed: Boolean(q.completedAt),
    })),
  };
}

/** Character sheet: level, attributes, stats, achievements and an 84-day flame heatmap. */
export async function getProfile(db: Db, userId: string, now = new Date()) {
  const { user, profile, today } = await ensureDayReady(db, userId, now);
  const from = addDays(today, -83);
  const [flames, owned, stats] = await Promise.all([
    db.query.dailyFlames.findMany({
      where: and(eq(dailyFlames.userId, userId), gte(dailyFlames.logicalDate, from)),
      orderBy: [asc(dailyFlames.logicalDate)],
    }),
    db.query.achievements.findMany({ where: eq(achievements.userId, userId) }),
    playerStats(db, profile),
  ]);
  const flameByDate = new Map(flames.map((f) => [f.logicalDate, f]));
  const heatmap = [];
  for (let d = from; d <= today; d = addDays(d, 1)) {
    const f = flameByDate.get(d);
    heatmap.push({ date: d, stage: f?.stage ?? null, ratio: f?.completionRatio ?? 0, outcome: f?.outcome ?? null });
  }
  const unlockedAt = new Map(owned.map((a) => [a.key, a.unlockedAt]));
  return {
    user: toPublicUser(user),
    today,
    profile: {
      totalXp: profile.totalXp,
      level: calculateLevelFromXp(profile.totalXp),
      sparksBalance: profile.sparksBalance,
      currentStreak: profile.currentStreak,
      longestStreak: profile.longestStreak,
      streakShields: profile.streakShields,
      attributeXp: profile.attributeXp,
      flameSkin: flameSkin(profile.activeFlameSkin),
    },
    stats,
    heatmap,
    achievements: ACHIEVEMENTS.map((a) => ({
      key: a.key,
      name: a.name,
      description: a.description,
      rewardSparks: a.rewardSparks,
      unlockedAt: unlockedAt.get(a.key) ?? null,
    })),
  };
}

