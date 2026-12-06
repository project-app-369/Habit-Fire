"use client";

import { useState, type FormEvent } from "react";
import { Check, X } from "lucide-react";
import { PomodoroIcon } from "@/components/ui/PomodoroIcon";
import {
  EFFORTS,
  WEEKDAYS,
  effortBaseXp,
  parseFrequencyRule,
  splitTraitXp,
  traitShort,
  type Effort,
  type Messages,
  type TraitKey,
  type WeekdayKey,
} from "@habit-fire/core";
import { TraitPicker } from "@/components/traits/TraitPicker";
import { useToast } from "@/components/Toasts";
import { Segmented } from "@/components/ui/Segmented";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { IconField } from "@/components/ui/IconPicker";
import { api, type Habit } from "@/lib/api";
import { useT } from "@/lib/i18n";

const BUCKETS = ["morning", "afternoon", "evening", "anytime"] as const;
const TRACKING = ["binary", "counter", "pomodoro"] as const;
/** Counter targets on the dial: 1-100, then bigger round numbers (steps, ml, pages). */
const COUNTER_TARGETS = (current: number) =>
  [...new Set([...numberRange(1, 100, 1, [current]), 150, 200, 250, 300, 500, 1000, 2000, 5000, 10000])].sort((a, b) => a - b);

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

/** Create or edit a habit. `habitId` null = new habit. */
export function HabitForm({
  habitId,
  initial,
  onSaved,
  onCancel,
  bare = false,
}: {
  habitId: string | null;
  initial: FormState;
  onSaved: (h: Habit) => void;
  onCancel: () => void;
  /** Inside a sheet: no card and no title row (the sheet has them). */
  bare?: boolean;
}) {
  const [form, setForm] = useState<FormState>(initial);
  const toast = useToast();
  const m = useT();

  async function save(e: FormEvent) {
    e.preventDefault();
    if (form.days.length === 0) return toast("error", m.habits.pickDay);
    const body = {
      title: form.title,
      icon: form.icon,
      frequencyRule: form.days.length === 7 ? "daily" : `days:${form.days.join(",")}`,
      trackingType: form.trackingType,
      targetValue: form.trackingType === "binary" ? 1 : Number(form.targetValue),
      // Kept in every mode (shown only for Counter), so switching away and back keeps it.
      unit: form.unit.trim() || null,
      effort: form.effort,
      traits: form.traits,
      customTraits: form.customTraits,
      timeBucket: form.timeBucket,
      pomodoroMinutes: Number(form.pomodoroMinutes),
      // A pomodoro habit's daily focus goal is its pomodoro count.
      // The pomodoro target, kept while the habit is in another mode (the counter one is kept by the server).
      estimatedPomodoros: form.trackingType === "pomodoro" ? Number(form.targetValue) : Number(form.pomodoroTarget),
    };
    try {
      const res = habitId
        ? await api<{ habit: Habit }>(`/api/habits/${habitId}`, { method: "PATCH", body })
        : await api<{ habit: Habit }>("/api/habits", { body });
      toast("info", m.habits.saved);
      onSaved(res.habit);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  return (
    <form onSubmit={save} className={bare ? "flex flex-col gap-3 pb-2" : "card flex flex-col gap-3 p-4"}>
      {!bare && (
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">{habitId ? m.habits.editHabit : m.habits.newHabit}</h2>
          <button type="button" onClick={onCancel} aria-label={m.common.close}>
            <X className="h-4 w-4 text-zinc-400" />
          </button>
        </div>
      )}
      <IconField value={form.icon} onChange={(icon) => setForm({ ...form, icon })}>
        <input
          className="input"
          placeholder={m.habits.titlePlaceholder}
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          required
          maxLength={160}
        />
      </IconField>

      <div className="flex flex-col gap-1">
        <span className="text-xs text-zinc-400">{m.habits.days}</span>
        <div className="seg" style={{ "--seg-cols": 7, "--seg-cols-wide": 7 } as React.CSSProperties} role="group" aria-label={m.habits.days} data-no-swipe>
          {WEEKDAYS.map((d) => {
            const on = form.days.includes(d);
            return (
              <button
                type="button"
                key={d}
                aria-pressed={on}
                onClick={() =>
                  setForm({
                    ...form,
                    days: on ? form.days.filter((x) => x !== d) : [...form.days, d],
                  })
                }
                aria-label={m.weekdays.long[d]}
                className={`seg-btn ${on ? "seg-on" : ""}`}
              >
                <span className="sm:hidden">{m.weekdays.tiny[d]}</span>
                <span className="hidden sm:inline">{m.weekdays.short[d]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <TraitPicker value={form.traits} customValue={form.customTraits} onChange={(traits, customTraits) => setForm({ ...form, traits, customTraits })} />

      <div className="flex flex-col gap-1.5">
        <Segmented
          label={m.habits.mode}
          value={form.trackingType}
          options={TRACKING.map((v) => ({ value: v, label: m.trackingShort[v], title: m.tracking[v] }))}
          onChange={(v) =>
            setForm({
              ...form,
              trackingType: v,
              // Each mode brings back its own target: a counter's 8 glasses never become 8 pomodoros.
              targetValue: v === "binary" ? 1 : v === "pomodoro" ? form.pomodoroTarget : form.counterTarget,
            })
          }
        />
        <p className="text-xs text-zinc-500">{m.habits.modeHint[form.trackingType]}</p>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Segmented
          label={m.habits.effort}
          value={form.effort}
          options={EFFORTS.map((v) => ({ value: v, label: m.effort[v] }))}
          onChange={(v) => setForm({ ...form, effort: v })}
        />
        <Segmented
          label={m.habits.time}
          value={form.timeBucket}
          options={BUCKETS.map((v) => ({ value: v, label: m.buckets[v] }))}
          onChange={(v) => setForm({ ...form, timeBucket: v })}
        />
      </div>

      {form.trackingType !== "binary" && (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {form.trackingType === "counter" && (
          <>
            <WheelPicker
              label={m.habits.targetCount}
              unit={form.unit.trim() || "×"}
              value={form.targetValue}
              options={numberOptions(COUNTER_TARGETS(form.targetValue))}
              onChange={(v) => setForm({ ...form, targetValue: v, counterTarget: v })}
            />
            <label className="flex flex-col gap-1">
              <span className="text-xs text-zinc-400">{m.habits.unit}</span>
              <input
                className="input"
                placeholder={m.habits.unitPlaceholder}
                value={form.unit}
                maxLength={16}
                onChange={(e) => setForm({ ...form, unit: e.target.value })}
              />
            </label>
          </>
        )}
        {form.trackingType === "pomodoro" && (
          <>
            <WheelPicker
              label={m.habits.pomodoroCount}
              unit={<PomodoroIcon size={14} className="text-accent" />}
              unitLabel={m.tasks.pomodoro}
              value={form.targetValue}
              options={numberOptions(numberRange(1, 24, 1, [form.targetValue]))}
              onChange={(v) => setForm({ ...form, targetValue: v, pomodoroTarget: v })}
            />
            <WheelPicker
              label={m.habits.pomodoroLength}
              unit={m.common.min}
              value={form.pomodoroMinutes}
              options={numberOptions(numberRange(5, 120, 5, [form.pomodoroMinutes]))}
              onChange={(v) => setForm({ ...form, pomodoroMinutes: v })}
            />
          </>
        )}
      </div>
      )}
      <p className="text-xs text-zinc-500">
        {m.habits.baseReward(
          effortBaseXp(form.effort),
          Object.entries(splitTraitXp(effortBaseXp(form.effort), form.traits))
            .map(([k, v]) => `${v} ${traitShort(m, k)}`)
            .join(", "),
        )}
        {form.trackingType === "pomodoro" && ` ${m.habits.rewardNote}`}
      </p>
      <button className="save-icon-btn self-start" aria-label={m.habits.saveHabit} title={m.habits.saveHabit}>
        <Check className="h-5 w-5" strokeWidth={3} />
      </button>
    </form>
  );
}
