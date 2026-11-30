import { addDays, diffDays, weekStartOf } from "@habit-fire/core";

export type DotView = "week" | "month" | "year";
/** Short periods use a readable calendar; long histories retain weekly columns. */
export function dotView(from: string, to: string): DotView {
  const days = diffDays(from, to) + 1;
  return days <= 7 ? "week" : days <= 42 ? "month" : "year";
}

/** Monday-first columns, including empty boundary cells so weekdays never shift. */
export function dotWeeks(from: string, to: string): (string | null)[][] {
  const valid = (date: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date;
  if (!valid(from) || !valid(to) || from > to || diffDays(from, to) >= 3660)
    return [];
  const start = weekStartOf(from);
  return Array.from(
    { length: Math.ceil((diffDays(start, to) + 1) / 7) },
    (_, column) =>
      Array.from({ length: 7 }, (_, row) => {
        const date = addDays(start, column * 7 + row);
        return date >= from && date <= to ? date : null;
      }),
  );
}
