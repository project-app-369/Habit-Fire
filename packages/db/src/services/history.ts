import { and, asc, eq, gte, lte } from "drizzle-orm";
import type { Db } from "../client.js";
import { completionLogs, habits } from "../schema.js";
import { loadUser, logicalToday } from "./day.js";
import { getMoods } from "./mood.js";

/**
 * One calendar year of habit check-ins for the year and month views: which days each habit was
 * done, plus the mood of each day. Due days and percentages are worked out on the client from
 * each habit's frequency rule, so the same payload serves both views.
 */
export async function getHabitHistory(db: Db, userId: string, year: number, now = new Date()) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;

  const [habitList, logs, moods] = await Promise.all([
    db.query.habits.findMany({ where: eq(habits.userId, userId), orderBy: [asc(habits.createdAt)] }),
    db
      .select({ date: completionLogs.logicalDate, id: completionLogs.entityId })
      .from(completionLogs)
      .where(and(eq(completionLogs.userId, userId), eq(completionLogs.entityType, "habit"), gte(completionLogs.logicalDate, from), lte(completionLogs.logicalDate, to))),
    getMoods(db, userId, from, to),
  ]);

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
      })),
    moods,
  };
}
