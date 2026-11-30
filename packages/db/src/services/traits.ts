import { getTraitCatalog } from "./trait-catalog.js";
import { and, desc, eq, gte } from "drizzle-orm";
import {
  addDays,
  buildInsights,
  computeAppearance,
  isTraitKey,
  recentMonths,
  tierDef,
  TIERS,
  TRAITS,
  type DayTraitXp,
  type TraitKey,
  type TraitXp,
} from "@habit-fire/core";
import type { Db, Executor } from "../client.js";
import { badges, completionLogs, habits, playerProfiles, tasks } from "../schema.js";
import { ensureDayReady, logicalToday, loadUser } from "./day.js";
import { loadTraitActivity, loadTraitRows, traitStatuses, type TraitRow } from "./progression.js";

/** Per-day trait XP from the completion log since `from` (inclusive). */
async function dailyTraitXp(db: Executor, userId: string, from: string): Promise<DayTraitXp[]> {
  const rows = await db
    .select({ date: completionLogs.logicalDate, traitXp: completionLogs.traitXp })
    .from(completionLogs)
    .where(and(eq(completionLogs.userId, userId), gte(completionLogs.logicalDate, from)));
  const byDate = new Map<string, TraitXp>();
  for (const r of rows) {
    const day = byDate.get(r.date) ?? {};
    for (const [k, v] of Object.entries(r.traitXp ?? {})) if (isTraitKey(k)) day[k] = (day[k] ?? 0) + (v ?? 0);
    byDate.set(r.date, day);
  }
  return [...byDate.entries()].map(([date, traitXp]) => ({ date, traitXp }));
}

function lifetimeXp(rows: Map<TraitKey, TraitRow>): TraitXp {
  const out: TraitXp = {};
  for (const [k, r] of rows) out[k] = r.xp;
  return out;
}

/** Background colours and pattern for the app chrome. Cheap enough to fetch on every page load. */
export async function getAppearance(db: Db, userId: string, now = new Date()) {
  const user = await loadUser(db, userId);
  const today = logicalToday(user, now);
  const [days, rows, profile] = await Promise.all([
    dailyTraitXp(db, userId, addDays(today, -59)),
    loadTraitRows(db, userId),
    db.query.playerProfiles.findFirst({ where: eq(playerProfiles.userId, userId) }),
  ]);
  return { ...computeAppearance(days, lifetimeXp(rows), today, await getTraitCatalog(db, userId)), pattern: profile?.activePattern ?? "plain" };
}

/**
 * The Traits screen: every trait's XP, level, evolution gate, weekly streak, month-over-month
 * XP for the last 6 months and its 30-day trend, plus which habits and tasks train it.
 */
export async function getTraitOverview(db: Db, userId: string, now = new Date()) {
  const { today, profile } = await ensureDayReady(db, userId, now);
  // 24 months so the Traits radar can compare the last 3/6/12 months with the period before.
  const firstMonth = `${recentMonths(today, 24)[0]}-01`;
  const from = firstMonth < addDays(today, -59) ? firstMonth : addDays(today, -59);

  const [days, rows, activity, owned, habitList, openTasks, evidence] = await Promise.all([
    dailyTraitXp(db, userId, from),
    loadTraitRows(db, userId),
    loadTraitActivity(db, userId, today),
    db.query.badges.findMany({ where: eq(badges.userId, userId) }),
    db.query.habits.findMany({ where: and(eq(habits.userId, userId), eq(habits.isArchived, false)) }),
    db.query.tasks.findMany({ where: and(eq(tasks.userId, userId), eq(tasks.status, "today")) }),
    db.select({ id: completionLogs.id, date: completionLogs.logicalDate, traits: completionLogs.traits, xp: completionLogs.traitXp, taskTitle: tasks.title, habitTitle: habits.title })
      .from(completionLogs)
      .leftJoin(tasks, and(eq(completionLogs.entityType, "task"), eq(tasks.id, completionLogs.entityId), eq(tasks.userId, userId)))
      .leftJoin(habits, and(eq(completionLogs.entityType, "habit"), eq(habits.id, completionLogs.entityId), eq(habits.userId, userId)))
      .where(and(eq(completionLogs.userId, userId), gte(completionLogs.logicalDate, addDays(today, -29))))
      .orderBy(desc(completionLogs.createdAt)).limit(500),
  ]);

  const definitions = await getTraitCatalog(db, userId);
  const statuses = traitStatuses(rows, activity, today, definitions.map((t) => t.key));
  const insights = buildInsights(days, today, 6, definitions);
  const longInsights = buildInsights(days, today, 24, definitions);
  const appearance = computeAppearance(days, lifetimeXp(rows), today);
  const ownedKeys = new Set(owned.map((b) => b.key));

  const traits = definitions.map((def) => {
    const s = statuses[def.key];
    const insight = insights.traits.find((t) => t.trait === def.key)!;
    const gate = s.nextGate;
    return {
      key: def.key,
      xp: s.xp,
      level: s.level,
      rawLevel: s.rawLevel,
      tier: s.tier,
      tierName: tierDef(s.tier).name,
      gated: s.gated,
      nextGate: gate
        ? {
            tier: gate.tier.index,
            name: gate.tier.name,
            rewardCoins: gate.tier.rewardCoins,
            level: gate.level,
            activeDays28: gate.activeDays28,
            consistentWeeks: gate.consistentWeeks,
            met: gate.met,
          }
        : null,
      consistency: s.consistency,
      months: insight.months,
      history: longInsights.traits.find((t) => t.trait === def.key)!.months.map((m) => ({ month: m.month, xp: m.xp })),
      trend: insight.trend,
      recentShare: insight.recentShare,
      badgesEarned: TIERS.filter((t) => t.index > 0 && ownedKeys.has(`tier:${def.key}:${t.index}`)).length,
      evidence: evidence.filter(e => e.traits.includes(def.key)).slice(0, 5).map(e => ({ id: e.id, date: e.date, title: e.taskTitle ?? e.habitTitle ?? "Completed action", xp: e.xp[def.key] ?? 0 })),
      trainedBy: [
        ...habitList.filter((h) => h.traits.includes(def.key)).map((h) => ({ kind: "habit" as const, id: h.id, title: h.title, icon: h.icon })),
        ...openTasks.filter((t) => t.traits.includes(def.key)).map((t) => ({ kind: "task" as const, id: t.id, title: t.title, icon: t.icon })),
      ],
    };
  });

  return {
    today,
    months: insights.months,
    historyMonths: longInsights.months,
    overall: insights.overall,
    ranking: insights.ranking,
    totalXp: profile.totalXp,
    appearance: { ...appearance, pattern: profile.activePattern },
    tiers: TIERS.map((t) => ({ index: t.index, name: t.name, minLevel: t.minLevel, activeDays28: t.activeDays28, consistentWeeks: t.consistentWeeks, rewardCoins: t.rewardCoins })),
    traits,
  };
}
