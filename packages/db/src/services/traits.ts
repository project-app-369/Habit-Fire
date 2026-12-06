import { and, eq, gte } from "drizzle-orm";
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
import { activeChapter, traitEvidence } from "./journey.js";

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
  return { ...computeAppearance(days, lifetimeXp(rows), today), pattern: profile?.activePattern ?? "plain", traitColors: user.traitColors ?? {} };
}

/**
 * The Traits screen: every trait's XP, level, evolution gate, weekly streak, month-over-month
 * XP for the last 24 months (so a year can be compared with the year before) and its 30-day
 * trend, plus which habits and tasks train it.
 */
/** Months of per-trait XP on the Traits screen: two years, for the 1-year vs year-before view. */
export const TRAIT_HISTORY_MONTHS = 24;

export async function getTraitOverview(db: Db, userId: string, now = new Date()) {
  const { today, profile } = await ensureDayReady(db, userId, now);
  const firstMonth = `${recentMonths(today, TRAIT_HISTORY_MONTHS)[0]}-01`;
  const from = firstMonth < addDays(today, -59) ? firstMonth : addDays(today, -59);

  const [days, rows, activity, owned, habitList, openTasks, evidence, chapter] = await Promise.all([
    dailyTraitXp(db, userId, from),
    loadTraitRows(db, userId),
    loadTraitActivity(db, userId, today),
    db.query.badges.findMany({ where: eq(badges.userId, userId) }),
    db.query.habits.findMany({ where: and(eq(habits.userId, userId), eq(habits.isArchived, false)) }),
    db.query.tasks.findMany({ where: and(eq(tasks.userId, userId), eq(tasks.status, "today")) }),
    traitEvidence(db, userId),
    activeChapter(db, userId),
  ]);

  const statuses = traitStatuses(rows, activity, today);
  const insights = buildInsights(days, today, TRAIT_HISTORY_MONTHS);
  const appearance = computeAppearance(days, lifetimeXp(rows), today);
  const ownedKeys = new Set(owned.map((b) => b.key));

  const traits = TRAITS.map((def) => {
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
      trend: insight.trend,
      recentShare: insight.recentShare,
      evidence: evidence[def.key],
      inChapter: chapter?.focusTraits.includes(def.key) ?? false,
      badgesEarned: TIERS.filter((t) => t.index > 0 && ownedKeys.has(`tier:${def.key}:${t.index}`)).length,
      trainedBy: [
        ...habitList.filter((h) => h.traits.includes(def.key)).map((h) => ({ kind: "habit" as const, id: h.id, title: h.title, icon: h.icon })),
        ...openTasks.filter((t) => t.traits.includes(def.key)).map((t) => ({ kind: "task" as const, id: t.id, title: t.title, icon: t.icon })),
      ],
    };
  });

  return {
    today,
    months: insights.months,
    overall: insights.overall,
    ranking: insights.ranking,
    totalXp: profile.totalXp,
    appearance: { ...appearance, pattern: profile.activePattern },
    chapter: chapter ? { id: chapter.id, title: chapter.title, focusTraits: chapter.focusTraits } : null,
    tiers: TIERS.map((t) => ({ index: t.index, name: t.name, minLevel: t.minLevel, activeDays28: t.activeDays28, consistentWeeks: t.consistentWeeks, rewardCoins: t.rewardCoins })),
    traits,
  };
}
