import { addDays, isHabitDueOn, weekStartOf } from "@habit-fire/core";

export type Period = "week" | "month" | "year";

/** Day state in a grid. Missed days are a quiet grey, never red: the point is to keep going. */
export type DayKind = "done" | "missed" | "off";

const pad = (n: number) => String(n).padStart(2, "0");
export const daysInMonth = (y: number, mo: number) => new Date(Date.UTC(y, mo, 0)).getUTCDate();

/** First and last day of the period that contains `anchor`. */
export function periodRange(period: Period, anchor: string): { from: string; to: string } {
  const y = Number(anchor.slice(0, 4));
  const mo = Number(anchor.slice(5, 7));
  if (period === "week") {
    const from = weekStartOf(anchor);
    return { from, to: addDays(from, 6) };
  }
  if (period === "month") return { from: `${y}-${pad(mo)}-01`, to: `${y}-${pad(mo)}-${pad(daysInMonth(y, mo))}` };
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

/** Moves the anchor one period back or forward. */
export function shiftAnchor(period: Period, anchor: string, dir: -1 | 1): string {
  if (period === "week") return addDays(anchor, dir * 7);
  const y = Number(anchor.slice(0, 4));
  const mo = Number(anchor.slice(5, 7));
  if (period === "year") return `${y + dir}-${pad(mo)}-01`;
  const m = mo + dir;
  return m < 1 ? `${y - 1}-12-01` : m > 12 ? `${y + 1}-01-01` : `${y}-${pad(m)}-01`;
}

export function dayKind(h: { createdOn: string; frequencyRule: string }, done: Set<string>, date: string, today: string): DayKind {
  if (done.has(date)) return "done";
  if (date > today || date < h.createdOn || !isHabitDueOn(h.frequencyRule, date)) return "off";
  return "missed";
}

/** Every date from `from` to `to`, inclusive. */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
