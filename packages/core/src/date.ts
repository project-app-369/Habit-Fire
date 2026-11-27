/**
 * Resolves a UTC timestamp into a YYYY-MM-DD logical date for a user's timezone
 * and custom day-reset hour (e.g., 04:00 AM means 01:30 AM counts toward yesterday).
 */
export function resolveLogicalDate(
  utcDate: Date,
  timeZone: string,
  dayResetHour: number = 4,
): string {
  const clampedReset = Math.max(0, Math.min(23, Math.floor(dayResetHour)));
  const shifted = new Date(utcDate.getTime() - clampedReset * 60 * 60 * 1000);

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return formatter.format(shifted);
}

/**
 * Returns true when an open task has been untouched for >= thresholdDays (default 14).
 */
export function isTaskStale(
  lastTouchedAt: Date,
  now: Date = new Date(),
  thresholdDays: number = 14,
): boolean {
  const diffMs = now.getTime() - lastTouchedAt.getTime();
  return diffMs >= thresholdDays * 24 * 60 * 60 * 1000;
}
