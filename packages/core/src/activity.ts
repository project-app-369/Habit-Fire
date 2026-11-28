import { addDays, weekStartOf } from "./calendar.js";

/**
 * Activity helpers behind the Streaks page: weekly / monthly streaks and the
 * GitHub-style focus map. Pure functions over "YYYY-MM-DD" logical dates.
 */

/** Active days needed in a week for that week to count toward the weekly streak. */
export const DEFAULT_WEEKLY_TARGET = 3;
/** Active days needed in a calendar month for that month to count toward the monthly streak. */
export const DEFAULT_MONTHLY_TARGET = 12;

/** Minimum focus minutes for dot levels 1..4 (level 0 = no focus time). */
export const FOCUS_LEVEL_THRESHOLDS = [1, 15, 30, 60] as const;
export type FocusLevel = 0 | 1 | 2 | 3 | 4;

export function focusLevel(minutes: number): FocusLevel {
  let level: FocusLevel = 0;
  FOCUS_LEVEL_THRESHOLDS.forEach((min, i) => {
    if (minutes >= min) level = (i + 1) as FocusLevel;
  });
  return level;
}

export function monthStartOf(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

function nextMonth(monthStart: string): string {
  const [y, m] = monthStart.split("-").map(Number);
  const year = m === 12 ? y! + 1 : y!;
  const month = m === 12 ? 1 : m! + 1;
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export type PeriodUnit = "week" | "month";

export interface PeriodProgress {
  /** Monday of the week or the 1st of the month. */
  start: string;
  activeDays: number;
  target: number;
  met: boolean;
  /** The period containing `today`; it cannot break the streak yet. */
  inProgress: boolean;
}

export interface PeriodStreak {
  unit: PeriodUnit;
  target: number;
  current: number;
  longest: number;
  currentPeriod: PeriodProgress;
  /** Every period from the first active one up to the current one, oldest first. */
  periods: PeriodProgress[];
}

/**
 * Counts consecutive weeks/months that reached `target` active days.
 * - A finished period below target resets the streak.
 * - The current period adds 1 once it reaches the target, and never breaks the streak while in progress.
 */
export function computePeriodStreak(
  activeDates: Iterable<string>,
  today: string,
  unit: PeriodUnit,
  target: number = unit === "week" ? DEFAULT_WEEKLY_TARGET : DEFAULT_MONTHLY_TARGET,
): PeriodStreak {
  const startOf = unit === "week" ? weekStartOf : monthStartOf;
  const next = unit === "week" ? (d: string) => addDays(d, 7) : nextMonth;
  const currentStart = startOf(today);

  const counts = new Map<string, number>();
  const seen = new Set<string>();
  for (const date of activeDates) {
    if (date > today || seen.has(date)) continue;
    seen.add(date);
    const key = startOf(date);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const firstStart = [...counts.keys()].sort()[0] ?? currentStart;
  const periods: PeriodProgress[] = [];
  let run = 0;
  let longest = 0;
  let current = 0;

  for (let start = firstStart; start <= currentStart; start = next(start)) {
    const activeDays = counts.get(start) ?? 0;
    const met = activeDays >= target;
    const inProgress = start === currentStart;
    periods.push({ start, activeDays, target, met, inProgress });
    if (inProgress) {
      current = met ? run + 1 : run;
      longest = Math.max(longest, current);
    } else {
      run = met ? run + 1 : 0;
      longest = Math.max(longest, run);
    }
  }

  return { unit, target, current, longest, currentPeriod: periods.at(-1)!, periods };
}

export interface ActivityRun {
  start: string;
  end: string;
  /** Active days inside the run (bridging days are not counted). */
  length: number;
}

/**
 * Runs of consecutive active days, oldest first. Days for which `bridges` returns true
 * (shield used, rest day) keep a run going without adding to its length.
 */
export function findActiveRuns<D extends { date: string }>(
  days: D[],
  isActive: (d: D) => boolean,
  bridges: (d: D) => boolean = () => false,
): ActivityRun[] {
  const runs: ActivityRun[] = [];
  let open: ActivityRun | null = null;
  let lastDate: string | null = null;
  const sorted = [...days].sort((a, b) => (a.date < b.date ? -1 : 1));
  for (const day of sorted) {
    // A gap in the input breaks the run.
    if (open && lastDate && addDays(lastDate, 1) !== day.date) {
      runs.push(open);
      open = null;
    }
    lastDate = day.date;
    if (isActive(day)) {
      if (open) {
        open.end = day.date;
        open.length += 1;
      } else {
        open = { start: day.date, end: day.date, length: 1 };
      }
    } else if (!(open && bridges(day))) {
      if (open) runs.push(open);
      open = null;
    }
  }
  if (open) runs.push(open);
  return runs;
}
