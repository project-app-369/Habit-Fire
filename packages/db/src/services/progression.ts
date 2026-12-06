import { and, count, eq, gte, isNotNull } from "drizzle-orm";
import {
  addDays,
  calculateLevelFromXp,
  evaluateTrait,
  findNewBadges,
  getBadge,
  getTrait,
  isTraitKey,
  tierDef,
  traitBadgesUpTo,
  traitConsistency,
  traitLevelReward,
  TRAIT_KEYS,
  type BadgeDef,
  type TraitKey,
  type TraitStatus,
  type TraitXp,
} from "@habit-fire/core";
import type { Executor, Tx } from "../client.js";
import { badges, chapters, completionLogs, dailyRecords, playerProfiles, traitProgress, userQuests } from "../schema.js";
import type { ProfileRow } from "./day.js";

/** Adds (or with negative values removes) overall XP and coins, keeping the personal level in sync. */
export async function applyRewards(
  tx: Tx,
  profile: ProfileRow,
  change: { xp: number; coins: number },
): Promise<{ profile: ProfileRow; leveledUp: boolean }> {
  const totalXp = Math.max(0, profile.totalXp + change.xp);
  const coins = Math.max(0, profile.coins + change.coins);
  const level = calculateLevelFromXp(totalXp).level;
  const [updated] = await tx
    .update(playerProfiles)
    .set({ totalXp, coins, level, updatedAt: new Date() })
    .where(eq(playerProfiles.userId, profile.userId))
    .returning();
  return { profile: updated!, leveledUp: level > profile.level };
}

/** Days of history needed to judge the longest evolution gate (12 consistent weeks) plus slack. */
export const TRAIT_LOOKBACK_DAYS = 120;

/** Distinct active dates per trait over the lookback window. */
export async function loadTraitActivity(db: Executor, userId: string, today: string): Promise<Map<TraitKey, Set<string>>> {
  const rows = await db
    .select({ date: completionLogs.logicalDate, traits: completionLogs.traits })
    .from(completionLogs)
    .where(and(eq(completionLogs.userId, userId), gte(completionLogs.logicalDate, addDays(today, -TRAIT_LOOKBACK_DAYS))));
  const out = new Map<TraitKey, Set<string>>();
  for (const r of rows) {
    for (const t of r.traits) {
      if (!isTraitKey(t)) continue;
      if (!out.has(t)) out.set(t, new Set());
      out.get(t)!.add(r.date);
    }
  }
  return out;
}

export type TraitRow = typeof traitProgress.$inferSelect;

export async function loadTraitRows(db: Executor, userId: string): Promise<Map<TraitKey, TraitRow>> {
  const rows = await db.query.traitProgress.findMany({ where: eq(traitProgress.userId, userId) });
  return new Map(rows.filter((r) => isTraitKey(r.trait)).map((r) => [r.trait as TraitKey, r]));
}

/** Status of every trait (XP, visible level, tier, gate) from stored rows and recent activity. */
export function traitStatuses(rows: Map<TraitKey, TraitRow>, activity: Map<TraitKey, Set<string>>, today: string): Record<TraitKey, TraitStatus> {
  const out = {} as Record<TraitKey, TraitStatus>;
  for (const key of TRAIT_KEYS) {
    const row = rows.get(key);
    out[key] = evaluateTrait(row?.xp ?? 0, row?.tier ?? 0, traitConsistency({ activeDates: activity.get(key) ?? [], today }));
  }
  return out;
}

export interface TraitGain {
  trait: TraitKey;
  name: string;
  xp: number;
  level: number;
  leveledUp: boolean;
  /** Evolution tier after this change. */
  tier: number;
  /** Set when this change evolved the trait into a new tier. */
  evolvedTo: { tier: number; name: string } | null;
  /** True when XP is banked behind an evolution gate. */
  gated: boolean;
}

/**
 * Applies per-trait XP (negative to take it back on undo). Gains pay coins for each new
 * visible level and for evolving into a new tier (with its badge); tiers and paid levels
 * are remembered, so undo/redo can't farm rewards and evolutions are never lost.
 * Call after the completion log row is written so today's activity counts toward gates.
 */
export async function applyTraitXp(tx: Tx, userId: string, today: string, traitXp: TraitXp, now: Date) {
  const entries = (Object.entries(traitXp) as [TraitKey, number][]).filter(([k, v]) => isTraitKey(k) && v);
  if (entries.length === 0) return { gains: [] as TraitGain[], coins: 0, badgeXp: 0, badges: [] as BadgeDef[] };

  const rows = await loadTraitRows(tx, userId);
  const activity = await loadTraitActivity(tx, userId, today);
  const gains: TraitGain[] = [];
  const newBadges: BadgeDef[] = [];
  let coins = 0;
  let badgeXp = 0;

  for (const [trait, delta] of entries) {
    const row = rows.get(trait);
    const xp = Math.max(0, (row?.xp ?? 0) + delta);
    const storedTier = row?.tier ?? 0;
    const rewardedLevel = row?.rewardedLevel ?? 1;
    const status = evaluateTrait(xp, storedTier, traitConsistency({ activeDates: activity.get(trait) ?? [], today }));

    let nextRewarded = rewardedLevel;
    if (delta > 0 && status.level.level > rewardedLevel) {
      for (let l = rewardedLevel + 1; l <= status.level.level; l++) coins += traitLevelReward(l);
      nextRewarded = status.level.level;
    }
    const evolved = delta > 0 && status.tier > storedTier;
    const tier = evolved ? status.tier : storedTier;
    if (evolved) {
      for (let t = storedTier + 1; t <= status.tier; t++) coins += tierDef(t).rewardCoins;
      const keys = traitBadgesUpTo(trait, status.tier).slice(storedTier);
      if (keys.length > 0) {
        const inserted = await tx
          .insert(badges)
          .values(keys.map((key) => ({ userId, key, unlockedAt: now })))
          .onConflictDoNothing()
          .returning({ key: badges.key });
        for (const b of inserted) {
          const def = getBadge(b.key);
          if (def) {
            newBadges.push(def);
            badgeXp += def.rewardXp;
          }
        }
      }
    }

    await tx
      .insert(traitProgress)
      .values({ userId, trait, xp, tier, rewardedLevel: nextRewarded, evolvedAt: evolved ? now : null, updatedAt: now })
      .onConflictDoUpdate({
        target: [traitProgress.userId, traitProgress.trait],
        set: { xp, tier, rewardedLevel: nextRewarded, ...(evolved ? { evolvedAt: now } : {}), updatedAt: now },
      });

    gains.push({
      trait,
      name: getTrait(trait)!.short,
      xp: delta,
      level: status.level.level,
      leveledUp: nextRewarded > rewardedLevel,
      tier,
      evolvedTo: evolved ? { tier: status.tier, name: tierDef(status.tier).name } : null,
      gated: status.gated,
    });
  }
  return { gains, coins, badgeXp, badges: newBadges };
}

export async function playerStats(db: Executor, profile: ProfileRow) {
  const [byType, complete, quests, traits, chaptersDone] = await Promise.all([
    db
      .select({ entityType: completionLogs.entityType, n: count() })
      .from(completionLogs)
      .where(eq(completionLogs.userId, profile.userId))
      .groupBy(completionLogs.entityType),
    db
      .select({ n: count() })
      .from(dailyRecords)
      .where(and(eq(dailyRecords.userId, profile.userId), eq(dailyRecords.rhythm, "complete"))),
    db
      .select({ n: count() })
      .from(userQuests)
      .where(and(eq(userQuests.userId, profile.userId), isNotNull(userQuests.completedAt))),
    db.query.traitProgress.findMany({ where: eq(traitProgress.userId, profile.userId) }),
    db
      .select({ n: count() })
      .from(chapters)
      .where(and(eq(chapters.userId, profile.userId), eq(chapters.status, "completed"))),
  ]);
  return {
    level: profile.level,
    totalXp: profile.totalXp,
    longestStreak: profile.longestStreak,
    totalTasksCompleted: Number(byType.find((r) => r.entityType === "task")?.n ?? 0),
    totalHabitCompletions: Number(byType.find((r) => r.entityType === "habit")?.n ?? 0),
    completeDays: Number(complete[0]?.n ?? 0),
    questsCompleted: Number(quests[0]?.n ?? 0),
    traitsDeveloped: traits.filter((t) => t.tier >= 1).length,
    highestTier: traits.reduce((m, t) => Math.max(m, t.tier), 0),
    chaptersCompleted: Number(chaptersDone[0]?.n ?? 0),
    comebacks: profile.comebacks,
  };
}

/** Unlocks any newly earned global badges and pays their coins. */
export async function unlockBadges(tx: Tx, profile: ProfileRow, now: Date) {
  const owned = await tx.query.badges.findMany({ where: eq(badges.userId, profile.userId) });
  const stats = await playerStats(tx, profile);
  const fresh = findNewBadges(
    stats,
    owned.map((a) => a.key),
  );
  if (fresh.length === 0) return { profile, unlocked: [] as BadgeDef[] };
  await tx
    .insert(badges)
    .values(fresh.map((a) => ({ userId: profile.userId, key: a.key, unlockedAt: now })))
    .onConflictDoNothing();
  const coins = fresh.reduce((sum, a) => sum + a.rewardCoins, 0);
  const xp = fresh.reduce((sum, a) => sum + a.rewardXp, 0);
  const result = await applyRewards(tx, profile, { xp, coins });
  return { profile: result.profile, unlocked: fresh };
}
