"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Archive,
  ArchiveRestore,
  Pencil,
  Play,
  Plus,
  Timer,
  Trash2,
  X,
} from "lucide-react";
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
import { ComboOverview } from "@/components/ascend/ComboOverview";
import { SubNav } from "@/components/SubNav";
import { EmptyState } from "@/components/ui/EmptyState";
import { TraitChips, TraitPicker } from "@/components/traits/TraitPicker";
import { useToast } from "@/components/Toasts";
import { FOCUS_LOGGED_EVENT, useFocus } from "@/components/focus/FocusProvider";
import { Segmented } from "@/components/ui/Segmented";
import {
  WheelPicker,
  numberOptions,
  numberRange,
} from "@/components/ui/WheelPicker";
import { IconField, ItemIcon } from "@/components/ui/IconPicker";
import { api, type Habit } from "@/lib/api";
const BUCKETS = ["morning", "afternoon", "evening", "anytime"] as const;
const TRACKING = ["binary", "counter", "duration"] as const;
interface FormState {
  title: string;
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
function frequencyLabel(rule: string) {
  const days = parseFrequencyRule(rule);
  return days.length === 7
    ? "Every day"
    : days.map((d) => d[0]!.toUpperCase() + d.slice(1)).join(", ");
}
export default function HabitsPage() {
  const { t: tx, localeTag } = useLocale();
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [showArchived, setShowArchived] = useState(false);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const focus = useFocus();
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
    } catch (e) {
      toast("error", (e as Error).message);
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
    await api(`/api/habits/${h.id}`, { method: "DELETE" }).catch((e) =>
      toast("error", e.message),
    );
    await load();
  }
  const visible = (habits ?? []).filter((h) => h.isArchived === showArchived);
  return (
    <AppShell
      actions={
        <ShellAction
          tone="primary"
          onClick={() => {
            setForm(EMPTY);
            setEditing("new");
          }}
        >
          <Plus /> New habit
        </ShellAction>
      }
    >
      {!editing && <ComboOverview />}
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
                aria-label={tx("Close")}
              >
                <X className="h-4 w-4 text-zinc-400" />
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
                      aria-label={d}
                      className={`seg-btn ${on ? "seg-on" : ""}`}
                    >
                      <span className="sm:hidden">{d.slice(0, 2)}</span>
                      <span className="hidden sm:inline">{d}</span>
                    </button>
                  );
                })}
              </div>
            </div>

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

      <SubNav
        label={tx("Habit status")}
        items={[
          {
            key: "active",
            label: "Active",
            count: (habits ?? []).filter((h) => !h.isArchived).length,
          },
          {
            key: "archived",
            label: "Archived",
            count: (habits ?? []).filter((h) => h.isArchived).length,
          },
        ]}
        value={showArchived ? "archived" : "active"}
        onChange={(k) => setShowArchived(k === "archived")}
      />

      {habits === null ? (
        <div className="skeleton h-40" />
      ) : visible.length === 0 ? (
        <EmptyState
          glyph={showArchived ? "scroll" : "repeat"}
          title={showArchived ? "No archived habits" : "Start your first habit"}
        >
          {showArchived
            ? tx("Habits you archive rest here and can be restored any time.")
            : tx(
                "Start with one small daily habit and pick the traits it builds. Every completion adds XP to them.",
              )}
        </EmptyState>
      ) : (
        <ul className="stagger grid gap-2 lg:grid-cols-2">
          {visible.map((h) => {
            const today = focus.summary?.byEntity[`habit:${h.id}`];
            const running = focus.timer?.target?.id === h.id;
            return (
              <li
                key={h.id}
                className={`card lift flex min-w-0 items-center justify-between gap-2 sm:gap-3 py-2.5 pl-2 pr-3 sm:pl-3 ${running ? "card-active" : ""}`}
              >
                <div className={`min-w-0 flex-1 ${h.icon ? "" : "pl-1"}`}>
                  <p className="flex min-w-0 items-center gap-2 text-sm font-medium">
                    <ItemIcon
                      icon={h.icon}
                      className={`text-xl ${h.isArchived ? "opacity-40 grayscale" : ""}`}
                    />
                    <span className="truncate">{h.title}</span>
                  </p>
                  <p className="meta flex flex-wrap items-center gap-x-1.5">
                    <TraitChips traits={h.traits} size={12} />
                    {frequencyLabel(h.frequencyRule)} · {h.timeBucket} ·{" "}
                    {EFFORT_LABEL[h.effort as Effort] ?? h.effort}
                    {h.trackingType !== "binary" &&
                      ` · ${h.targetValue}${h.trackingType === "duration" ? " min" : "x"}`}
                    {h.currentHabitStreak > 0 &&
                      ` · ${h.currentHabitStreak}d streak`}
                  </p>
                  {(today || h.estimatedPomodoros > 0) && (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-accent/90">
                      <Timer className="h-3 w-3" />
                      {today?.pomodoros ?? 0}
                      {h.estimatedPomodoros > 0 &&
                        `/${h.estimatedPomodoros}`}{" "}
                      <LocaleText text={"\uD83C\uDF45 today \u00B7 "} />
                      {Math.round((today?.seconds ?? 0) / 60)}
                      <LocaleText text={" min focus"} />
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 sm:gap-1">
                  {!h.isArchived && (
                    <IconBtn
                      disabled={saving}
                      label={running ? "Open timer" : "Start focus"}
                      onClick={() =>
                        running
                          ? focus.setSheetOpen(true)
                          : focus.start(
                              { kind: "habit", id: h.id, title: h.title },
                              h.pomodoroMinutes,
                            )
                      }
                    >
                      {running ? (
                        <Timer className=" h-4 w-4 text-accent" />
                      ) : (
                        <Play className="h-4 w-4" />
                      )}
                    </IconBtn>
                  )}
                  {!h.isArchived && (
                    <IconBtn
                      disabled={saving}
                      label={tx("Edit")}
                      onClick={() => {
                        setForm(toForm(h));
                        setEditing(h.id);
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </IconBtn>
                  )}
                  <IconBtn
                    disabled={saving}
                    label={h.isArchived ? "Restore" : "Archive"}
                    onClick={() => setArchived(h, !h.isArchived)}
                  >
                    {h.isArchived ? (
                      <ArchiveRestore className="h-4 w-4" />
                    ) : (
                      <Archive className="h-4 w-4" />
                    )}
                  </IconBtn>
                  <IconBtn
                    disabled={saving}
                    label={tx("Delete")}
                    danger
                    onClick={() => remove(h)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </IconBtn>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </AppShell>
  );
}
function IconBtn({
  label,
  onClick,
  danger,
  children,
  disabled,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
  disabled?: boolean;
}) {
  const { t: tx, localeTag } = useLocale();
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={tx(label)}
      aria-label={tx(label)}
      className={`icon-btn ${danger ? "icon-btn-danger" : ""}`}
    >
      {children}
    </button>
  );
}
