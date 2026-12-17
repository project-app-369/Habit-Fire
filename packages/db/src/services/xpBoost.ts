import { and, eq, gte, lte } from "drizzle-orm";
import { addDays, monthStreakIntact, pickXpBoost, previousMonthOf, dayOfMonth, MONTH_BOOST_LENGTH, type DayOutcome, type XpBoost } from "@habit-fire/core";
import type { Executor } from "../client.js";
import { dailyRecords } from "../schema.js";
import type { ProfileRow } from "./day.js";

/**
 * The streak boost for `today`, or null (rules in core xpRules.ts). Call after the days up to
 * yesterday are settled (ensureDayReady): the profile's streak then stands at the end of yesterday,
 * so the boost is the same for every completion of the day.
 */
export async function currentXpBoost(db: Executor, profile: Pick<ProfileRow, "userId" | "currentStreak">, today: string): Promise<XpBoost | null> {
  const yesterday = addDays(today, -1);
  const row = await db.query.dailyRecords.findFirst({
    where: and(eq(dailyRecords.userId, profile.userId), eq(dailyRecords.logicalDate, yesterday)),
  });
  let monthIntact = false;
  const prev = previousMonthOf(today);
  if (dayOfMonth(today) <= MONTH_BOOST_LENGTH) {
    const rows = await db
      .select({ date: dailyRecords.logicalDate, outcome: dailyRecords.outcome })
      .from(dailyRecords)
      .where(and(eq(dailyRecords.userId, profile.userId), gte(dailyRecords.logicalDate, prev.first), lte(dailyRecords.logicalDate, prev.last)));
    monthIntact = monthStreakIntact(rows.map((r) => r.outcome as DayOutcome), prev.days);
  }
  return pickXpBoost({
    date: today,
    streak: profile.currentStreak,
    yesterday: (row?.outcome as DayOutcome | undefined) ?? null,
    monthIntact,
    previousMonthDays: prev.days,
  });
}
