import { and, asc, eq, gte } from "drizzle-orm";
import {
  addDays,
  computePeriodStreak,
  DEFAULT_MONTHLY_TARGET,
  DEFAULT_WEEKLY_TARGET,
  findActiveRuns,
  focusLevel,
  FOCUS_LEVEL_THRESHOLDS,
  weekStartOf,
  type FocusLevel,
} from "@habit-fire/core";
import type { Db } from "../client.js";
import { completionLogs, dailyFlames, habitDayProgress, habits } from "../schema.js";
import { ensureDayReady } from "./day.js";

export interface ActivityDay {
  date: string;
  focusMinutes: number;
  level: FocusLevel;
  /** Focus minutes per duration habit id. */
  focusByHabit: Record<string, number>;
  /** Habits completed that day. */
  habitIds: string[];
  taskCount: number;
  completedCount: number;
  dueCount: number;
  outcome: string | null;
  stage: string | null;
}

/** 53 calendar weeks ending with the current one, like a GitHub contribution graph. */
const MAP_WEEKS = 53;

/**
 * Streaks page data: a year of days with focus minutes (sum of duration-habit progress),
 * completions per habit, plus daily / weekly / monthly streaks.
 */
export async function getActivity(db: Db, userId: string, now = new Date()) {
  const { profile, today, counts } = await ensureDayReady(db, userId, now);
  const from = addDays(weekStartOf(today), -(MAP_WEEKS - 1) * 7);

  const [flames, progress, logs, habitList] = await Promise.all([
    db.query.dailyFlames.findMany({
      where: and(eq(dailyFlames.userId, userId), gte(dailyFlames.logicalDate, from)),
      orderBy: [asc(dailyFlames.logicalDate)],
    }),
    db
      .select({ habitId: habitDayProgress.habitId, date: habitDayProgress.logicalDate, value: habitDayProgress.value })
      .from(habitDayProgress)
      .innerJoin(habits, eq(habits.id, habitDayProgress.habitId))
      .where(and(eq(habits.userId, userId), eq(habits.trackingType, "duration"), gte(habitDayProgress.logicalDate, from))),
    db
      .select({ date: completionLogs.logicalDate, entityType: completionLogs.entityType, entityId: completionLogs.entityId })
      .from(completionLogs)
      .where(and(eq(completionLogs.userId, userId), gte(completionLogs.logicalDate, from))),
    db.query.habits.findMany({ where: eq(habits.userId, userId), orderBy: [asc(habits.createdAt)] }),
  ]);

  const flameByDate = new Map(flames.map((f) => [f.logicalDate, f]));
  const focusByDate = new Map<string, Record<string, number>>();
  for (const p of progress) {
    if (p.value <= 0) continue;
    const entry = focusByDate.get(p.date) ?? {};
    entry[p.habitId] = p.value;
    focusByDate.set(p.date, entry);
  }
  const habitsByDate = new Map<string, string[]>();
  const tasksByDate = new Map<string, number>();
  for (const l of logs) {
    if (l.entityType === "habit") habitsByDate.set(l.date, [...(habitsByDate.get(l.date) ?? []), l.entityId]);
    else tasksByDate.set(l.date, (tasksByDate.get(l.date) ?? 0) + 1);
  }

  const days: ActivityDay[] = [];
  for (let d = from; d <= today; d = addDays(d, 1)) {
    const flame = flameByDate.get(d);
    const focusByHabit = focusByDate.get(d) ?? {};
    const focusMinutes = Object.values(focusByHabit).reduce((a, b) => a + b, 0);
    const habitIds = habitsByDate.get(d) ?? [];
    const taskCount = tasksByDate.get(d) ?? 0;
    days.push({
      date: d,
      focusMinutes,
      level: focusLevel(focusMinutes),
      focusByHabit,
      habitIds,
      taskCount,
      completedCount: habitIds.length + taskCount,
      dueCount: flame?.dueCount ?? 0,
      outcome: flame?.outcome ?? null,
      stage: flame?.stage ?? null,
    });
  }

  const isActive = (d: ActivityDay) => d.completedCount > 0 || d.focusMinutes > 0;
  const activeDates = days.filter(isActive).map((d) => d.date);
  const runs = findActiveRuns(days, isActive, (d) => d.outcome === "shielded" || d.outcome === "rest");
  const focusDays = days.filter((d) => d.focusMinutes > 0);
  const bestDay = focusDays.reduce<ActivityDay | null>((best, d) => (!best || d.focusMinutes > best.focusMinutes ? d : best), null);
  const totalFocus = focusDays.reduce((a, d) => a + d.focusMinutes, 0);
  const daily = profile.currentStreak + (counts.completedCount > 0 ? 1 : 0);

  return {
    today,
    from,
    thresholds: FOCUS_LEVEL_THRESHOLDS,
    days,
    runs,
    habits: habitList
      .filter((h) => !h.isArchived || days.some((d) => d.habitIds.includes(h.id) || h.id in d.focusByHabit))
      .map((h) => ({ id: h.id, title: h.title, icon: h.icon, trackingType: h.trackingType, attributeTag: h.attributeTag, isArchived: h.isArchived })),
    streaks: {
      daily: { current: daily, longest: Math.max(profile.longestStreak, daily), shields: profile.streakShields },
      weekly: computePeriodStreak(activeDates, today, "week", DEFAULT_WEEKLY_TARGET),
      monthly: computePeriodStreak(activeDates, today, "month", DEFAULT_MONTHLY_TARGET),
    },
    totals: {
      focusMinutes: totalFocus,
      focusDays: focusDays.length,
      activeDays: activeDates.length,
      avgFocusPerFocusDay: focusDays.length ? Math.round(totalFocus / focusDays.length) : 0,
      bestDay: bestDay ? { date: bestDay.date, focusMinutes: bestDay.focusMinutes } : null,
    },
  };
}
