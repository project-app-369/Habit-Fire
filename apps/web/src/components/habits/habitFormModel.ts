import { WEEKDAYS, parseFrequencyRule, type Effort, type Messages, type TraitKey, type WeekdayKey } from "@habit-fire/core";
import type { Habit } from "@/lib/api";

// The habit form's data and labels. Kept apart from the form itself so list pages can use them
// without loading the form (and its pickers) until a sheet actually opens.
const BUCKETS = ["morning", "afternoon", "evening", "anytime"] as const;
const TRACKING = ["binary", "counter", "pomodoro"] as const;

export interface FormState {
  title: string;
  icon: string | null;
  days: WeekdayKey[];
  trackingType: (typeof TRACKING)[number];
  /** The active mode's target. Each mode also keeps its own (below), so switching never mixes them. */
  targetValue: number;
  counterTarget: number;
  pomodoroTarget: number;
  /** Counter only: "glasses", "km"… (empty = plain count). */
  unit: string;
  effort: Effort;
  traits: TraitKey[];
  customTraits: string[];
  timeBucket: (typeof BUCKETS)[number];
  pomodoroMinutes: number;
  estimatedPomodoros: number;
}

export const EMPTY: FormState = {
  title: "",
  icon: null,
  days: [...WEEKDAYS],
  trackingType: "binary",
  targetValue: 1,
  counterTarget: 1,
  pomodoroTarget: 4,
  unit: "",
  effort: "medium",
  traits: [],
  customTraits: [],
  timeBucket: "anytime",
  pomodoroMinutes: 25,
  estimatedPomodoros: 0,
};

export function toForm(h: Habit): FormState {
  return {
    title: h.title,
    icon: h.icon,
    days: parseFrequencyRule(h.frequencyRule),
    trackingType: (TRACKING as readonly string[]).includes(h.trackingType) ? (h.trackingType as FormState["trackingType"]) : "counter",
    targetValue: h.targetValue,
    counterTarget: h.trackingType === "counter" ? h.targetValue : h.counterTarget || 1,
    pomodoroTarget: h.trackingType === "pomodoro" ? h.targetValue : h.estimatedPomodoros || 4,
    unit: h.unit ?? "",
    effort: h.effort as Effort,
    traits: h.traits as TraitKey[],
    customTraits: h.customTraits,
    timeBucket: h.timeBucket as FormState["timeBucket"],
    pomodoroMinutes: h.pomodoroMinutes,
    estimatedPomodoros: h.estimatedPomodoros,
  };
}

export function frequencyLabel(m: Messages, rule: string) {
  const days = parseFrequencyRule(rule);
  return days.length === 7 ? m.habits.everyDay : days.map((d) => m.weekdays.short[d]).join(", ");
}
