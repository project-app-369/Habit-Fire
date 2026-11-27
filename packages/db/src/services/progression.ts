import { and, count, eq, isNotNull } from "drizzle-orm";
import {
  ACHIEVEMENTS,
  calculateLevelFromXp,
  findNewAchievements,
  type AttributeTag,
  type AttributeXp,
} from "@habit-fire/core";
import type { Executor, Tx } from "../client.js";
import { achievements, completionLogs, dailyFlames, playerProfiles, userQuests } from "../schema.js";
import type { ProfileRow } from "./day.js";

/** Adds (or with negative values removes) XP and Sparks, keeping level and attributes in sync. */
export async function applyRewards(
  tx: Tx,
  profile: ProfileRow,
  change: { xp: number; sparks: number; attribute?: AttributeTag },
): Promise<{ profile: ProfileRow; leveledUp: boolean }> {
  const totalXp = Math.max(0, profile.totalXp + change.xp);
  const sparksBalance = Math.max(0, profile.sparksBalance + change.sparks);
  const level = calculateLevelFromXp(totalXp).level;
  const attributeXp: AttributeXp = { ...profile.attributeXp };
  if (change.attribute) {
    attributeXp[change.attribute] = Math.max(0, (attributeXp[change.attribute] ?? 0) + change.xp);
  }
  const [updated] = await tx
    .update(playerProfiles)
    .set({ totalXp, sparksBalance, level, attributeXp, updatedAt: new Date() })
    .where(eq(playerProfiles.userId, profile.userId))
    .returning();
  return { profile: updated!, leveledUp: level > profile.level };
}

export async function playerStats(db: Executor, profile: ProfileRow) {
  const byType = await db
    .select({ entityType: completionLogs.entityType, n: count() })
    .from(completionLogs)
    .where(eq(completionLogs.userId, profile.userId))
    .groupBy(completionLogs.entityType);
  const [inferno] = await db
    .select({ n: count() })
    .from(dailyFlames)
    .where(and(eq(dailyFlames.userId, profile.userId), eq(dailyFlames.stage, "inferno")));
  const [quests] = await db
    .select({ n: count() })
    .from(userQuests)
    .where(and(eq(userQuests.userId, profile.userId), isNotNull(userQuests.completedAt)));
  return {
    level: profile.level,
    longestStreak: profile.longestStreak,
    totalTasksCompleted: Number(byType.find((r) => r.entityType === "task")?.n ?? 0),
    totalHabitCompletions: Number(byType.find((r) => r.entityType === "habit")?.n ?? 0),
    infernoDays: Number(inferno?.n ?? 0),
    questsCompleted: Number(quests?.n ?? 0),
  };
}

/** Unlocks any newly earned achievements and pays their Sparks. */
export async function unlockAchievements(tx: Tx, profile: ProfileRow, now: Date) {
  const owned = await tx.query.achievements.findMany({ where: eq(achievements.userId, profile.userId) });
  const stats = await playerStats(tx, profile);
  const fresh = findNewAchievements(
    stats,
    owned.map((a) => a.key),
  );
  if (fresh.length === 0) return { profile, unlocked: [] as typeof ACHIEVEMENTS[number][] };
  await tx
    .insert(achievements)
    .values(fresh.map((a) => ({ userId: profile.userId, key: a.key, unlockedAt: now })))
    .onConflictDoNothing();
  const sparks = fresh.reduce((sum, a) => sum + a.rewardSparks, 0);
  const result = await applyRewards(tx, profile, { xp: 0, sparks });
  return { profile: result.profile, unlocked: fresh };
}
