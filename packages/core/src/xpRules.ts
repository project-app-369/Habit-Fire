/**
 * Streak rewards on XP. Two boosts that multiply the XP of every completion for a short time:
 *
 * - Week boost: a streak that just reached a whole week (7, 14, 21 ... days) pays x1.5 XP for the next day.
 * - Month boost: a month with no broken day pays x2 XP on the first 3 days of the next month.
 *
 * Both are worked out from the settled day records, so nothing extra is stored and undoing a
 * completion takes back exactly the XP it paid. The two never stack: the larger one applies.
 */

export const WEEK_BOOST_DAYS = 7;
export const WEEK_BOOST_MULTIPLIER = 1.5;
export const MONTH_BOOST_MULTIPLIER = 2;
/** The month boost lasts this many days from the 1st of the month. */
export const MONTH_BOOST_LENGTH = 3;

export type XpBoostKind = "week" | "month";

export interface XpBoost {
  kind: XpBoostKind;
  multiplier: number;
  /** Streak length behind it (week boost) or days in the month it was earned in (month boost). */
  days: number;
}

/** Day outcomes as stored in daily_records. */
export type DayOutcome = "pending" | "kept" | "shielded" | "broken" | "rest";

/** First day of the month before `date` ("YYYY-MM"), and how many days it had. */
export function previousMonthOf(date: string): { month: string; days: number; first: string; last: string } {
  const y = Number(date.slice(0, 4));
  const m = Number(date.slice(5, 7));
  const py = m === 1 ? y - 1 : y;
  const pm = m === 1 ? 12 : m - 1;
  const days = new Date(Date.UTC(py, pm, 0)).getUTCDate();
  const month = `${py}-${String(pm).padStart(2, "0")}`;
  return { month, days, first: `${month}-01`, last: `${month}-${String(days).padStart(2, "0")}` };
}

/** A week boost is on the day after a settled "kept" day that brought the streak to a whole week. */
export function weekBoostActive(p: { streak: number; yesterday: DayOutcome | null }): boolean {
  return p.yesterday === "kept" && p.streak > 0 && p.streak % WEEK_BOOST_DAYS === 0;
}

/**
 * Did the whole month hold the streak? Every day has a record, none is broken, and at least half
 * were real "kept" days (shields count as holding, rest days as neutral). Brand-new accounts with
 * a half-empty month never qualify.
 */
export function monthStreakIntact(outcomes: readonly (DayOutcome | null)[], daysInMonth: number): boolean {
  if (outcomes.length !== daysInMonth) return false;
  let kept = 0;
  for (const o of outcomes) {
    if (o === null || o === "broken" || o === "pending") return false;
    if (o === "kept") kept++;
  }
  return kept >= Math.ceil(daysInMonth / 2);
}

/** Day of month, 1-based, of a "YYYY-MM-DD" date. */
export function dayOfMonth(date: string): number {
  return Number(date.slice(8, 10));
}

/** The boost for a day, or null. `monthIntact` is only read in the first days of a month. */
export function pickXpBoost(p: { date: string; streak: number; yesterday: DayOutcome | null; monthIntact: boolean; previousMonthDays: number }): XpBoost | null {
  if (dayOfMonth(p.date) <= MONTH_BOOST_LENGTH && p.monthIntact) {
    return { kind: "month", multiplier: MONTH_BOOST_MULTIPLIER, days: p.previousMonthDays };
  }
  if (weekBoostActive({ streak: p.streak, yesterday: p.yesterday })) {
    return { kind: "week", multiplier: WEEK_BOOST_MULTIPLIER, days: p.streak };
  }
  return null;
}

/** XP a chapter pays once when it is completed with a review (a bit under a mid-game level). */
export const CHAPTER_REWARD_XP = 300;

/** XP a badge pays by its rank frame (0 = bronze ... 3 = gold). Trait badges use their evolution tier as rank. */
export const BADGE_XP_BY_RANK: readonly number[] = [30, 80, 200, 500];

export function badgeRewardXp(rank: number): number {
  return BADGE_XP_BY_RANK[Math.max(0, Math.min(BADGE_XP_BY_RANK.length - 1, rank))]!;
}
