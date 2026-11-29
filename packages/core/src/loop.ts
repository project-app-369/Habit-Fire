import { addDays, diffDays } from "./calendar.js";
import { EFFORTS } from "./rhythm.js";
import type { Effort, HabitTrackingType } from "./types.js";
import type { TraitKey } from "./traits.js";

// ---------------------------------------------------------------- the growth loop

/**
 * The growth loop: eight stages a person moves through, and back around.
 * After a goal is reached the next chapter starts from Inspiration; a slip
 * anywhere returns to Resilience, which rebuilds the rhythm.
 */
export type LoopStage =
  | "inspiration"
  | "aspiration"
  | "motivation"
  | "discipline"
  | "resilience"
  | "persistence"
  | "acceleration"
  | "achievement";

export interface LoopStageDef {
  key: LoopStage;
  name: string;
  /** What the app offers at this stage. */
  description: string;
}

export const LOOP_STAGES: readonly LoopStageDef[] = [
  { key: "inspiration", name: "Inspiration", description: "Save quotes, images and role models that spark something." },
  { key: "aspiration", name: "Aspiration", description: "Decide who you are becoming, which traits matter and the goal." },
  { key: "motivation", name: "Motivation", description: "Remember why you started and take one small next step." },
  { key: "discipline", name: "Discipline", description: "Do the tasks, habits and focus sessions planned for today." },
  { key: "resilience", name: "Resilience", description: "Missed a beat? Do the minimum version or plan your return." },
  { key: "persistence", name: "Persistence", description: "See what has added up: streaks, history and every comeback." },
  { key: "acceleration", name: "Acceleration", description: "The rhythm is steady, so raise the challenge a little." },
  { key: "achievement", name: "Goal achieved", description: "Celebrate, review the chapter and open the next one." },
];

export function loopStage(key: LoopStage): LoopStageDef {
  return LOOP_STAGES.find((s) => s.key === key)!;
}

// ---------------------------------------------------------------- chapters

export type ChapterGoalKind = "trait_level" | "trait_tier" | "completions";
export const CHAPTER_GOAL_KINDS: readonly ChapterGoalKind[] = ["trait_level", "trait_tier", "completions"];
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
  if (trackingType === "duration") return value >= 30 ? 5 : 1;
  return value >= 40 ? 5 : 1;
}

/**
 * Suggest raising a habit's challenge once it has been done at full target on
 * at least 80% of its due days in the last 21 days. Counter and duration
 * habits get a target about 25% higher; binary habits move up one effort step.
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

export interface StageInput {
  hasChapter: boolean;
  inspirationCount: number;
  slipped: boolean;
  goalMet: boolean;
  hasAcceleration: boolean;
  currentStreak: number;
  completedToday: number;
  remainingToday: number;
}

/**
 * Where the user is in the loop right now. Derived, never stored, so it always
 * reflects today's state. Order matters: a met goal outranks everything, a slip
 * outranks daily routine, and a fresh day starts at Motivation.
 */
export function currentStage(s: StageInput): LoopStage {
  if (s.goalMet) return "achievement";
  if (!s.hasChapter) return s.inspirationCount === 0 ? "inspiration" : "aspiration";
  if (s.slipped && s.completedToday === 0) return "resilience";
  if (s.completedToday === 0 && s.remainingToday > 0) return "motivation";
  if (s.remainingToday > 0) return "discipline";
  if (s.hasAcceleration) return "acceleration";
  if (s.currentStreak >= 7) return "persistence";
  return "discipline";
}
