import { getTrait, isTraitKey, type TraitKey } from "./traits.js";

/**
 * What a quest counts. Progress is recomputed from completions, so quests never drift.
 *  - complete_any:    N completions of any kind
 *  - complete_trait:  N completions that train a trait
 *  - complete_habits: N habit completions
 *  - complete_tasks:  N task completions
 *  - complete_mit:    complete N tasks flagged as most important
 */
export type QuestMetric =
  | { kind: "complete_any" }
  | { kind: "complete_trait"; trait: TraitKey }
  | { kind: "complete_habits" }
  | { kind: "complete_tasks" }
  | { kind: "complete_mit" };

export type QuestType = "daily" | "weekly";

export interface QuestTemplate {
  questType: QuestType;
  title: string;
  metric: QuestMetric;
  targetCount: number;
  rewardXp: number;
  rewardCoins: number;
}

export interface CompletionFact {
  entityType: "habit" | "task";
  traits: readonly string[];
  isMit: boolean;
}

export function questMatches(metric: QuestMetric, fact: CompletionFact): boolean {
  switch (metric.kind) {
    case "complete_any":
      return true;
    case "complete_trait":
      return fact.traits.includes(metric.trait);
    case "complete_habits":
      return fact.entityType === "habit";
    case "complete_tasks":
      return fact.entityType === "task";
    case "complete_mit":
      return fact.entityType === "task" && fact.isMit;
  }
}

/** Small deterministic PRNG so the same user+day always gets the same quests. */
function seededRandom(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const traitName = (k: TraitKey) => getTrait(k)?.short ?? k;

/**
 * Three daily quests sized to the user's day.
 * `dueToday` is how many habits+tasks are planned; `traitsInPlay` the traits those items train.
 */
export function generateDailyQuests(params: {
  seed: string;
  dueToday: number;
  traitsInPlay: string[];
  hasTasks: boolean;
}): QuestTemplate[] {
  const rand = seededRandom(params.seed);
  const planned = Math.max(1, params.dueToday);
  const quests: QuestTemplate[] = [];

  const anyTarget = Math.max(1, Math.min(planned, Math.ceil(planned * 0.6)));
  quests.push({
    questType: "daily",
    title: `Get going: complete ${anyTarget} item${anyTarget > 1 ? "s" : ""}`,
    metric: { kind: "complete_any" },
    targetCount: anyTarget,
    rewardXp: 20 + anyTarget * 5,
    rewardCoins: 5 + anyTarget,
  });

  const traits = params.traitsInPlay.filter(isTraitKey);
  if (traits.length > 0) {
    const trait = traits[Math.floor(rand() * traits.length)]!;
    quests.push({
      questType: "daily",
      title: `Train ${traitName(trait)}: complete 2 ${traitName(trait)} items`,
      metric: { kind: "complete_trait", trait },
      targetCount: 2,
      rewardXp: 30,
      rewardCoins: 8,
    });
  } else {
    quests.push({
      questType: "daily",
      title: "Clear the list: complete 2 tasks",
      metric: { kind: "complete_tasks" },
      targetCount: 2,
      rewardXp: 30,
      rewardCoins: 8,
    });
  }

  if (params.hasTasks && rand() < 0.5) {
    quests.push({
      questType: "daily",
      title: "First things first: finish your most important task",
      metric: { kind: "complete_mit" },
      targetCount: 1,
      rewardXp: 35,
      rewardCoins: 10,
    });
  } else {
    quests.push({
      questType: "daily",
      title: "Keep the routine: complete 2 habits",
      metric: { kind: "complete_habits" },
      targetCount: 2,
      rewardXp: 25,
      rewardCoins: 6,
    });
  }

  return quests;
}

/**
 * The weekly challenge targets the trait that needs it most: among traits the user's
 * week actually trains, the one with the least recent XP (so the challenge nudges balance).
 * `plannedByTrait` counts this week's planned items per trait.
 */
export function generateWeeklyChallenge(params: {
  weeklyPlanned: number;
  plannedByTrait: Partial<Record<TraitKey, number>>;
  recentXpByTrait: Partial<Record<TraitKey, number>>;
}): QuestTemplate {
  const candidates = (Object.entries(params.plannedByTrait) as [TraitKey, number][]).filter(([, n]) => n >= 2);
  if (candidates.length > 0) {
    candidates.sort((a, b) => (params.recentXpByTrait[a[0]] ?? 0) - (params.recentXpByTrait[b[0]] ?? 0) || b[1] - a[1] || a[0].localeCompare(b[0]));
    const [trait, planned] = candidates[0]!;
    const target = Math.max(3, Math.round(planned * 0.7));
    return {
      questType: "weekly",
      title: `Weekly focus: ${traitName(trait)} · ${target} items`,
      metric: { kind: "complete_trait", trait },
      targetCount: target,
      rewardXp: 120 + target * 6,
      rewardCoins: 40 + target * 2,
    };
  }
  const target = Math.max(5, Math.round(params.weeklyPlanned * 0.7));
  return {
    questType: "weekly",
    title: `Weekly goal: ${target} items`,
    metric: { kind: "complete_any" },
    targetCount: target,
    rewardXp: 150 + target * 5,
    rewardCoins: 50 + target,
  };
}

/** Trait a weekly challenge is about, if any. */
export function questTrait(metric: QuestMetric): TraitKey | null {
  return metric.kind === "complete_trait" ? metric.trait : null;
}
