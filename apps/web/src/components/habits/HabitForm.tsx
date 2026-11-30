"use client";

import { useState, type FormEvent } from "react";
import { X } from "lucide-react";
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
  targetValue: number;
  /** Counter only: "glasses", "km"… (empty = plain count). */
  unit: string;
  /** 0 = no minimum version. */
  minimumValue: number;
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
  unit: "",
  minimumValue: 0,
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
    unit: h.unit ?? "",
    minimumValue: h.minimumValue ?? 0,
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
      unit: form.trackingType === "counter" ? form.unit.trim() || null : null,
      minimumValue: form.minimumValue > 0 ? form.minimumValue : null,
      effort: form.effort,
      traits: form.traits,
      customTraits: form.customTraits,
      timeBucket: form.timeBucket,
      pomodoroMinutes: Number(form.pomodoroMinutes),
      // A pomodoro habit's daily focus goal is its pomodoro count.
      estimatedPomodoros: form.trackingType === "pomodoro" ? Number(form.targetValue) : 0,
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
              minimumValue: 0,
              // A sensible starting target for each mode.
              targetValue: v === "binary" ? 1 : v === "pomodoro" ? Math.min(Math.max(form.targetValue, 2), 24) : Math.max(form.targetValue, 1),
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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {form.trackingType === "counter" && (
          <>
            <WheelPicker
              label={m.habits.targetCount}
              unit={form.unit.trim() || "×"}
              value={form.targetValue}
              options={numberOptions(COUNTER_TARGETS(form.targetValue))}
              onChange={(v) => setForm({ ...form, targetValue: v, minimumValue: form.minimumValue >= v ? 0 : form.minimumValue })}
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
              onChange={(v) => setForm({ ...form, targetValue: v, minimumValue: form.minimumValue >= v ? 0 : form.minimumValue })}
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
        <WheelPicker
          label={m.habits.minimumVersion}
          unit={form.minimumValue > 0 && form.trackingType !== "binary" ? (form.trackingType === "pomodoro" ? "×" : form.unit.trim() || "×") : undefined}
          value={form.minimumValue}
          options={numberOptions(
            [
              0,
              ...numberRange(1, form.trackingType === "binary" ? 10 : Math.max(1, form.targetValue - 1), 1, form.minimumValue ? [form.minimumValue] : []),
            ].filter((v) => form.trackingType === "binary" || v < form.targetValue),
            (n) => (n === 0 ? m.common.off : String(n)),
          )}
          onChange={(v) => setForm({ ...form, minimumValue: v })}
        />
        {form.trackingType !== "pomodoro" && (
          <WheelPicker
            label={m.habits.pomodoroLength}
            unit={m.common.min}
            value={form.pomodoroMinutes}
            options={numberOptions(numberRange(5, 120, 5, [form.pomodoroMinutes]))}
            onChange={(v) => setForm({ ...form, pomodoroMinutes: v })}
          />
        )}
      </div>
      <p className="text-xs text-zinc-500">
        {m.habits.baseReward(
          effortBaseXp(form.effort),
          Object.entries(splitTraitXp(effortBaseXp(form.effort), form.traits))
            .map(([k, v]) => `${v} ${traitShort(m, k)}`)
            .join(", "),
        )}{" "}
        {m.habits.rewardNote}
      </p>
      <button className="btn btn-primary self-start">{m.habits.saveHabit}</button>
    </form>
  );
}
