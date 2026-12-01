import type { Messages } from "@habit-fire/core";
import { api, newKey, type CompletionResult, type ProgressResult } from "@/lib/api";

/** The fields every habit action needs, from a Habit or a Today queue item. */
export interface HabitLike {
  id: string;
  title: string;
  trackingType: string;
  targetValue: number;
  unit?: string | null;
  pomodoroMinutes: number;
}

/** Counter and pomodoro habits have a value for the day; binary ones are just done or not. */
export const isMeasured = (h: { trackingType: string }) => h.trackingType === "counter" || h.trackingType === "pomodoro";

/** "3/8 glasses" for a counter, "1/4 × 25′" for pomodoros. */
export function progressText(m: Messages, h: HabitLike, value: number): string {
  return h.trackingType === "pomodoro" ? m.habits.pomoOf(value, h.targetValue, h.pomodoroMinutes) : m.habits.valueOf(value, h.targetValue, h.unit ?? null);
}

/** Target alone: "8 glasses", "4 × 25′". */
export function targetText(m: Messages, h: HabitLike): string {
  if (h.trackingType === "pomodoro") return `${h.targetValue} × ${h.pomodoroMinutes}′`;
  return `${h.targetValue}${h.unit ? ` ${h.unit}` : "×"}`;
}

/**
 * The tick. Binary: completes or undoes today. Counter / pomodoro: not done → fills the value up
 * to the target (which completes it); done → undoes today's completion and keeps the value.
 */
export async function tickHabit(h: HabitLike, done: boolean, value: number): Promise<CompletionResult | null> {
  if (done) {
    await api("/api/completions", { method: "DELETE", body: { entityType: "habit", entityId: h.id } });
    return null;
  }
  if (isMeasured(h)) {
    const res = await api<ProgressResult>(`/api/habits/${h.id}/progress`, { body: { value: Math.max(value, h.targetValue) } });
    return res.completion as CompletionResult | null;
  }
  return api<CompletionResult>("/api/completions", { body: { entityType: "habit", entityId: h.id, idempotencyKey: newKey(), isMinimum: false } });
}

/** Adds to (delta) or sets (value) today's counter value / pomodoros done. */
export function changeProgress(h: HabitLike, change: { delta: number } | { value: number }) {
  return api<ProgressResult>(`/api/habits/${h.id}/progress`, { body: change });
}

/** A change to one day: done (binary habits) or the day's value (counter / pomodoro). */
export type DayChange = { done: boolean } | { value: number };

export interface DayResult {
  date: string;
  value: number;
  done: boolean;
  xp: number;
  coins: number;
  streak: number;
}

/** Sets one day of a habit, today or a past day (the server refuses future days). */
export function setHabitDay(h: Pick<HabitLike, "id">, date: string, change: DayChange) {
  return api<DayResult>(`/api/habits/${h.id}/day`, { body: { date, ...change } });
}
