import { sql } from "drizzle-orm";
import { habitDayProgress, habits } from "../schema.js";

/**
 * The day's value in the habit's current mode: pomodoros done for a pomodoro habit, the counter
 * count otherwise. Use it in queries that join `habits` with `habit_day_progress`.
 */
export const dayValue = sql<number>`(case when ${habits.trackingType} = 'pomodoro' then ${habitDayProgress.pomodoros} else ${habitDayProgress.value} end)::int`;

/** Which progress column a habit in this mode reads and writes. */
export function progressColumn(trackingType: string): "pomodoros" | "value" {
  return trackingType === "pomodoro" ? "pomodoros" : "value";
}

/** A progress row's value in the habit's mode (0 when there is no row). */
export function rowValue(trackingType: string, row: { value: number; pomodoros: number } | undefined | null): number {
  return row ? row[progressColumn(trackingType)] : 0;
}

/**
 * Keeps each mode's target when a habit is created or edited: the active `targetValue` is also
 * written to `counterTarget` (counter) or `estimatedPomodoros` (pomodoro), so switching modes later
 * brings back that mode's own target instead of the other one's.
 */
export function rememberTargets<T extends { targetValue?: number }>(
  input: T,
  trackingType: string | undefined,
): T & { counterTarget?: number; estimatedPomodoros?: number } {
  if (input.targetValue === undefined || !trackingType) return input;
  if (trackingType === "counter") return { ...input, counterTarget: input.targetValue };
  if (trackingType === "pomodoro") return { ...input, estimatedPomodoros: input.targetValue };
  return input;
}
