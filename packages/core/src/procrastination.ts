import { diffDays } from "./calendar.js";

/** How cold the pile of open tasks is: 0 is warm, 100 is frozen. */
export const COLD_LEVELS = ["warm", "cool", "cold", "frozen"] as const;
export type ColdLevel = (typeof COLD_LEVELS)[number];

/** Lowest score of each level. */
export const COLD_LEVEL_FROM: Record<ColdLevel, number> = { warm: 0, cool: 20, cold: 45, frozen: 70 };

export function coldLevel(score: number): ColdLevel {
  if (score >= COLD_LEVEL_FROM.frozen) return "frozen";
  if (score >= COLD_LEVEL_FROM.cold) return "cold";
  if (score >= COLD_LEVEL_FROM.cool) return "cool";
  return "warm";
}

/** One open task as the score reads it; days are the user's local YYYY-MM-DD. */
export interface ColdTaskInput {
  id: string;
  title: string;
  icon?: string | null;
  priority: number;
  dueDay: string | null;
  /** Day the task was last opened, edited or worked on. */
  touchedDay: string;
  postponedCount: number;
}

export interface ColdTask {
  id: string;
  title: string;
  icon: string | null;
  /** 0-100: how cold this one task is. */
  cold: number;
  overdueDays: number;
  idleDays: number;
  postponedCount: number;
}

export interface ColdStone {
  /** 0-100 procrastination score. */
  score: number;
  level: ColdLevel;
  /** Open tasks past their due day. */
  overdue: number;
  /** Open tasks moved to a later day at least once. */
  postponed: number;
  /** The coldest open tasks, coldest first (only tasks with some cold). */
  coldest: ColdTask[];
}

/** An overdue day costs this much of a task's cold, up to the cap. */
const OVERDUE_PER_DAY = 6;
const OVERDUE_CAP = 60;
/** Each time a task's day was moved later. */
const POSTPONE_EACH = 8;
const POSTPONE_CAP = 25;
/** A task nobody touched for this many days starts to cool, then loses this much per day. */
const IDLE_GRACE_DAYS = 3;
const IDLE_PER_DAY = 2.5;
const IDLE_CAP = 25;
/** One task alone never freezes the whole score: it counts for at most this share. */
const SHARE = 0.6;

/** How cold one open task is, 0-100: late days, repeated postponing and being left alone, weighted by priority. */
export function taskCold(t: ColdTaskInput, today: string): ColdTask {
  const overdueDays = t.dueDay && t.dueDay < today ? diffDays(t.dueDay, today) : 0;
  const idleDays = Math.max(0, diffDays(t.touchedDay, today));
  const late = Math.min(OVERDUE_CAP, overdueDays * OVERDUE_PER_DAY);
  const moved = Math.min(POSTPONE_CAP, Math.max(0, t.postponedCount) * POSTPONE_EACH);
  const idle = Math.min(IDLE_CAP, Math.max(0, idleDays - IDLE_GRACE_DAYS) * IDLE_PER_DAY);
  const weight = 1 + Math.min(3, Math.max(0, t.priority)) * 0.1;
  return {
    id: t.id,
    title: t.title,
    icon: t.icon ?? null,
    cold: Math.min(100, Math.round((late + moved + idle) * weight)),
    overdueDays,
    idleDays,
    postponedCount: Math.max(0, t.postponedCount),
  };
}

/**
 * Procrastination score ("cold stone") for a list of open tasks. Each task cools by its own
 * lateness; the tasks combine so more cold tasks make a colder stone, with diminishing returns.
 */
export function coldStone(tasks: ColdTaskInput[], today: string, top = 3): ColdStone {
  const rated = tasks.map((t) => taskCold(t, today));
  const cooled = rated.filter((t) => t.cold > 0).sort((a, b) => b.cold - a.cold || b.overdueDays - a.overdueDays);
  const warm = cooled.reduce((acc, t) => acc * (1 - (t.cold / 100) * SHARE), 1);
  const score = Math.min(100, Math.round(100 * (1 - warm)));
  return {
    score,
    level: coldLevel(score),
    overdue: rated.filter((t) => t.overdueDays > 0).length,
    postponed: rated.filter((t) => t.postponedCount > 0).length,
    coldest: cooled.slice(0, top),
  };
}
