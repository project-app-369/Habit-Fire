"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import {
  EFFORTS,
  EFFORT_LABEL,
  WEEKDAYS,
  effortBaseXp,
  getTrait,
  parseFrequencyRule,
  splitTraitXp,
  type Effort,
  type TraitKey,
  type WeekdayKey,
} from "@habit-fire/core";
import { AppShell, ShellAction } from "@/components/AppShell";
import { HabitLibrary } from "@/components/habits/HabitLibrary";
import { TraitPicker } from "@/components/traits/TraitPicker";
import { useToast } from "@/components/Toasts";
import { FOCUS_LOGGED_EVENT } from "@/components/focus/FocusProvider";
import { Segmented } from "@/components/ui/Segmented";
import {
  WheelPicker,
  numberOptions,
  numberRange,
} from "@/components/ui/WheelPicker";
import { IconField } from "@/components/ui/IconPicker";
import { api, type Habit } from "@/lib/api";
const BUCKETS = ["morning", "afternoon", "evening", "anytime"] as const;
const TRACKING = ["binary", "counter", "duration"] as const;
interface FormState {
  title: string;
  notes: string;
  icon: string | null;
  days: WeekdayKey[];
  trackingType: (typeof TRACKING)[number];
  targetValue: number;
  /** 0 = no minimum version. */
  minimumValue: number;
  effort: Effort;
  traits: TraitKey[];
  timeBucket: (typeof BUCKETS)[number];
  pomodoroMinutes: number;
  estimatedPomodoros: number;
}
const EMPTY: FormState = {
  title: "",
  notes: "",
  icon: null,
  days: [...WEEKDAYS],
  trackingType: "binary",
  targetValue: 1,
  minimumValue: 0,
  effort: "medium",
  traits: [],
  timeBucket: "anytime",
  pomodoroMinutes: 25,
  estimatedPomodoros: 0,
};
function toForm(h: Habit): FormState {
  return {
    title: h.title,
    notes: h.notes ?? "",
    icon: h.icon,
    days: parseFrequencyRule(h.frequencyRule),
    trackingType: h.trackingType as FormState["trackingType"],
    targetValue: h.targetValue,
    minimumValue: h.minimumValue ?? 0,
    effort: h.effort as Effort,
    traits: h.traits as TraitKey[],
    timeBucket: h.timeBucket as FormState["timeBucket"],
    pomodoroMinutes: h.pomodoroMinutes,
    estimatedPomodoros: h.estimatedPomodoros,
  };
}
export default function HabitsPage() {
  const { t: tx, localeTag } = useLocale();
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);

  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const load = useCallback(async () => {
    const res = await api<{
      habits: Habit[];
    }>("/api/habits?archived=1");
    setHabits(res.habits);
  }, []);
  useEffect(() => {
    load().catch((e) => toast("error", e.message));
  }, [load, toast]);
  // Focus on a duration habit adds minutes; refresh so streaks and progress stay current.
  useEffect(() => {
    const onLogged = () => void load().catch(() => {});
    window.addEventListener(FOCUS_LOGGED_EVENT, onLogged);
    return () => window.removeEventListener(FOCUS_LOGGED_EVENT, onLogged);
  }, [load]);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (form.days.length === 0) return toast("error", "Pick at least one day");
    setSaving(true);
    const body = {
      title: form.title,
      notes: form.notes,
      icon: form.icon,
      frequencyRule:
        form.days.length === 7 ? "daily" : `days:${form.days.join(",")}`,
      trackingType: form.trackingType,
      targetValue:
        form.trackingType === "binary" ? 1 : Number(form.targetValue),
      minimumValue: form.minimumValue > 0 ? form.minimumValue : null,
      effort: form.effort,
      traits: form.traits,
      timeBucket: form.timeBucket,
      pomodoroMinutes: Number(form.pomodoroMinutes),
      estimatedPomodoros: Number(form.estimatedPomodoros),
    };
    try {
      if (editing === "new") await api("/api/habits", { body });
      else await api(`/api/habits/${editing}`, { method: "PATCH", body });
      await load();
      setEditing(null);
      toast("info", "Habit saved");
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setSaving(false);
    }
  }
  async function setArchived(h: Habit, isArchived: boolean) {
    if (saving) return;
    setSaving(true);
    try {
      await api(`/api/habits/${h.id}`, {
        method: "PATCH",
        body: { isArchived },
      });
      await load();
    } finally {
      setSaving(false);
    }
  }
  async function remove(h: Habit) {
    if (
      !window.confirm(
        `${tx("Delete")} "${h.title}"? ${tx("Archiving keeps the history.")}`,
      )
    )
      return;
    await api(`/api/habits/${h.id}`, { method: "DELETE" });
    await load();
  }

  return (
    <AppShell
      actions={
        <ShellAction
          tone="primary"
          label="New habit"
          className="habit-create-action"
          onClick={() => {
            setForm(EMPTY);
            setEditing("new");
          }}
        >
          <Plus />
          <span className="hidden sm:inline">{tx("New habit")}</span>
        </ShellAction>
      }
    >
      {editing && (
        <form onSubmit={save} className="card flex flex-col gap-3 p-4">
          <fieldset disabled={saving} className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">
                {editing === "new" ? tx("New habit") : tx("Edit habit")}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="btn btn-ghost"
                aria-label={tx("Back to habits")}
              >
                <ArrowLeft className="h-4 w-4" />
                {tx("Back")}
              </button>
            </div>
            <IconField
              value={form.icon}
              onChange={(icon) => setForm({ ...form, icon })}
            >
              <input
                className="input"
                aria-label={tx("Habit title")}
                autoFocus
                placeholder={tx("e.g. Read 15 pages")}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
                maxLength={160}
              />
            </IconField>

            <div className="flex flex-col gap-1">
              <span className="text-xs text-zinc-400">
                <LocaleText text={"Days"} />
              </span>
              <div
                className="seg"
                style={
                  {
                    "--seg-cols": 7,
                    "--seg-cols-wide": 7,
                  } as React.CSSProperties
                }
                role="group"
                aria-label={tx("Days")}
                data-no-swipe
              >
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
                          days: on
                            ? form.days.filter((x) => x !== d)
                            : [...form.days, d],
                        })
                      }
                      aria-label={tx(d)}
                      className={`seg-btn ${on ? "seg-on" : ""}`}
                    >
                      <span>{tx(d)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="journey-field">
              {tx("Notes")}
              <textarea
                className="input min-h-24"
                maxLength={5000}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder={tx("Notes for this habit")}
              />
            </label>
            <TraitPicker
              value={form.traits}
              onChange={(traits) => setForm({ ...form, traits })}
            />

            <div className="grid gap-3 lg:grid-cols-2">
              <Segmented
                label={tx("Tracking")}
                className="capitalize"
                value={form.trackingType}
                options={TRACKING.map((v) => ({ value: v, label: v }))}
                onChange={(v) =>
                  setForm({
                    ...form,
                    trackingType: v,
                    minimumValue: 0,
                    // Give each measured type a sensible starting target on the dial.
                    targetValue:
                      v === "duration" && form.targetValue < 5
                        ? 30
                        : v === "counter" && form.trackingType === "duration"
                          ? 1
                          : form.targetValue,
                  })
                }
              />
              <Segmented
                label={tx("Effort")}
                value={form.effort}
                options={EFFORTS.map((v) => ({
                  value: v,
                  label: EFFORT_LABEL[v],
                }))}
                onChange={(v) => setForm({ ...form, effort: v })}
              />
              <Segmented
                label={tx("Time")}
                className="capitalize"
                value={form.timeBucket}
                options={BUCKETS.map((v) => ({ value: v, label: v }))}
                onChange={(v) => setForm({ ...form, timeBucket: v })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {form.trackingType !== "binary" && (
                <WheelPicker
                  label={
                    form.trackingType === "duration" ? "Target" : "Target count"
                  }
                  unit={form.trackingType === "duration" ? "min" : "×"}
                  value={form.targetValue}
                  options={numberOptions(
                    form.trackingType === "duration"
                      ? numberRange(5, 300, 5, [form.targetValue])
                      : numberRange(1, 100, 1, [form.targetValue]),
                  )}
                  onChange={(v) =>
                    setForm({
                      ...form,
                      targetValue: v,
                      minimumValue:
                        form.minimumValue >= v ? 0 : form.minimumValue,
                    })
                  }
                />
              )}
              <WheelPicker
                label={tx("Minimum version")}
                unit={
                  form.minimumValue > 0 && form.trackingType !== "binary"
                    ? form.trackingType === "duration"
                      ? "min"
                      : "×"
                    : undefined
                }
                value={form.minimumValue}
                options={numberOptions(
                  [
                    0,
                    ...numberRange(
                      1,
                      form.trackingType === "binary"
                        ? 10
                        : Math.max(1, form.targetValue - 1),
                      1,
                      form.minimumValue ? [form.minimumValue] : [],
                    ),
                  ].filter(
                    (v) =>
                      form.trackingType === "binary" || v < form.targetValue,
                  ),
                  (n) => (n === 0 ? "Off" : String(n)),
                )}
                onChange={(v) => setForm({ ...form, minimumValue: v })}
              />
              <WheelPicker
                label={tx("Pomodoro length")}
                unit={tx("min")}
                value={form.pomodoroMinutes}
                options={numberOptions(
                  numberRange(5, 120, 5, [form.pomodoroMinutes]),
                )}
                onChange={(v) => setForm({ ...form, pomodoroMinutes: v })}
              />
              <WheelPicker
                label={tx("Daily focus goal")}
                unit={form.estimatedPomodoros > 0 ? "🍅" : undefined}
                value={form.estimatedPomodoros}
                options={numberOptions(numberRange(0, 20), (n) =>
                  n === 0 ? "Off" : String(n),
                )}
                onChange={(v) => setForm({ ...form, estimatedPomodoros: v })}
              />
            </div>
            <p className="text-xs text-zinc-500">
              <LocaleText text={"Base reward "} />
              {effortBaseXp(form.effort)}
              <LocaleText text={" XP"} />
              {form.traits.length > 0 &&
                ` (${Object.entries(
                  splitTraitXp(effortBaseXp(form.effort), form.traits),
                )
                  .map(([k, v]) => `${v} ${getTrait(k)?.short ?? k}`)
                  .join(", ")})`}
              <LocaleText
                text={
                  ". The minimum version is for hard days: half the reward, and your streak stays alive. Focus time on a duration habit counts toward its target."
                }
              />
            </p>
            <button className="btn btn-primary self-start" disabled={saving}>
              {saving ? tx("Saving…") : tx("Save habit")}
            </button>
          </fieldset>
        </form>
      )}

      <HabitLibrary
        habits={habits}
        editing={!!editing}
        refresh={load}
        onEdit={(h) => {
          setForm(toForm(h));
          setEditing(h.id);
        }}
        onArchive={setArchived}
        onRemove={remove}
      />
    </AppShell>
  );
}
