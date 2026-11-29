import { and, eq, gte, isNull, lte } from "drizzle-orm";
import {
  addDays,
  generateDailyQuests,
  generateWeeklyChallenge,
  isTraitKey,
  questMatches,
  weekStartOf,
  type CompletionFact,
  type QuestTemplate,
  type TraitKey,
} from "@habit-fire/core";
import type { Tx } from "../client.js";
import { completionLogs, habits, tasks, userQuests } from "../schema.js";
import type { UserRow } from "./day.js";
import { habitsDueOn } from "./day.js";

export type QuestRow = typeof userQuests.$inferSelect;

type LoggedFact = CompletionFact & { traitXp: Record<string, number | undefined> };

async function factsBetween(tx: Tx, userId: string, from: string, to: string): Promise<LoggedFact[]> {
  const logs = await tx
    .select({
      entityType: completionLogs.entityType,
      traits: completionLogs.traits,
      isMit: completionLogs.isMit,
      traitXp: completionLogs.traitXp,
    })
    .from(completionLogs)
    .where(
      and(eq(completionLogs.userId, userId), gte(completionLogs.logicalDate, from), lte(completionLogs.logicalDate, to)),
    );
  return logs as LoggedFact[];
}

async function insertQuest(
  tx: Tx,
  userId: string,
  periodKey: string,
  template: QuestTemplate,
  facts: CompletionFact[],
  expiresAt: Date,
) {
  const progress = Math.min(template.targetCount, facts.filter((f) => questMatches(template.metric, f)).length);
  await tx.insert(userQuests).values({
    userId,
    questType: template.questType,
    periodKey,
    title: template.title,
    metric: template.metric,
    targetCount: template.targetCount,
    progressCount: progress,
    rewardXp: template.rewardXp,
    rewardCoins: template.rewardCoins,
    expiresAt,
  });
}

/** Creates today's daily quests and this week's challenge if they don't exist yet. */
export async function ensureQuests(tx: Tx, user: UserRow, today: string, now: Date) {
  const weekStart = weekStartOf(today);
  const existing = await tx.query.userQuests.findMany({
    where: and(eq(userQuests.userId, user.id), gte(userQuests.periodKey, weekStart)),
  });
  const hasDaily = existing.some((q) => q.questType === "daily" && q.periodKey === today);
  const hasWeekly = existing.some((q) => q.questType === "weekly" && q.periodKey === weekStart);
  if (hasDaily && hasWeekly) return;

  const habitList = await tx.query.habits.findMany({ where: eq(habits.userId, user.id) });
  const todayTasks = await tx.query.tasks.findMany({
    where: and(eq(tasks.userId, user.id), eq(tasks.status, "today")),
  });
  const dueHabits = habitsDueOn(habitList, user, today);

  if (!hasDaily) {
    const traits = Array.from(new Set([...dueHabits.flatMap((h) => h.traits), ...todayTasks.flatMap((t) => t.traits)]));
    const templates = generateDailyQuests({
      seed: `${user.id}:${today}`,
      dueToday: dueHabits.length + todayTasks.length,
      traitsInPlay: traits,
      hasTasks: todayTasks.length > 0,
    });
    const facts = await factsBetween(tx, user.id, today, today);
    const expiresAt = new Date(now.getTime() + 24 * 3_600_000);
    for (const t of templates) await insertQuest(tx, user.id, today, t, facts, expiresAt);
  }

  if (!hasWeekly) {
    let weeklyPlanned = todayTasks.length;
    const plannedByTrait: Partial<Record<TraitKey, number>> = {};
    const count = (traits: string[]) => {
      for (const t of traits) if (isTraitKey(t)) plannedByTrait[t] = (plannedByTrait[t] ?? 0) + 1;
    };
    todayTasks.forEach((t) => count(t.traits));
    for (let i = 0; i < 7; i++) {
      const due = habitsDueOn(habitList, user, addDays(weekStart, i));
      weeklyPlanned += due.length;
      due.forEach((h) => count(h.traits));
    }
    // Recent XP per trait (last 4 weeks) so the challenge can aim at the trait that needs it most.
    const recentXpByTrait: Partial<Record<TraitKey, number>> = {};
    for (const f of await factsBetween(tx, user.id, addDays(today, -27), today)) {
      for (const [k, v] of Object.entries(f.traitXp ?? {})) if (isTraitKey(k)) recentXpByTrait[k] = (recentXpByTrait[k] ?? 0) + (v ?? 0);
    }
    const template = generateWeeklyChallenge({ weeklyPlanned, plannedByTrait, recentXpByTrait });
    const facts = await factsBetween(tx, user.id, weekStart, today);
    const expiresAt = new Date(now.getTime() + (7 - (Date.parse(today) - Date.parse(weekStart)) / 86_400_000) * 86_400_000);
    await insertQuest(tx, user.id, weekStart, template, facts, expiresAt);
  }
}

/** Active quests: today's dailies and this week's challenge. */
export async function activeQuests(tx: Tx, userId: string, today: string): Promise<QuestRow[]> {
  const weekStart = weekStartOf(today);
  const rows = await tx.query.userQuests.findMany({
    where: and(eq(userQuests.userId, userId), gte(userQuests.periodKey, weekStart)),
  });
  return rows
    .filter((q) => (q.questType === "daily" ? q.periodKey === today : q.periodKey === weekStart))
    .sort((a, b) => (a.questType === b.questType ? a.title.localeCompare(b.title) : a.questType === "daily" ? -1 : 1));
}

/**
 * Applies one completion (+1) or undo (-1) to matching active quests.
 * Returns quests that were completed by this change so the caller can pay out rewards.
 */
export async function applyQuestProgress(
  tx: Tx,
  userId: string,
  today: string,
  fact: CompletionFact,
  delta: 1 | -1,
  now: Date,
): Promise<QuestRow[]> {
  const quests = await activeQuests(tx, userId, today);
  const finished: QuestRow[] = [];
  for (const q of quests) {
    if (!questMatches(q.metric, fact)) continue;
    if (q.completedAt) continue; // rewards already paid; progress is frozen
    const progressCount = Math.max(0, Math.min(q.targetCount, q.progressCount + delta));
    const completedAt = progressCount >= q.targetCount ? now : null;
    await tx
      .update(userQuests)
      .set({ progressCount, completedAt })
      .where(and(eq(userQuests.id, q.id), isNull(userQuests.completedAt)));
    if (completedAt) finished.push({ ...q, progressCount, completedAt });
  }
  return finished;
}
