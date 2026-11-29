import { getTrait } from "@habit-fire/core";
import { STREAK_MILESTONES } from "@habit-fire/motion/constants";
import type { CompletionResult, TodayState } from "@/lib/api";
import type { Celebration } from "./CelebrationProvider";

/** Big moments in one completion response: a trait evolving, a trait level, a new personal level. */
export function celebrationsFromResult(res: CompletionResult): Celebration[] {
  const out: Celebration[] = [];
  for (const g of res.traitGains) {
    if (g.evolvedTo) out.push({ kind: "evolution", trait: g.trait, tier: g.evolvedTo.tier, tierName: g.evolvedTo.name });
    else if (g.leveledUp) out.push({ kind: "trait", trait: g.trait, level: g.level, tier: g.tier });
  }
  if (res.leveledUp) out.push({ kind: "level", level: res.level });
  return out.slice(0, 3);
}

/** Moments seen by comparing today's state before and after a completion: complete day, streak milestone. */
export function celebrationsFromStateChange(before: TodayState | null, after: TodayState): Celebration[] {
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
    out.push({ kind: "perfect", done: after.day.completedCount, colors });
  }
  const s = after.streakIncludingToday;
  if (s > before.streakIncludingToday && (STREAK_MILESTONES as readonly number[]).includes(s)) out.push({ kind: "streak", days: s });
  return out;
}
