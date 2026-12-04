import { addDays, diffDays, weekStartOf, weekdayOf } from "./calendar.js";

/** 0 = none, 1 = low, 2 = medium, 3 = high. */
export const TASK_PRIORITIES = [0, 1, 2, 3] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const PRIORITY_LABELS: Record<TaskPriority, string> = { 0: "None", 1: "Low", 2: "Medium", 3: "High" };

export const REPEAT_RULES = ["daily", "weekdays", "weekly", "monthly"] as const;
export type RepeatRule = (typeof REPEAT_RULES)[number];
export const REPEAT_LABELS: Record<RepeatRule, string> = {
  daily: "Every day",
  weekdays: "Weekdays",
  weekly: "Every week",
  monthly: "Every month",
};

export const DEFAULT_POMODORO_MINUTES = 25;
/** Break after each finished pomodoro unless the user picked another length (users.break_minutes). */
export const DEFAULT_BREAK_MINUTES = 5;
export const SHORT_BREAK_MINUTES = DEFAULT_BREAK_MINUTES;
export const MIN_BREAK_MINUTES = 1;
export const MAX_BREAK_MINUTES = 30;
/** Long break after every 4th pomodoro unless the user picked another length (users.long_break_minutes). */
export const DEFAULT_LONG_BREAK_MINUTES = 20;
export const LONG_BREAK_MINUTES = DEFAULT_LONG_BREAK_MINUTES;
export const MIN_LONG_BREAK_MINUTES = 5;
export const MAX_LONG_BREAK_MINUTES = 60;
/** A long break follows every Nth finished pomodoro. */
export const LONG_BREAK_EVERY = 4;

/** Length of the break that follows pomodoro number `cycle` (1-based): every 4th is the long break. */
export function breakMinutesAfter(
  cycle: number,
  breakMinutes: number = DEFAULT_BREAK_MINUTES,
  longBreakMinutes: number = DEFAULT_LONG_BREAK_MINUTES,
): { long: boolean; minutes: number } {
  const long = cycle > 0 && cycle % LONG_BREAK_EVERY === 0;
  return { long, minutes: long ? longBreakMinutes : breakMinutes };
}

/** Longest count-up (Reverse Pomodoro) session; it ends by itself here, matching the log limit. */
export const COUNT_UP_MAX_SEC = 4 * 3600;
/** Count-up earns one minute of break per this many minutes of focus (Flowtime 5:1). */
export const COUNT_UP_BREAK_RATIO = 5;

/**
 * Break earned by a count-up session: a fifth of the focus time, at least one minute and at most
 * the long break (25 min of focus → 5 min, 50 → 10).
 */
export function countUpBreakMinutes(focusSec: number, longBreakMinutes: number = DEFAULT_LONG_BREAK_MINUTES): { long: boolean; minutes: number } {
  const earned = Math.max(1, Math.round(focusSec / 60 / COUNT_UP_BREAK_RATIO));
  const minutes = Math.min(earned, Math.max(1, longBreakMinutes));
  return { long: minutes >= longBreakMinutes, minutes };
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

/** Next due date (YYYY-MM-DD) after `date` for a repeat rule. */
export function nextRepeatDate(date: string, rule: RepeatRule): string {
  switch (rule) {
    case "daily":
      return addDays(date, 1);
    case "weekdays": {
      let next = addDays(date, 1);
      while (weekdayOf(next) === "sat" || weekdayOf(next) === "sun") next = addDays(next, 1);
      return next;
    }
    case "weekly":
      return addDays(date, 7);
    case "monthly": {
      const [y, m, d] = date.split("-").map(Number) as [number, number, number];
      const ny = m === 12 ? y + 1 : y;
      const nm = m === 12 ? 1 : m + 1;
      const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
      return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, lastDay)).padStart(2, "0")}`;
    }
  }
}

/** Minimal task shape the list helpers need (works for DB rows and JSON from the API). */
export interface TaskLike {
  status: string;
  dueAt: string | Date | null;
  priority: number;
  estimatedPomodoros: number;
  completedPomodoros: number;
  pomodoroMinutes: number;
}

export const isOpenTask = (t: Pick<TaskLike, "status">) => t.status === "inbox" || t.status === "today" || t.status === "scheduled";

/** Time still planned for a task: unfinished pomodoros × pomodoro length. */
export function remainingMinutes(t: TaskLike): number {
  return Math.max(t.estimatedPomodoros - t.completedPomodoros, 0) * t.pomodoroMinutes;
}

export function formatMinutes(total: number): string {
  if (total <= 0) return "0m";
  const h = Math.floor(total / 60);
  const m = Math.round(total % 60);
  return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

export const SMART_LISTS = [
  { key: "today", label: "Today" },
  { key: "overdue", label: "Overdue" },
  { key: "tomorrow", label: "Tomorrow" },
  { key: "week", label: "This Week" },
  { key: "next7", label: "Next 7 Days" },
  { key: "inbox", label: "Inbox" },
  { key: "high", label: "High Priority" },
  { key: "medium", label: "Medium Priority" },
  { key: "low", label: "Low Priority" },
  { key: "planned", label: "Planned" },
  { key: "all", label: "All Open" },
  { key: "completed", label: "Completed" },
  { key: "extinguished", label: "Expired" },
] as const;
export type SmartListKey = (typeof SMART_LISTS)[number]["key"];

/** Lists that show closed tasks; everything else shows open tasks only. */
export const CLOSED_LISTS: readonly SmartListKey[] = ["completed", "extinguished"];

/**
 * `dayOf` turns a due timestamp into the viewer's local YYYY-MM-DD so the helpers
 * stay timezone-agnostic.
 */
export function matchesSmartList(t: TaskLike, key: SmartListKey, today: string, dayOf: (d: string | Date) => string): boolean {
  if (key === "completed") return t.status === "completed";
  if (key === "extinguished") return t.status === "extinguished";
  if (!isOpenTask(t)) return false;
  const due = t.dueAt ? dayOf(t.dueAt) : null;
  switch (key) {
    case "all":
      return true;
    case "today":
      return t.status === "today" || (due !== null && due <= today);
    case "overdue":
      return due !== null && due < today;
    case "tomorrow":
      return due === addDays(today, 1);
    case "week": {
      const end = addDays(weekStartOf(today), 6);
      return t.status === "today" || (due !== null && due <= end);
    }
    case "next7":
      return t.status === "today" || (due !== null && due <= addDays(today, 6));
    case "inbox":
      return t.status === "inbox" && due === null;
    case "planned":
      return due !== null;
    case "high":
      return t.priority === 3;
    case "medium":
      return t.priority === 2;
    case "low":
      return t.priority === 1;
  }
}

export interface TaskGroup<T> {
  key: string;
  label: string;
  overdue: boolean;
  tasks: T[];
  minutes: number;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAY_NAMES: Record<string, string> = { sun: "Sun", mon: "Mon", tue: "Tue", wed: "Wed", thu: "Thu", fri: "Fri", sat: "Sat" };

export function shortDate(date: string): string {
  const [, m, d] = date.split("-").map(Number) as [number, number, number];
  return `${MONTHS[m - 1]} ${d}`;
}

/** Friendly label for a due day relative to today ("Today", "Tomorrow", "Thu", "Dec 3", "Yesterday"). */
export function relativeDayLabel(date: string, today: string): string {
  const diff = diffDays(today, date);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1 && diff < 7) return WEEKDAY_NAMES[weekdayOf(date)]!;
  return shortDate(date);
}

const byPriorityThenDue = (a: TaskLike & { createdAt?: string | Date }, b: TaskLike & { createdAt?: string | Date }) =>
  b.priority - a.priority || String(a.dueAt ?? "~").localeCompare(String(b.dueAt ?? "~"));

/** Groups open tasks by due day: Overdue, Today, Tomorrow, each later day, then No date. */
export function groupTasksByDay<T extends TaskLike>(tasks: T[], today: string, dayOf: (d: string | Date) => string): TaskGroup<T>[] {
  const groups = new Map<string, TaskGroup<T>>();
  const put = (key: string, label: string, overdue: boolean, t: T) => {
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, label, overdue, tasks: [], minutes: 0 }));
    g.tasks.push(t);
    g.minutes += remainingMinutes(t);
  };
  for (const t of tasks) {
    const due = t.dueAt ? dayOf(t.dueAt) : null;
    if (due && due < today) put("0-overdue", "Overdue", true, t);
    else if (due) put(`1-${due}`, relativeDayLabel(due, today), false, t);
    else if (t.status === "today") put(`1-${today}`, "Today", false, t);
    else put("9-none", "No date", false, t);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, g]) => ({ ...g, tasks: g.tasks.sort(byPriorityThenDue) }));
}

/** Parses quick-add shorthand: `!1`-`!3` (or !low/!med/!high) priority, `*N` pomodoros, `#tag`. */
export function parseQuickAdd(input: string): { title: string; priority?: TaskPriority; pomodoros?: number; tags: string[] } {
  let priority: TaskPriority | undefined;
  let pomodoros: number | undefined;
  const tags: string[] = [];
  const words = input.split(/\s+/).filter((w) => {
    const p = /^!(1|2|3|low|med|medium|high)$/i.exec(w);
    if (p) {
      const v = p[1]!.toLowerCase();
      priority = (v === "low" ? 1 : v.startsWith("med") ? 2 : v === "high" ? 3 : Number(v)) as TaskPriority;
      return false;
    }
    const n = /^\*(\d{1,2})$/.exec(w);
    if (n) {
      pomodoros = Math.min(Number(n[1]), 50);
      return false;
    }
    const tag = /^#([\p{L}\p{N}_-]{1,30})$/u.exec(w);
    if (tag) {
      tags.push(tag[1]!.toLowerCase());
      return false;
    }
    return true;
  });
  return { title: words.join(" ").trim(), priority, pomodoros, tags };
}
