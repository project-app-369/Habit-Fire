import { getTrait, traitName, type Messages } from "@habit-fire/core";
import { STREAK_MILESTONES } from "@habit-fire/motion/constants";
import type { CompletionResult, TodayState } from "@/lib/api";
import type { Celebration } from "./CelebrationProvider";

/**
 * Milestones in one completion response get the full clip: a trait evolving, a new personal
 * level, a return after a slip. Everyday progress (a trait level) stays a quiet toast, so light
 * and motion keep their meaning.
 */
export function celebrationsFromResult(res: CompletionResult): Celebration[] {
  const out: Celebration[] = [];
  if (res.comeback) out.push({ kind: "comeback", daysAway: res.comeback.daysAway, count: res.comeback.count });
  for (const g of res.traitGains) {
    if (g.evolvedTo) out.push({ kind: "evolution", trait: g.trait, tier: g.evolvedTo.tier, tierName: g.evolvedTo.name });
  }
  if (res.leveledUp) out.push({ kind: "level", level: res.level });
  return out.slice(0, 3);
}

/** Everyday progress worth a line of text, not a clip. */
export function quietNotes(m: Messages, res: CompletionResult): string[] {
  const notes = res.traitGains.filter((g) => g.leveledUp && !g.evolvedTo).map((g) => m.toasts.traitLevel(traitName(m, g.trait), g.level));
  if (res.chapterGoalReached) notes.push(m.toasts.chapterGoal(res.chapterGoalReached.title));
  return notes;
}

/**
 * Moments seen by comparing today's state before and after a completion: a streak milestone,
 * and a complete day. Complete days only get the clip when they are a milestone themselves
 * (the first one, the seventh); otherwise `onQuiet` gets a short note.
 */
export function celebrationsFromStateChange(
  m: Messages,
  before: TodayState | null,
  after: TodayState,
  milestoneDay = false,
  onQuiet?: (text: string) => void,
): Celebration[] {
  if (!before) return [];
  const out: Celebration[] = [];
  const wasComplete = before.day.dueCount > 0 && before.day.completedCount >= before.day.dueCount;
  const isComplete = after.day.dueCount > 0 && after.day.completedCount >= after.day.dueCount;
  if (isComplete && !wasComplete) {
    const colors = after.traits
      .filter((t) => t.thisWeekDays > 0)
      .map((t) => getTrait(t.key)?.color)
      .filter((c): c is string => !!c)
      .slice(0, 4);
    if (milestoneDay) out.push({ kind: "perfect", done: after.day.completedCount, colors });
    else onQuiet?.(m.toasts.completeDay(after.day.completedCount));
  }
  const s = after.streakIncludingToday;
  if (s > before.streakIncludingToday && (STREAK_MILESTONES as readonly number[]).includes(s)) out.push({ kind: "streak", days: s });
  return out;
}
