import { and, eq, gte, isNull, lte } from "drizzle-orm";
import {
  addDays,
  generateDailyQuests,
  generateWeeklyBoss,
  questMatches,
  weekStartOf,
  type AttributeTag,
  type CompletionFact,
  type QuestTemplate,
} from "@habit-fire/core";
import type { Tx } from "../client.js";
import { completionLogs, habits, tasks, userQuests } from "../schema.js";
import type { UserRow } from "./day.js";
import { habitsDueOn } from "./day.js";

export type QuestRow = typeof userQuests.$inferSelect;

async function factsBetween(tx: Tx, userId: string, from: string, to: string): Promise<CompletionFact[]> {
  const logs = await tx
    .select({
      entityType: completionLogs.entityType,
      attribute: completionLogs.attributeTag,
      isMit: completionLogs.isMit,
    })
    .from(completionLogs)
    .where(
      and(eq(completionLogs.userId, userId), gte(completionLogs.logicalDate, from), lte(completionLogs.logicalDate, to)),
    );
  return logs as CompletionFact[];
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
    rewardSparks: template.rewardSparks,
    expiresAt,
  });
}

/** Creates today's daily quests and this week's boss if they don't exist yet. */
export async function ensureQuests(tx: Tx, user: UserRow, today: string, now: Date) {
  const weekStart = weekStartOf(today);
  const existing = await tx.query.userQuests.findMany({
    where: and(eq(userQuests.userId, user.id), gte(userQuests.periodKey, weekStart)),
  });
  const hasDaily = existing.some((q) => q.questType === "daily" && q.periodKey === today);
  const hasBoss = existing.some((q) => q.questType === "weekly_boss" && q.periodKey === weekStart);
  if (hasDaily && hasBoss) return;

  const habitList = await tx.query.habits.findMany({ where: eq(habits.userId, user.id) });
  const todayTasks = await tx.query.tasks.findMany({
    where: and(eq(tasks.userId, user.id), eq(tasks.status, "today")),
  });
  const dueHabits = habitsDueOn(habitList, user, today);

  if (!hasDaily) {
    const attributes = Array.from(
      new Set<AttributeTag>([
        ...dueHabits.map((h) => h.attributeTag as AttributeTag),
        ...todayTasks.map((t) => t.attributeTag as AttributeTag),
      ]),
    );
    const templates = generateDailyQuests({
      seed: `${user.id}:${today}`,
      dueToday: dueHabits.length + todayTasks.length,
      attributesInPlay: attributes,
      hasTasks: todayTasks.length > 0,
    });
    const facts = await factsBetween(tx, user.id, today, today);
    const expiresAt = new Date(now.getTime() + 24 * 3_600_000);
    for (const t of templates) await insertQuest(tx, user.id, today, t, facts, expiresAt);
  }

  if (!hasBoss) {
    let weeklyPlanned = todayTasks.length;
    for (let i = 0; i < 7; i++) weeklyPlanned += habitsDueOn(habitList, user, addDays(weekStart, i)).length;
    const template = generateWeeklyBoss({ seed: `${user.id}:${weekStart}`, weeklyPlanned });
    const facts = await factsBetween(tx, user.id, weekStart, today);
    const expiresAt = new Date(now.getTime() + (7 - (Date.parse(today) - Date.parse(weekStart)) / 86_400_000) * 86_400_000);
    await insertQuest(tx, user.id, weekStart, template, facts, expiresAt);
  }
}

/** Active quests: today's dailies and this week's boss. */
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
