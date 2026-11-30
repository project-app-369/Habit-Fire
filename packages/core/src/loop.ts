import { addDays, diffDays } from "./calendar.js";
import { EFFORTS } from "./rhythm.js";
import type { Effort, HabitTrackingType } from "./types.js";
import type { TraitKey } from "./traits.js";

// ---------------------------------------------------------------- the growth loop

/**
 * The growth loop: seven stages, walked once per chapter and never backwards.
 * Aspiration names the chapter, Inspiration gives it a spark, then the rhythm
 * carries it through Motivation, Discipline and Persistence. Resilience is
 * earned by coming back after a missed beat (or by a long steady run), and
 * Achievement closes the chapter. A missed beat never moves the marker back:
 * Today offers a comeback instead.
 */
export type LoopStage = "aspiration" | "inspiration" | "motivation" | "discipline" | "persistence" | "resilience" | "achievement";

export interface LoopStageDef {
  key: LoopStage;
  name: string;
  /** What reaching this stage means. */
  description: string;
}

export const LOOP_STAGES: readonly LoopStageDef[] = [
  { key: "aspiration", name: "Aspiration", description: "Decide who you are becoming: a chapter with traits and one goal." },
  { key: "inspiration", name: "Inspiration", description: "Save a quote, image or role model that keeps the chapter alive." },
  { key: "motivation", name: "Motivation", description: "The chapter is under way: take one small step a day." },
  { key: "discipline", name: "Discipline", description: "A week of active days in this chapter." },
  { key: "persistence", name: "Persistence", description: "Three weeks of active days: the rhythm is yours." },
  { key: "resilience", name: "Resilience", description: "Came back after a missed beat, or held the rhythm for six weeks." },
  { key: "achievement", name: "Achievement", description: "The chapter goal is reached: celebrate, review, open the next." },
];

export function loopStage(key: LoopStage): LoopStageDef {
  return LOOP_STAGES.find((s) => s.key === key)!;
}

// ---------------------------------------------------------------- chapters

/** "criteria": the chapter is done when every one of its criteria is met (see chapters.ts). */
export type ChapterGoalKind = "trait_level" | "trait_tier" | "completions" | "criteria";
export const CHAPTER_GOAL_KINDS: readonly ChapterGoalKind[] = ["trait_level", "trait_tier", "completions", "criteria"];
export const MAX_FOCUS_TRAITS = 3;
/** Coins paid once when a chapter is completed with a review. */
export const CHAPTER_REWARD_COINS = 150;

export interface ChapterProgress {
  value: number;
  target: number;
  ratio: number;
  met: boolean;
}

/**
 * Progress towards a chapter goal. Trait level and tier goals are absolute
 * (reach level 8); a completions goal counts from the chapter's start, so
 * `baseline` is subtracted.
 */
export function chapterProgress(p: { goalKind: ChapterGoalKind; goalTarget: number; baseline: number; current: number }): ChapterProgress {
  const target = Math.max(1, p.goalTarget);
  const value = Math.max(0, p.goalKind === "completions" ? p.current - p.baseline : p.current);
  return { value, target, ratio: Math.min(1, value / target), met: value >= target };
}

export function describeGoal(goalKind: ChapterGoalKind, target: number, traitShort?: string): string {
  if (goalKind === "trait_level") return `${traitShort ?? "Trait"} level ${target}`;
  if (goalKind === "trait_tier") return `${traitShort ?? "Trait"} tier ${target}`;
  if (goalKind === "criteria") return `${target} criteria`;
  return `${target} completions`;
}

// ---------------------------------------------------------------- slips and comebacks

/** Days without any completion before the app treats it as a slip. */
export const SLIP_GAP_DAYS = 2;

export interface SlipState {
  slipped: boolean;
  /** Whole days since the last active day (0 = active today). */
  daysAway: number;
  reason: "streak_lost" | "away" | null;
}

/**
 * Has the user slipped? Either the daily streak just broke, or there has been
 * no completion for SLIP_GAP_DAYS days or more. Active today clears it.
 */
export function slipState(p: { today: string; lastActive: string | null; streakJustLost: boolean }): SlipState {
  if (!p.lastActive) return { slipped: false, daysAway: 0, reason: null };
  const daysAway = Math.max(0, diffDays(p.lastActive, p.today));
  if (daysAway === 0) return { slipped: false, daysAway, reason: null };
  if (p.streakJustLost) return { slipped: true, daysAway, reason: "streak_lost" };
  if (daysAway > SLIP_GAP_DAYS) return { slipped: true, daysAway, reason: "away" };
  return { slipped: false, daysAway, reason: null };
}

/**
 * A completion today counts as a comeback when the previous active day was
 * more than SLIP_GAP_DAYS ago, or when the streak broke in between.
 */
export function isComeback(p: { today: string; lastActiveBefore: string | null; streakJustLost: boolean }): boolean {
  if (!p.lastActiveBefore) return false;
  const gap = diffDays(p.lastActiveBefore, p.today);
  if (gap <= 0) return false;
  return gap > SLIP_GAP_DAYS || (gap >= 2 && p.streakJustLost);
}

/** Next date to come back on: tomorrow, unless the user picked a later day. */
export function returnDate(today: string, inDays = 1): string {
  return addDays(today, Math.max(1, Math.min(14, Math.round(inDays))));
}

// ---------------------------------------------------------------- acceleration

export const ACCELERATION_WINDOW_DAYS = 21;
export const ACCELERATION_MIN_RATIO = 0.8;
/** Need at least this many due days in the window to judge a habit. */
export const ACCELERATION_MIN_DUE = 8;

export interface AccelerationInput {
  trackingType: HabitTrackingType;
  targetValue: number;
  effort: Effort;
  /** Days in the window where the habit was due. */
  dueDays: number;
  /** Due days completed at full target. */
  fullDays: number;
  /** Last time the habit was levelled up, as a logical date. */
  leveledUpOn: string | null;
  today: string;
}

export interface AccelerationSuggestion {
  kind: "target" | "effort";
  from: number | Effort;
  to: number | Effort;
  ratio: number;
}

/** Round a raised target to a friendly step for its size. */
function friendlyStep(value: number, trackingType: HabitTrackingType): number {
  if (trackingType === "pomodoro") return 1;
  return value >= 40 ? 5 : 1;
}

/**
 * Suggest raising a habit's challenge once it has been done at full target on
 * at least 80% of its due days in the last 21 days. Counter and pomodoro
 * habits get a target about 25% higher (pomodoros at most 24); binary habits move up one effort step.
 * Nothing is suggested within a window of the last level-up, or at the top.
 */
export function accelerationSuggestion(h: AccelerationInput): AccelerationSuggestion | null {
  if (h.dueDays < ACCELERATION_MIN_DUE) return null;
  if (h.leveledUpOn && diffDays(h.leveledUpOn, h.today) < ACCELERATION_WINDOW_DAYS) return null;
  const ratio = h.fullDays / h.dueDays;
  if (ratio < ACCELERATION_MIN_RATIO) return null;
  if (h.trackingType === "binary" || h.targetValue <= 1) {
    const i = EFFORTS.indexOf(h.effort);
    if (i < 0 || i >= EFFORTS.length - 1) return null;
    return { kind: "effort", from: h.effort, to: EFFORTS[i + 1]!, ratio };
  }
  const step = friendlyStep(h.targetValue, h.trackingType);
  const raised = Math.max(h.targetValue + step, Math.round((h.targetValue * 1.25) / step) * step);
  if (h.trackingType === "pomodoro" && raised > 24) return null;
  return { kind: "target", from: h.targetValue, to: raised, ratio };
}

// ---------------------------------------------------------------- next small step

export interface StepCandidate {
  id: string;
  kind: "habit" | "task";
  title: string;
  traits: readonly TraitKey[];
  done: boolean;
  /** Smaller fallback target, when the item has one. */
  minimumValue?: number | null;
  effort: Effort;
}

/**
 * Pick the one item to suggest as "the next small step": not done yet, trains
 * a focus trait if possible, and as light as possible (minimum version first,
 * then lower effort). Ties keep queue order.
 */
export function nextSmallStep<T extends StepCandidate>(queue: readonly T[], focusTraits: readonly TraitKey[]): T | null {
  const open = queue.filter((q) => !q.done);
  if (open.length === 0) return null;
  const focus = new Set(focusTraits);
  const score = (q: T) =>
    (q.traits.some((t) => focus.has(t)) ? 0 : 100) + (q.minimumValue ? 0 : 10) + EFFORTS.indexOf(q.effort);
  return open.reduce((best, q) => (score(q) < score(best) ? q : best));
}

// ---------------------------------------------------------------- current stage

/** Active days in a chapter needed to reach Discipline, Persistence, and Resilience without a comeback. */
export const DISCIPLINE_DAYS = 7;
export const PERSISTENCE_DAYS = 21;
export const RESILIENCE_DAYS = 42;

export interface StageInput {
  hasChapter: boolean;
  inspirationCount: number;
  /** Distinct days with a completion since the chapter started. */
  chapterActiveDays: number;
  /** Comebacks inside the chapter: an active day after a gap of more than SLIP_GAP_DAYS. */
  chapterReturns: number;
  goalMet: boolean;
}

/**
 * Where the user is in the loop: the furthest stage reached in this chapter.
 * Built only from counts that never shrink inside a chapter, so the marker
 * only moves forward; a slip shows as a comeback on Today, not as a step back.
 */
export function currentStage(s: StageInput): LoopStage {
  if (!s.hasChapter) return "aspiration";
  if (s.goalMet) return "achievement";
  if (s.inspirationCount === 0) return "inspiration";
  if (s.chapterActiveDays < DISCIPLINE_DAYS) return "motivation";
  if (s.chapterActiveDays < PERSISTENCE_DAYS) return "discipline";
  if (s.chapterReturns === 0 && s.chapterActiveDays < RESILIENCE_DAYS) return "persistence";
  return "resilience";
}

export type MilestoneKind = "chapter" | "inspiration" | "active_days" | "comeback_or_days" | "goal";

export interface StageMilestone {
  /** The stage this milestone unlocks. */
  stage: LoopStage;
  kind: MilestoneKind;
  value: number;
  target: number;
}

/** What it takes to reach the next stage, for the hint under the loop. Null once the goal is met. */
export function nextMilestone(s: StageInput, goal?: { value: number; target: number }): StageMilestone | null {
  const stage = currentStage(s);
  const days = (to: LoopStage, target: number, kind: MilestoneKind = "active_days") => ({ stage: to, kind, value: s.chapterActiveDays, target });
  switch (stage) {
    case "aspiration":
      return { stage: "inspiration", kind: "chapter", value: 0, target: 1 };
    case "inspiration":
      return { stage: "motivation", kind: "inspiration", value: 0, target: 1 };
    case "motivation":
      return days("discipline", DISCIPLINE_DAYS);
    case "discipline":
      return days("persistence", PERSISTENCE_DAYS);
    case "persistence":
      return days("resilience", RESILIENCE_DAYS, "comeback_or_days");
    case "resilience":
      return { stage: "achievement", kind: "goal", value: goal?.value ?? 0, target: goal?.target ?? 1 };
    default:
      return null;
  }
}

/** Distinct active dates (ascending) → active days and comebacks inside them. */
export function chapterRhythm(activeDates: readonly string[]): { activeDays: number; returns: number } {
  let returns = 0;
  for (let i = 1; i < activeDates.length; i++) if (diffDays(activeDates[i - 1]!, activeDates[i]!) > SLIP_GAP_DAYS) returns++;
  return { activeDays: activeDates.length, returns };
}
