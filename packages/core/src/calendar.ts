/**
 * Pure helpers for working with logical dates expressed as "YYYY-MM-DD" strings.
 * All arithmetic is done in UTC so results never depend on the server timezone.
 */

const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type WeekdayKey = (typeof WEEKDAY_KEYS)[number];

function toUtc(date: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
}

function fromUtc(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = toUtc(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function diffDays(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000);
}

export function weekdayOf(date: string): WeekdayKey {
  return WEEKDAY_KEYS[toUtc(date).getUTCDay()]!;
}

/** Monday of the ISO week containing `date`. */
export function weekStartOf(date: string): string {
  const day = toUtc(date).getUTCDay(); // 0 = Sunday
  const offset = day === 0 ? -6 : 1 - day;
  return addDays(date, offset);
}

/**
 * Frequency rules:
 *  - "daily"                → every day
 *  - "days:mon,wed,fri"     → on the listed weekdays
 */
export function parseFrequencyRule(rule: string): WeekdayKey[] {
  const trimmed = rule.trim().toLowerCase();
  if (trimmed === "daily" || trimmed === "") return [...WEEKDAY_KEYS];
  if (trimmed.startsWith("days:")) {
    const days = trimmed
      .slice(5)
      .split(",")
      .map((d) => d.trim())
      .filter((d): d is WeekdayKey => (WEEKDAY_KEYS as readonly string[]).includes(d));
    return days.length > 0 ? Array.from(new Set(days)) : [...WEEKDAY_KEYS];
  }
  return [...WEEKDAY_KEYS];
}

export function isValidFrequencyRule(rule: string): boolean {
  const trimmed = rule.trim().toLowerCase();
  if (trimmed === "daily") return true;
  if (!trimmed.startsWith("days:")) return false;
  const parts = trimmed.slice(5).split(",").map((d) => d.trim());
  return parts.length > 0 && parts.every((d) => (WEEKDAY_KEYS as readonly string[]).includes(d));
}

export function isHabitDueOn(frequencyRule: string, date: string): boolean {
  return parseFrequencyRule(frequencyRule).includes(weekdayOf(date));
}

export const WEEKDAYS = WEEKDAY_KEYS;
