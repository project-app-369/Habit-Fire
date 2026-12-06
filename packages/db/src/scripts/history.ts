import { and, eq, lt } from "drizzle-orm";
import {
  diffDays,
  addDays,
  calculateDayRhythm,
  calculateLevelFromXp,
  evaluateTrait,
  isHabitDueOn,
  isTraitKey,
  settleDay,
  splitTraitXp,
  traitBadgesUpTo,
  traitConsistency,
  weekdayOf,
  type TraitKey,
} from "@habit-fire/core";
import type { Db } from "../client.js";
import { badges, completionLogs, dailyRecords, habitDayProgress, habits, playerProfiles, traitProgress } from "../schema.js";
import { logicalToday, loadUser } from "../services/day.js";

/** Small deterministic PRNG so every seed produces the same demo history. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Back-fills `days` of past activity for the demo user so the streak pages have something to show:
 * completions with trait XP, pomodoros on pomodoro habits, settled daily records, matching profile
 * streaks, and trait progress (tiers and badges). Each trait drifts on its own over the months so the
 * Traits screen shows real month-over-month changes: some traits rise lately, others fade.
 * Skips users who already have history before today.
 */
export async function seedDemoHistory(db: Db, userId: string, days = 240, now = new Date()) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const start = addDays(today, -days);

  const older = await db.query.dailyRecords.findFirst({
    where: and(eq(dailyRecords.userId, userId), lt(dailyRecords.logicalDate, today)),
  });
  if (older) return false;

  const createdAt = new Date(`${start}T00:00:00Z`);
  await db.update(habits).set({ createdAt }).where(eq(habits.userId, userId));
  const list = await db.query.habits.findMany({ where: eq(habits.userId, userId) });

  const rand = mulberry32(42);
  let state = { currentStreak: 0, longestStreak: 0, streakShields: 1 };
  let totalXp = 0;
  // A "mood" that drifts slowly so good and bad stretches cluster like real life.
  let mood = 0.7;

  const logs: (typeof completionLogs.$inferInsert)[] = [];
  const progress: (typeof habitDayProgress.$inferInsert)[] = [];
  const records: (typeof dailyRecords.$inferInsert)[] = [];
  const traitTotals = new Map<TraitKey, number>();
  const traitDates = new Map<TraitKey, Set<string>>();
  // How each trait's habits drift from the start of the history (-1 fading .. +1 rising).
  const drift: Partial<Record<TraitKey, number>> = { body: 0.9, discipline: 0.6, intellect: -0.5, connection: 0.8, creativity: -0.6, mind: 0.2, healthy: 0.5, career: -0.3 };

  for (let d = start; d < today; d = addDays(d, 1)) {
    // The mood walk settles over the last two months so the per-trait lean shows through.
    mood = diffDays(d, today) <= 60 ? 0.8 : Math.min(0.95, Math.max(0.15, mood + (rand() - 0.5) * 0.25));
    const weekend = ["sat", "sun"].includes(weekdayOf(d));
    const skipDay = rand() > mood + 0.15;
    const due = list.filter((h) => isHabitDueOn(h.frequencyRule, d));
    let completed = 0;

    for (const h of due) {
      const elapsed = (Date.parse(d) - Date.parse(start)) / (Date.parse(today) - Date.parse(start)); // 0..1
      const lean = drift[h.traits[0] as TraitKey] ?? 0;
      // Over the last two months each trait leans clearly one way, so 30-day trends point both ways.
      const age = diffDays(d, today);
      const chance = age <= 60 ? 0.6 * (1 + lean * (age <= 30 ? 0.5 : -0.35)) : mood + 0.1 + lean * (elapsed - 0.5) * 0.5;
      if (skipDay || rand() > chance) continue;
      let value: number | null = null;
      if (h.trackingType === "pomodoro") {
        // Pomodoros: usually the target, sometimes one short or one extra, fewer on weekends.
        const base = h.targetValue + (rand() > 0.7 ? 1 : 0) - (rand() > 0.6 ? 1 : 0);
        value = Math.max(1, weekend ? Math.ceil(base / 2) : base);
      } else if (h.trackingType === "counter") {
        value = Math.round(h.targetValue * (0.5 + rand() * 0.7));
      }
      if (value !== null) progress.push({ habitId: h.id, logicalDate: d, [h.trackingType === "pomodoro" ? "pomodoros" : "value"]: value, updatedAt: createdAt });
      // A counter or pomodoro day counts only once it reaches the target.
      if (value !== null && value < h.targetValue) continue;
      const xp = 10 + Math.round(rand() * 20);
      totalXp += xp;
      completed += 1;
      const traitXp = splitTraitXp(xp, h.traits);
      for (const [k, v] of Object.entries(traitXp) as [TraitKey, number][]) {
        traitTotals.set(k, (traitTotals.get(k) ?? 0) + v);
        if (!traitDates.has(k)) traitDates.set(k, new Set());
        traitDates.get(k)!.add(d);
      }
      logs.push({
        userId,
        entityType: "habit",
        entityId: h.id,
        traits: Object.keys(traitXp),
        traitXp,
        logicalDate: d,
        idempotencyKey: crypto.randomUUID(),
        xpAwarded: xp,
        coinsAwarded: Math.round(xp / 5),
        createdAt: new Date(`${d}T09:00:00Z`),
      });
    }

    const result = settleDay(state, { date: d, dueCount: due.length, completedCount: completed });
    state = { currentStreak: result.currentStreak, longestStreak: result.longestStreak, streakShields: result.streakShields };
    records.push({
      userId,
      logicalDate: d,
      dueCount: due.length,
      completedCount: completed,
      completionRatio: result.completionRatio,
      rhythm: calculateDayRhythm(result.completionRatio).rhythm,
      outcome: result.outcome,
    });
  }

  await db.transaction(async (tx) => {
    for (let i = 0; i < logs.length; i += 500) await tx.insert(completionLogs).values(logs.slice(i, i + 500)).onConflictDoNothing();
    for (let i = 0; i < progress.length; i += 500) await tx.insert(habitDayProgress).values(progress.slice(i, i + 500)).onConflictDoNothing();
    for (let i = 0; i < records.length; i += 500) await tx.insert(dailyRecords).values(records.slice(i, i + 500)).onConflictDoNothing();
    // Trait progress as of yesterday: XP, tier reached through the gates, and the badges for it.
    for (const [trait, xp] of traitTotals) {
      if (!isTraitKey(trait)) continue;
      const status = evaluateTrait(xp, 0, traitConsistency({ activeDates: traitDates.get(trait) ?? [], today: addDays(today, -1) }));
      await tx
        .insert(traitProgress)
        .values({ userId, trait, xp, tier: status.tier, rewardedLevel: status.level.level, evolvedAt: status.tier > 0 ? now : null })
        .onConflictDoUpdate({ target: [traitProgress.userId, traitProgress.trait], set: { xp, tier: status.tier, rewardedLevel: status.level.level } });
      const keys = traitBadgesUpTo(trait, status.tier);
      if (keys.length) await tx.insert(badges).values(keys.map((key) => ({ userId, key, unlockedAt: now }))).onConflictDoNothing();
    }
    const [profile] = await tx.select().from(playerProfiles).where(eq(playerProfiles.userId, userId));
    const xp = (profile?.totalXp ?? 0) + totalXp;
    await tx
      .update(playerProfiles)
      .set({
        ...state,
        totalXp: xp,
        level: calculateLevelFromXp(xp).level,
        coins: (profile?.coins ?? 0) + Math.round(totalXp / 5),
        lastSettledDate: addDays(today, -1),
        updatedAt: now,
      })
      .where(eq(playerProfiles.userId, userId));
  });
  return true;
}
