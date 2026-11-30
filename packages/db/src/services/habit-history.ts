import { and, eq, gte, lte } from "drizzle-orm";
import { addDays, diffDays } from "@habit-fire/core";
import type { Db } from "../client.js";
import { completionLogs } from "../schema.js";
import { loadUser, logicalToday } from "./day.js";
import { ServiceError } from "./errors.js";

function validDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

/** Account-scoped, bounded history. Completion days use the user's logical calendar. */
export async function getHabitHistory(
  db: Db,
  userId: string,
  from?: string,
  to?: string,
  now = new Date(),
) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const end = to ?? today;
  const start = from ?? (validDate(end) ? addDays(end, -30) : "");
  if (
    !validDate(start) ||
    !validDate(end) ||
    start > end ||
    diffDays(start, end) >= 3660
  ) {
    throw new ServiceError(
      "bad_request",
      "Choose a valid period of up to 3660 days",
    );
  }
  const completions = await db
    .select({
      habitId: completionLogs.entityId,
      date: completionLogs.logicalDate,
      isMinimum: completionLogs.isMinimum,
    })
    .from(completionLogs)
    .where(
      and(
        eq(completionLogs.userId, userId),
        eq(completionLogs.entityType, "habit"),
        gte(completionLogs.logicalDate, start),
        lte(completionLogs.logicalDate, end),
      ),
    );
  return { today, from: start, to: end, completions };
}
