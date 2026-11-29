import { and, asc, eq, gte, lte } from "drizzle-orm";
import {
  addDays,
  computePeriodStreak,
  DEFAULT_MONTHLY_TARGET,
  DEFAULT_WEEKLY_TARGET,
  findActiveRuns,
  focusLevel,
  FOCUS_LEVEL_THRESHOLDS,
  isTraitKey,
  TRAIT_KEYS,
  TRAIT_WEEK_TARGET,
  type TraitKey,
  weekStartOf,
  type FocusLevel,
} from "@habit-fire/core";
import type { Db } from "../client.js";
import { completionLogs, dailyRecords, habitDayProgress, habits } from "../schema.js";
import { ensureDayReady } from "./day.js";
import { ServiceError } from "./errors.js";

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
  rhythm: string | null;
}

/** 53 calendar weeks ending with the current one, like a GitHub contribution graph. */
const MAP_WEEKS = 53;

/**
 * Streaks page data: a year of days with focus minutes (sum of duration-habit progress),
 * completions per habit, plus daily / weekly / monthly streaks.
 */
export async function getActivity(db: Db, userId: string, now = new Date(), year?: number) {
  if (year !== undefined && (!Number.isInteger(year) || year < 2000 || year > 2100)) throw new ServiceError("bad_request", "Choose a year between 2000 and 2100");
  const { profile, today, counts } = await ensureDayReady(db, userId, now);
  const from = year === undefined ? addDays(weekStartOf(today), -(MAP_WEEKS - 1) * 7) : `${year}-01-01`;
  const to = year === undefined ? today : `${year}-12-31`;

  const [records, progress, logs, habitList] = await Promise.all([
    db.query.dailyRecords.findMany({
      where: and(eq(dailyRecords.userId, userId), gte(dailyRecords.logicalDate, from), lte(dailyRecords.logicalDate, to)),
      orderBy: [asc(dailyRecords.logicalDate)],
    }),
    db
      .select({ habitId: habitDayProgress.habitId, date: habitDayProgress.logicalDate, value: habitDayProgress.value })
      .from(habitDayProgress)
      .innerJoin(habits, eq(habits.id, habitDayProgress.habitId))
      .where(and(eq(habits.userId, userId), eq(habits.trackingType, "duration"), gte(habitDayProgress.logicalDate, from), lte(habitDayProgress.logicalDate, to))),
    db
      .select({ date: completionLogs.logicalDate, entityType: completionLogs.entityType, entityId: completionLogs.entityId, traits: completionLogs.traits })
      .from(completionLogs)
      .where(and(eq(completionLogs.userId, userId), gte(completionLogs.logicalDate, from), lte(completionLogs.logicalDate, to))),
    db.query.habits.findMany({ where: eq(habits.userId, userId), orderBy: [asc(habits.createdAt)] }),
  ]);

  const recordByDate = new Map(records.map((f) => [f.logicalDate, f]));
  const focusByDate = new Map<string, Record<string, number>>();
  for (const p of progress) {
    if (p.value <= 0) continue;
    const entry = focusByDate.get(p.date) ?? {};
    entry[p.habitId] = p.value;
    focusByDate.set(p.date, entry);
  }
  const habitsByDate = new Map<string, string[]>();
  const tasksByDate = new Map<string, number>();
  const traitDates = new Map<TraitKey, string[]>();
  for (const l of logs) {
    for (const t of l.traits) if (isTraitKey(t)) traitDates.set(t, [...(traitDates.get(t) ?? []), l.date]);
    if (l.entityType === "habit") habitsByDate.set(l.date, [...(habitsByDate.get(l.date) ?? []), l.entityId]);
    else tasksByDate.set(l.date, (tasksByDate.get(l.date) ?? 0) + 1);
  }

  const days: ActivityDay[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const rec = recordByDate.get(d);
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
      dueCount: rec?.dueCount ?? 0,
      outcome: rec?.outcome ?? null,
      rhythm: rec?.rhythm ?? null,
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
      .map((h) => ({ id: h.id, title: h.title, icon: h.icon, trackingType: h.trackingType, traits: h.traits, isArchived: h.isArchived })),
    streaks: {
      daily: { current: daily, longest: Math.max(profile.longestStreak, daily), shields: profile.streakShields },
      weekly: computePeriodStreak(activeDates, today, "week", DEFAULT_WEEKLY_TARGET),
      monthly: computePeriodStreak(activeDates, today, "month", DEFAULT_MONTHLY_TARGET),
      /** Per trait: consecutive weeks with at least TRAIT_WEEK_TARGET active days on it. */
      traits: TRAIT_KEYS.map((trait) => {
        const s = computePeriodStreak(traitDates.get(trait) ?? [], today, "week", TRAIT_WEEK_TARGET);
        return { trait, current: s.current, longest: s.longest, thisWeekDays: s.currentPeriod.activeDays, target: TRAIT_WEEK_TARGET, weeks: s.periods.slice(-12).map((p) => ({ start: p.start, activeDays: p.activeDays, met: p.met, inProgress: p.inProgress })) };
      }),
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
