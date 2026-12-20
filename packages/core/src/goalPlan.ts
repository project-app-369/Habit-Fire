/**
 * Goal planner rules: the year's major goals (1 to 4), the even split of the gap into one target
 * per month, and the date helpers the Year / Month / Goal screens share. Pure, no storage.
 */

import { diffDays } from "./calendar.js";

export const MAX_GOALS_PER_YEAR = 4;

export interface PlannerGoal {
  id: string;
  /** Calendar year the goal belongs to. */
  year: number;
  title: string;
  /** What the KPI is counted in (kg, pages, USD ...). */
  unit: string;
  /** The number at the start of the year. */
  start: number;
  /** The number to reach by 31 December. */
  target: number;
  /** How the person sees themselves once the goal is done. */
  vision: string;
}

/** A block of days on the Year screen. `goalId` null = not goal work (shown grey). */
export interface PlannerPlan {
  id: string;
  title: string;
  goalId: string | null;
  /** Inclusive, "YYYY-MM-DD". */
  start: string;
  end: string;
}

/** A real result: the number the person was at on a date. */
export interface PlannerLog {
  id: string;
  goalId: string;
  date: string;
  value: number;
  note: string;
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
export const ymdOf = (y: number, m: number, d: number) => `${y}-${pad2(m + 1)}-${pad2(d)}`;

export const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
export const isLeap = (year: number) => daysInMonth(year, 1) === 29;
export const daysInYear = (year: number) => (isLeap(year) ? 366 : 365);

/** Today in this device's own calendar. */
export function todayLocal(now = new Date()): string {
  return ymdOf(now.getFullYear(), now.getMonth(), now.getDate());
}

/** Keeps a block's two ends in order. */
export function orderedRange(a: string, b: string): { start: string; end: string } {
  return a <= b ? { start: a, end: b } : { start: b, end: a };
}

/** Does the block touch any day of this month? */
export function planTouchesMonth(p: Pick<PlannerPlan, "start" | "end">, year: number, month: number): boolean {
  return p.start <= ymdOf(year, month, daysInMonth(year, month)) && p.end >= ymdOf(year, month, 1);
}

/** Rounds to at most 2 decimals so floating point noise never reaches the screen. */
export const tidy = (n: number) => Math.round(n * 100) / 100;

/**
 * The even split: the gap between start and target is cut into 12 equal steps, so month 1 ends
 * at start + gap/12 and December ends exactly on the target.
 */
export function monthTargets(start: number, target: number): number[] {
  const gap = target - start;
  return Array.from({ length: 12 }, (_, m) => (m === 11 ? target : tidy(start + (gap * (m + 1)) / 12)));
}

/** Where the plan says the person should be at the start of a month (month 0 = the start number). */
export function monthOpening(start: number, target: number, month: number): number {
  return month <= 0 ? start : monthTargets(start, target)[month - 1]!;
}

/** The newest result on or before `day` (latest date wins, then the later entry); null when none. */
export function latestLog(logs: readonly PlannerLog[], goalId: string, day?: string): PlannerLog | null {
  let best: PlannerLog | null = null;
  for (const l of logs) {
    if (l.goalId !== goalId || (day && l.date > day)) continue;
    if (!best || l.date >= best.date) best = l;
  }
  return best;
}

/** Where the person is now: the newest logged result, else the start number. */
export function currentValue(goal: PlannerGoal, logs: readonly PlannerLog[], day?: string): number {
  return latestLog(logs, goal.id, day)?.value ?? goal.start;
}

/** How far from start to target the person has come, 0 to 1 (works for goals that go down too). */
export function progressOf(goal: Pick<PlannerGoal, "start" | "target">, value: number): number {
  const gap = goal.target - goal.start;
  if (gap === 0) return 1;
  return Math.min(1, Math.max(0, (value - goal.start) / gap));
}

/** What is left to the target, always positive; 0 once reached. */
export function remaining(goal: Pick<PlannerGoal, "start" | "target">, value: number): number {
  const gap = goal.target - goal.start;
  const left = gap >= 0 ? goal.target - value : value - goal.target;
  return tidy(Math.max(0, left));
}

/** Whole days from `today` to 31 December of the goal's year (0 on the last day, 0 after it). */
export function daysLeftInYear(year: number, today: string): number {
  return Math.max(0, diffDays(today, ymdOf(year, 11, 31)));
}

/** The planned number on a day: steps up at the end of each month, like the monthly targets. */
export function plannedOn(goal: Pick<PlannerGoal, "start" | "target" | "year">, day: string): number {
  if (day < ymdOf(goal.year, 0, 1)) return goal.start;
  if (day >= ymdOf(goal.year, 11, 31)) return goal.target;
  const month = Number(day.slice(5, 7)) - 1;
  // Inside a month the line runs straight from the previous target to this month's target.
  const from = monthOpening(goal.start, goal.target, month);
  const to = monthTargets(goal.start, goal.target)[month]!;
  const dim = daysInMonth(goal.year, month);
  return tidy(from + ((to - from) * Number(day.slice(8, 10))) / dim);
}

/** Parses what the person typed ("12,5", " 1 000.5 "); null when it is not a number. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(/\s/g, "").replace(",", ".");
  if (t === "" || !/^-?\d*\.?\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Years offered by default: this year, but from December the next one (the old one is nearly over). */
export function defaultPlanYear(now = new Date()): number {
  return now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear();
}
