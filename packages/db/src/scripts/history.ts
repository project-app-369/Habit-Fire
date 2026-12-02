import { and, eq, lt } from "drizzle-orm";
import { addDays, calculateFlameStage, calculateLevelFromXp, isHabitDueOn, settleDay, weekdayOf } from "@habit-fire/core";
import type { Db } from "../client.js";
import { completionLogs, dailyFlames, habitDayProgress, habits, playerProfiles } from "../schema.js";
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
 * completions, focus minutes on duration habits, settled daily flames and matching profile streaks.
 * Skips users who already have history before today.
 */
export async function seedDemoHistory(db: Db, userId: string, days = 240, now = new Date()) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const start = addDays(today, -days);

  const older = await db.query.dailyFlames.findFirst({
    where: and(eq(dailyFlames.userId, userId), lt(dailyFlames.logicalDate, today)),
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
  const flames: (typeof dailyFlames.$inferInsert)[] = [];

  for (let d = start; d < today; d = addDays(d, 1)) {
    mood = Math.min(0.95, Math.max(0.15, mood + (rand() - 0.5) * 0.25));
    const weekend = ["sat", "sun"].includes(weekdayOf(d));
    const skipDay = rand() > mood + 0.15;
    const due = list.filter((h) => isHabitDueOn(h.frequencyRule, d));
    let completed = 0;

    for (const h of due) {
      if (skipDay || rand() > mood + 0.1) continue;
      let value: number | null = null;
      if (h.trackingType === "duration") {
        // Focus minutes: mostly 20–90, sometimes a long session, lighter on weekends.
        const base = 15 + Math.round(rand() * 75 * mood) + (rand() > 0.85 ? 60 : 0);
        value = Math.max(5, Math.round((weekend ? base * 0.5 : base) / 5) * 5);
      } else if (h.trackingType === "counter") {
        value = Math.round(h.targetValue * (0.5 + rand() * 0.7));
      }
      if (value !== null) progress.push({ habitId: h.id, logicalDate: d, value, updatedAt: createdAt });
      if (value !== null && value < h.targetValue && rand() > 0.4) continue;
      const xp = 10 + Math.round(rand() * 20);
      totalXp += xp;
      completed += 1;
      logs.push({
        userId,
        entityType: "habit",
        entityId: h.id,
        attributeTag: h.attributeTag,
        logicalDate: d,
        idempotencyKey: crypto.randomUUID(),
        xpAwarded: xp,
        sparksAwarded: Math.round(xp / 5),
        createdAt: new Date(`${d}T09:00:00Z`),
      });
    }

    const result = settleDay(state, { date: d, dueCount: due.length, completedCount: completed });
    state = { currentStreak: result.currentStreak, longestStreak: result.longestStreak, streakShields: result.streakShields };
    flames.push({
      userId,
      logicalDate: d,
      dueCount: due.length,
      completedCount: completed,
      completionRatio: result.completionRatio,
      stage: calculateFlameStage(result.completionRatio).stage,
      outcome: result.outcome,
    });
  }

  await db.transaction(async (tx) => {
    for (let i = 0; i < logs.length; i += 500) await tx.insert(completionLogs).values(logs.slice(i, i + 500)).onConflictDoNothing();
    for (let i = 0; i < progress.length; i += 500) await tx.insert(habitDayProgress).values(progress.slice(i, i + 500)).onConflictDoNothing();
    for (let i = 0; i < flames.length; i += 500) await tx.insert(dailyFlames).values(flames.slice(i, i + 500)).onConflictDoNothing();
    const [profile] = await tx.select().from(playerProfiles).where(eq(playerProfiles.userId, userId));
    const xp = (profile?.totalXp ?? 0) + totalXp;
    await tx
      .update(playerProfiles)
      .set({
        ...state,
        totalXp: xp,
        level: calculateLevelFromXp(xp).level,
        sparksBalance: (profile?.sparksBalance ?? 0) + Math.round(totalXp / 5),
        lastSettledDate: addDays(today, -1),
        updatedAt: now,
      })
      .where(eq(playerProfiles.userId, userId));
  });
  return true;
}
