import type { AttributeTag } from "./types.js";

/**
 * What a quest counts. Progress is recomputed from completions, so quests never drift.
 *  - complete_any:       N completions of any kind
 *  - complete_attribute: N completions tagged with an attribute
 *  - complete_habits:    N habit completions
 *  - complete_tasks:     N task completions
 *  - complete_mit:       complete N tasks flagged as MIT
 */
export type QuestMetric =
  | { kind: "complete_any" }
  | { kind: "complete_attribute"; attribute: AttributeTag }
  | { kind: "complete_habits" }
  | { kind: "complete_tasks" }
  | { kind: "complete_mit" };

export interface QuestTemplate {
  questType: "daily" | "weekly_boss";
  title: string;
  metric: QuestMetric;
  targetCount: number;
  rewardXp: number;
  rewardSparks: number;
}

export interface CompletionFact {
  entityType: "habit" | "task";
  attribute: AttributeTag;
  isMit: boolean;
}

export function questMatches(metric: QuestMetric, fact: CompletionFact): boolean {
  switch (metric.kind) {
    case "complete_any":
      return true;
    case "complete_attribute":
      return fact.attribute === metric.attribute;
    case "complete_habits":
      return fact.entityType === "habit";
    case "complete_tasks":
      return fact.entityType === "task";
    case "complete_mit":
      return fact.entityType === "task" && fact.isMit;
  }
}

const ATTRIBUTE_LABEL: Record<AttributeTag, string> = {
  vitality: "Vitality",
  focus: "Focus",
  craft: "Craft",
  mind: "Mind",
};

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

/**
 * Builds 3 daily quests sized to the user's day.
 * `dueToday` is how many habits+tasks the user has planned for the day.
 */
export function generateDailyQuests(params: {
  seed: string;
  dueToday: number;
  attributesInPlay: AttributeTag[];
  hasTasks: boolean;
}): QuestTemplate[] {
  const rand = seededRandom(params.seed);
  const planned = Math.max(1, params.dueToday);
  const quests: QuestTemplate[] = [];

  const anyTarget = Math.max(1, Math.min(planned, Math.ceil(planned * 0.6)));
  quests.push({
    questType: "daily",
    title: `Stoke the forge: complete ${anyTarget} item${anyTarget > 1 ? "s" : ""}`,
    metric: { kind: "complete_any" },
    targetCount: anyTarget,
    rewardXp: 20 + anyTarget * 5,
    rewardSparks: 5 + anyTarget,
  });

  const attrs = params.attributesInPlay.length > 0 ? params.attributesInPlay : (["focus"] as AttributeTag[]);
  const attribute = attrs[Math.floor(rand() * attrs.length)]!;
  quests.push({
    questType: "daily",
    title: `Temper your ${ATTRIBUTE_LABEL[attribute]}: complete 2 ${ATTRIBUTE_LABEL[attribute]} items`,
    metric: { kind: "complete_attribute", attribute },
    targetCount: 2,
    rewardXp: 30,
    rewardSparks: 8,
  });

  if (params.hasTasks && rand() < 0.5) {
    quests.push({
      questType: "daily",
      title: "Strike while hot: finish your MIT",
      metric: { kind: "complete_mit" },
      targetCount: 1,
      rewardXp: 35,
      rewardSparks: 10,
    });
  } else {
    quests.push({
      questType: "daily",
      title: "Keep the rituals: complete 2 habits",
      metric: { kind: "complete_habits" },
      targetCount: 2,
      rewardXp: 25,
      rewardSparks: 6,
    });
  }

  return quests;
}

/** Weekly bosses. `key` matches the boss sprite in the shared asset bundle (assets/). */
export const WEEKLY_BOSSES = [
  { key: "procrastination_wyrm", name: "The Procrastination Wyrm" },
  { key: "slag_golem", name: "The Slag Golem" },
  { key: "ash_wraith", name: "The Ash Wraith" },
  { key: "burnout_hydra", name: "The Burnout Hydra" },
] as const;

const BOSS_NAMES = WEEKLY_BOSSES.map((b) => b.name);

/** Finds the weekly boss named in a boss quest title, e.g. "Weekly Boss: The Slag Golem (12 HP)". */
export function bossFromQuestTitle(title: string): (typeof WEEKLY_BOSSES)[number] | undefined {
  return WEEKLY_BOSSES.find((b) => title.includes(b.name));
}

/** One weekly boss whose HP is roughly 70% of a week's planned items. */
export function generateWeeklyBoss(params: { seed: string; weeklyPlanned: number }): QuestTemplate {
  const rand = seededRandom(params.seed);
  const name = BOSS_NAMES[Math.floor(rand() * BOSS_NAMES.length)]!;
  const hp = Math.max(5, Math.round(params.weeklyPlanned * 0.7));
  return {
    questType: "weekly_boss",
    title: `Weekly Boss: ${name} (${hp} HP)`,
    metric: { kind: "complete_any" },
    targetCount: hp,
    rewardXp: 150 + hp * 5,
    rewardSparks: 50 + hp,
  };
}
