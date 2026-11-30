import { diffDays } from "./calendar.js";

// ---------------------------------------------------------------- chapter plan

/**
 * The first five chapters come prefilled (about 91 days in all), each with a
 * length and criteria the app can measure. From chapter 6 the user writes the
 * chapter themselves: its name, what it means and how to tell it is done.
 *
 * Inspired by (ideas only, nothing quoted): Atomic Habits (James Clear), Tiny
 * Habits (BJ Fogg), Deep Work (Cal Newport), The War of Art (Steven Pressfield),
 * Grit (Angela Duckworth), Mindset (Carol Dweck), Man's Search for Meaning
 * (Viktor Frankl).
 */

export type CriterionKind =
  | "setup" // the four setup answers written
  | "habits" // active habits
  | "tiny_habits" // habits under two minutes (easy effort, a minimum version, or ≤2 min)
  | "active_days" // days with a check-in since the chapter started
  | "streak" // best current habit streak
  | "task_rate" // % of the chapter's tasks completed
  | "priority_rate" // % of the chapter's priority tasks (MIT or high priority) completed
  | "cues" // % of habits with a time of day set
  | "pomodoros" // full focus blocks
  | "focus_week" // focus minutes per week (average over the chapter's weeks)
  | "comeback" // missed one or two days and came back
  | "habit_rate" // % of due habit days done
  | "reflection" // a written look back
  | "free"; // the user's own words, ticked by hand

export const CRITERION_KINDS: readonly CriterionKind[] = [
  "setup",
  "habits",
  "tiny_habits",
  "active_days",
  "streak",
  "task_rate",
  "priority_rate",
  "cues",
  "pomodoros",
  "focus_week",
  "comeback",
  "habit_rate",
  "reflection",
  "free",
];

/** What the user can pick when writing their own chapter. */
export const CUSTOM_CRITERION_KINDS: readonly CriterionKind[] = ["focus_week", "task_rate", "streak", "active_days", "habit_rate", "pomodoros", "free"];

export type CriterionUnit = "count" | "days" | "pct" | "min";

export interface CriterionMeta {
  unit: CriterionUnit;
  min: number;
  max: number;
  step: number;
  /** Default target when added to a custom chapter. */
  initial: number;
  /** Ticked by hand or by writing, not counted from activity. */
  manual?: boolean;
}

export const CRITERION_META: Record<CriterionKind, CriterionMeta> = {
  setup: { unit: "count", min: 4, max: 4, step: 1, initial: 4 },
  habits: { unit: "count", min: 1, max: 10, step: 1, initial: 1 },
  tiny_habits: { unit: "count", min: 1, max: 5, step: 1, initial: 1 },
  active_days: { unit: "days", min: 1, max: 365, step: 1, initial: 10 },
  streak: { unit: "days", min: 1, max: 365, step: 1, initial: 7 },
  task_rate: { unit: "pct", min: 10, max: 100, step: 5, initial: 70 },
  priority_rate: { unit: "pct", min: 10, max: 100, step: 5, initial: 75 },
  cues: { unit: "pct", min: 10, max: 100, step: 10, initial: 100 },
  pomodoros: { unit: "count", min: 1, max: 500, step: 1, initial: 10 },
  focus_week: { unit: "min", min: 10, max: 1500, step: 10, initial: 150 },
  comeback: { unit: "count", min: 1, max: 10, step: 1, initial: 1 },
  habit_rate: { unit: "pct", min: 10, max: 100, step: 5, initial: 75 },
  reflection: { unit: "count", min: 1, max: 1, step: 1, initial: 1, manual: true },
  free: { unit: "count", min: 1, max: 1, step: 1, initial: 1, manual: true },
};

/** Rates need a few items before they mean anything. */
export const MIN_RATE_SAMPLE = 3;
/** A quick return: back within this many days after the last active day (one or two days missed). */
export const QUICK_RETURN_DAYS = 3;
export const MAX_CRITERIA = 6;
/** Chapters after this number have no template: the user defines them. */
export const TEMPLATE_CHAPTERS = 5;

export interface ChapterCriterion {
  id: string;
  kind: CriterionKind;
  target: number;
  /** The user's own words for a "free" criterion. */
  label?: string;
  /** A "free" criterion the user ticked. */
  done?: boolean;
  /** First day the criterion was met. Once set it stays met, so progress only moves forward. */
  metOn?: string | null;
}

export type ChapterTemplateKey = "foundation" | "tiny" | "system" | "deep" | "grit";

export interface ChapterTemplate {
  key: ChapterTemplateKey;
  number: number;
  lengthDays: number;
  criteria: readonly { kind: CriterionKind; target: number }[];
  /** Books the chapter draws its ideas from (titles only). */
  inspiredBy: readonly string[];
}

export const CHAPTER_TEMPLATES: readonly ChapterTemplate[] = [
  {
    key: "foundation",
    number: 1,
    lengthDays: 7,
    criteria: [
      { kind: "setup", target: 4 },
      { kind: "habits", target: 1 },
      { kind: "active_days", target: 5 },
    ],
    inspiredBy: ["Man's Search for Meaning", "Atomic Habits"],
  },
  {
    key: "tiny",
    number: 2,
    lengthDays: 14,
    criteria: [
      { kind: "tiny_habits", target: 1 },
      { kind: "active_days", target: 10 },
      { kind: "streak", target: 7 },
    ],
    inspiredBy: ["Tiny Habits", "Atomic Habits"],
  },
  {
    key: "system",
    number: 3,
    lengthDays: 21,
    criteria: [
      { kind: "task_rate", target: 70 },
      { kind: "streak", target: 14 },
      { kind: "cues", target: 100 },
    ],
    inspiredBy: ["Atomic Habits", "Mindset"],
  },
  {
    key: "deep",
    number: 4,
    lengthDays: 21,
    criteria: [
      { kind: "pomodoros", target: 10 },
      { kind: "focus_week", target: 150 },
      { kind: "priority_rate", target: 75 },
    ],
    inspiredBy: ["Deep Work", "The War of Art"],
  },
  {
    key: "grit",
    number: 5,
    lengthDays: 28,
    criteria: [
      { kind: "comeback", target: 1 },
      { kind: "streak", target: 21 },
      { kind: "habit_rate", target: 75 },
      { kind: "reflection", target: 1 },
    ],
    inspiredBy: ["Grit", "Mindset", "The War of Art"],
  },
];

export function chapterTemplate(key: string | null | undefined): ChapterTemplate | null {
  return CHAPTER_TEMPLATES.find((t) => t.key === key) ?? null;
}

/** Template offered for the next chapter number, or null from chapter 6 on. */
export function templateForNumber(n: number): ChapterTemplate | null {
  return CHAPTER_TEMPLATES.find((t) => t.number === n) ?? null;
}

export function clampTarget(kind: CriterionKind, target: number): number {
  const m = CRITERION_META[kind];
  return Math.max(m.min, Math.min(m.max, Math.round(target)));
}

// ---------------------------------------------------------------- measuring

/** Everything the criteria are measured from, counted since the chapter started. */
export interface ChapterMetrics {
  setupAnswers: number;
  habits: number;
  tinyHabits: number;
  activeDays: number;
  bestStreak: number;
  tasksTotal: number;
  tasksDone: number;
  priorityTotal: number;
  priorityDone: number;
  cuedHabits: number;
  pomodoros: number;
  focusMinutes: number;
  /** Days since the chapter started, today included. */
  daysIn: number;
  quickReturns: number;
  habitDueDays: number;
  habitDoneDays: number;
  hasReflection: boolean;
}

const pct = (done: number, total: number) => (total >= MIN_RATE_SAMPLE ? Math.round((done / total) * 100) : 0);

/** Current value of one criterion, in its own unit. */
export function criterionValue(c: Pick<ChapterCriterion, "kind" | "done">, x: ChapterMetrics): number {
  switch (c.kind) {
    case "setup":
      return x.setupAnswers;
    case "habits":
      return x.habits;
    case "tiny_habits":
      return x.tinyHabits;
    case "active_days":
      return x.activeDays;
    case "streak":
      return x.bestStreak;
    case "task_rate":
      return pct(x.tasksDone, x.tasksTotal);
    case "priority_rate":
      return pct(x.priorityDone, x.priorityTotal);
    case "cues":
      return x.habits > 0 ? Math.round((x.cuedHabits / x.habits) * 100) : 0;
    case "pomodoros":
      return x.pomodoros;
    case "focus_week":
      return Math.round(x.focusMinutes / Math.max(1, Math.ceil(x.daysIn / 7)));
    case "comeback":
      return x.quickReturns;
    case "habit_rate":
      return pct(x.habitDoneDays, x.habitDueDays);
    case "reflection":
      return x.hasReflection ? 1 : 0;
    case "free":
      return c.done ? 1 : 0;
  }
}

export interface CriterionStatus extends ChapterCriterion {
  value: number;
  met: boolean;
  /** Met for the first time on this evaluation (store metOn). */
  newlyMet: boolean;
}

/**
 * Measures every criterion. A criterion met once stays met (metOn is kept), so a
 * dip in a rate or a broken streak never takes the chapter backwards.
 */
export function evaluateCriteria(criteria: readonly ChapterCriterion[], x: ChapterMetrics, today: string): CriterionStatus[] {
  return criteria.map((c) => {
    const value = criterionValue(c, x);
    const reached = value >= c.target;
    // A free criterion the user unticks again is not met any more.
    const sticky = c.kind !== "free" && Boolean(c.metOn);
    const met = reached || sticky;
    return { ...c, value, met, metOn: met ? (c.metOn ?? today) : null, newlyMet: met && !c.metOn };
  });
}

export function criteriaProgress(list: readonly { met: boolean }[]): { value: number; target: number; ratio: number; met: boolean } {
  const target = Math.max(1, list.length);
  const value = list.filter((c) => c.met).length;
  return { value, target, ratio: Math.min(1, value / target), met: list.length > 0 && value >= list.length };
}

/** Returns within QUICK_RETURN_DAYS after a missed day, from ascending active dates. */
export function quickReturns(activeDates: readonly string[]): number {
  let n = 0;
  for (let i = 1; i < activeDates.length; i++) {
    const gap = diffDays(activeDates[i - 1]!, activeDates[i]!);
    if (gap >= 2 && gap <= QUICK_RETURN_DAYS) n++;
  }
  return n;
}

/** A habit counts as tiny when it is easy, has a minimum version, or takes two minutes or less. */
export function isTinyHabit(h: { effort: string; minimumValue: number | null; trackingType: string; targetValue: number }): boolean {
  return h.effort === "easy" || h.minimumValue != null || (h.trackingType === "duration" && h.targetValue <= 2);
}

// ---------------------------------------------------------------- your reason

/** Days away (no app open) after which the next open shows the user's own reason. */
export const REASON_AWAY_DAYS = [2, 4, 7] as const;

/** 0 = not away long enough, 1 = 2-3 days, 2 = 4-6 days, 3 = a week or more. */
export function reasonLevel(daysAway: number): 0 | 1 | 2 | 3 {
  if (daysAway >= REASON_AWAY_DAYS[2]) return 3;
  if (daysAway >= REASON_AWAY_DAYS[1]) return 2;
  if (daysAway >= REASON_AWAY_DAYS[0]) return 1;
  return 0;
}

export interface ChapterAnswers {
  /** Who I am now. */
  selfNow: string;
  /** What I want. */
  want: string;
  /** Who or what I want to become (the chapter's identity). */
  identity: string;
  /** Why I want to change. */
  why: string;
}

export function answersCount(a: Partial<ChapterAnswers>): number {
  return [a.selfNow, a.want, a.identity, a.why].filter((v) => (v ?? "").trim().length > 0).length;
}
