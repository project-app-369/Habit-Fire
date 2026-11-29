import { STREAK_MILESTONES } from "@habit-fire/motion/constants";
import type { CompletionResult, TodayState } from "@/lib/api";
import { bossKeyFromTitle } from "../GameArt";
import type { Celebration } from "./CelebrationProvider";

/** Big moments in one completion response: a boss quest finished, a new level. */
export function celebrationsFromResult(res: CompletionResult): Celebration[] {
  const out: Celebration[] = [];
  for (const q of res.questsCompleted) {
    const bossKey = bossKeyFromTitle(q.title);
    if (bossKey) out.push({ kind: "boss", bossKey, bossName: q.title.replace(/^Weekly Boss:\s*/, "").replace(/\s*\(.*\)$/, "") });
  }
  if (res.leveledUp) out.push({ kind: "level", level: res.level });
  return out;
}

/** Moments seen by comparing today's state before and after a completion: perfect day, streak milestone. */
export function celebrationsFromStateChange(before: TodayState | null, after: TodayState): Celebration[] {
  if (!before) return [];
  const out: Celebration[] = [];
  const wasPerfect = before.flame.dueCount > 0 && before.flame.completedCount >= before.flame.dueCount;
  const isPerfect = after.flame.dueCount > 0 && after.flame.completedCount >= after.flame.dueCount;
  if (isPerfect && !wasPerfect) out.push({ kind: "perfect", done: after.flame.completedCount });
  const s = after.streakIncludingToday;
  if (s > before.streakIncludingToday && (STREAK_MILESTONES as readonly number[]).includes(s)) out.push({ kind: "streak", days: s });
  return out;
}
