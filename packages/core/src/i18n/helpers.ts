import { diffDays, weekdayOf } from "../calendar.js";
import type { QuestMetric } from "../quests.js";
import { getTrait, isTraitKey } from "../traits.js";
import type { Formatters } from "./index.js";
import type { Messages } from "./en.js";

/**
 * Text for things the server sends as data (trait keys, badge keys, quest metrics, goal kinds).
 * The server keeps English names for logs and old clients; screens build their own text here.
 */

export function traitName(m: Messages, key: string): string {
  return isTraitKey(key) ? m.traits[key].name : key;
}

export function traitShort(m: Messages, key: string): string {
  return isTraitKey(key) ? m.traits[key].short : key;
}

export function tierName(m: Messages, tier: number): string {
  return m.tiers[tier] ?? m.tiers[0]!;
}

export function stageName(m: Messages, stage: string): string {
  return (m.loop.stages as Record<string, { name: string }>)[stage]?.name ?? stage;
}

export function effortLabel(m: Messages, effort: string): string {
  return (m.effort as Record<string, string>)[effort] ?? effort;
}

export function rhythmLabel(m: Messages, rhythm: string): string {
  return (m.rhythm as unknown as Record<string, string>)[rhythm] ?? rhythm;
}

/** Badge name and description by key: global badges from the catalog, evolution badges "tier:<trait>:<n>". */
export function badgeText(m: Messages, b: { key: string; name?: string; description?: string }): { name: string; description: string } {
  const tier = /^tier:([a-z]+):(\d+)$/.exec(b.key);
  if (tier && getTrait(tier[1]!)) {
    const t = tierName(m, Number(tier[2]));
    return {
      name: m.traitBadge.name(traitShort(m, tier[1]!), t),
      description: m.traitBadge.description(traitName(m, tier[1]!), t),
    };
  }
  return (
    m.badges[b.key] ?? {
      name: b.name ?? b.key,
      description: b.description ?? "",
    }
  );
}

export function shopItemText(
  m: Messages,
  item: { key: string; name?: string; description?: string },
  maxShields: number,
): { name: string; description: string } {
  const t = (m.shop.items as Record<string, { name: string; description: string | ((n: number) => string) }>)[item.key];
  if (!t) return { name: item.name ?? item.key, description: item.description ?? "" };
  return {
    name: t.name,
    description: typeof t.description === "function" ? t.description(maxShields) : t.description,
  };
}

/** Quest title rebuilt from what the quest measures, so it follows the reader's language. */
export function questTitle(
  m: Messages,
  q: {
    questType: string;
    metric: QuestMetric;
    targetCount: number;
    title?: string;
  },
): string {
  const n = q.targetCount;
  switch (q.metric.kind) {
    case "complete_any":
      return q.questType === "weekly" ? m.quests.weeklyAny(n) : m.quests.getGoing(n);
    case "complete_trait":
      return q.questType === "weekly" ? m.quests.weeklyTrait(traitShort(m, q.metric.trait), n) : m.quests.trainTrait(traitShort(m, q.metric.trait), n);
    case "complete_tasks":
      return m.quests.clearList(n);
    case "complete_mit":
      return m.quests.firstThings;
    case "complete_habits":
      return m.quests.keepRoutine(n);
    default:
      return q.title ?? "";
  }
}

/** "Focus level 8", "30 completions" for a chapter goal. */
export function goalLabel(m: Messages, g: { goalKind: string; goalTrait: string | null; goalTarget: number }): string {
  const trait = g.goalTrait ? traitShort(m, g.goalTrait) : m.loop.goal.trait;
  if (g.goalKind === "trait_level") return m.loop.goal.trait_level(trait, g.goalTarget);
  if (g.goalKind === "trait_tier") return m.loop.goal.trait_tier(trait, g.goalTarget);
  if (g.goalKind === "criteria") return m.chapterPlan.goalCriteria(g.goalTarget);
  return m.loop.goal.completions(g.goalTarget);
}

/** "Shaped by Focus and Knowledge" from the background's colour stops. */
export function appearanceCaption(m: Messages, stops: readonly { trait: string }[]): string {
  if (stops.length === 0) return m.appearance.empty;
  return m.appearance.shapedBy(m.common.list(stops.slice(0, 2).map((s) => traitShort(m, s.trait))));
}

/** Today / Tomorrow / Yesterday, a weekday name within the week, else a short date. */
export function relativeDay(m: Messages, fmt: Formatters, date: string, today: string): string {
  const diff = diffDays(today, date);
  if (diff === 0) return m.relativeDay.today;
  if (diff === 1) return m.relativeDay.tomorrow;
  if (diff === -1) return m.relativeDay.yesterday;
  if (diff > 1 && diff < 7) return m.weekdays.long[weekdayOf(date)];
  return fmt.dayMonth(date);
}

/** Label for a task group key from groupTasksByDay ("0-overdue", "1-YYYY-MM-DD", "9-none"). */
export function taskGroupLabel(m: Messages, fmt: Formatters, key: string, today: string): string {
  if (key === "0-overdue") return m.relativeDay.overdue;
  if (key === "9-none") return m.relativeDay.noDate;
  return relativeDay(m, fmt, key.slice(2), today);
}

/** A chapter criterion in words, with its target ("Check in on 5 days"); a free one shows the user's own text. */
export function criterionText(m: Messages, c: { kind: string; target: number; label?: string }): string {
  if (c.kind === "free") return c.label || m.chapterPlan.criteria.free();
  const fn = (m.chapterPlan.criteria as Record<string, (n: number) => string>)[c.kind];
  return fn ? fn(c.target) : c.kind;
}

/** Name of a prefilled chapter, or null for one the user wrote. */
export function templateTitle(m: Messages, key: string | null | undefined): string | null {
  return key ? ((m.chapterPlan.templates as Record<string, { title: string }>)[key]?.title ?? null) : null;
}
