import { dayValue } from "./progressValue.js";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import type { Db } from "../client.js";
import { completionLogs, habitDayProgress, habits } from "../schema.js";
import { loadUser, logicalToday } from "./day.js";
import { getMoods } from "./mood.js";

/**
 * One calendar year of habit check-ins for the year and month views: which days each habit was
 * done and each day's counter value, plus the mood of each day. Due days and percentages are worked out on the client from
 * each habit's frequency rule, so the same payload serves both views.
 */
export async function getHabitHistory(db: Db, userId: string, year: number, now = new Date()) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;

  const [habitList, logs, moods, progress] = await Promise.all([
    db.query.habits.findMany({ where: eq(habits.userId, userId), orderBy: [asc(habits.createdAt)] }),
    db
      .select({ date: completionLogs.logicalDate, id: completionLogs.entityId })
      .from(completionLogs)
      .where(and(eq(completionLogs.userId, userId), eq(completionLogs.entityType, "habit"), gte(completionLogs.logicalDate, from), lte(completionLogs.logicalDate, to))),
    getMoods(db, userId, from, to),
    // Counter values / pomodoros done per day, so past days can be shown and edited.
    db
      .select({ id: habitDayProgress.habitId, date: habitDayProgress.logicalDate, value: dayValue })
      .from(habitDayProgress)
      .innerJoin(habits, eq(habits.id, habitDayProgress.habitId))
      .where(and(eq(habits.userId, userId), gte(habitDayProgress.logicalDate, from), lte(habitDayProgress.logicalDate, to))),
  ]);
  const valuesBy = new Map<string, Record<string, number>>();
  for (const p of progress) if (p.value > 0) valuesBy.set(p.id, { ...valuesBy.get(p.id), [p.date]: p.value });

  const doneBy = new Map<string, string[]>();
  for (const l of logs) doneBy.set(l.id, [...(doneBy.get(l.id) ?? []), l.date]);

  return {
    year,
    today,
    habits: habitList
      // Archived habits only appear in years where they have check-ins.
      .filter((h) => !h.isArchived || doneBy.has(h.id))
      .map((h) => ({
        id: h.id,
        title: h.title,
        icon: h.icon,
        color: h.color,
        frequencyRule: h.frequencyRule,
        isArchived: h.isArchived,
        createdOn: logicalToday(user, h.createdAt),
        done: (doneBy.get(h.id) ?? []).sort(),
        values: valuesBy.get(h.id) ?? {},
      })),
    moods,
  };
}
