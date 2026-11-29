"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Archive, ArchiveRestore, Pencil, Play, Plus, Timer, Trash2, X } from "lucide-react";
import {
  EFFORTS,
  WEEKDAYS,
  effortBaseXp,
  effortLabel,
  parseFrequencyRule,
  splitTraitXp,
  traitShort,
  type Effort,
  type Messages,
  type TraitKey,
  type WeekdayKey,
} from "@habit-fire/core";
import { AppShell, ShellAction } from "@/components/AppShell";
import { SubNav } from "@/components/SubNav";
import { EmptyState } from "@/components/ui/EmptyState";
import { TraitChips, TraitPicker } from "@/components/traits/TraitPicker";
import { useToast } from "@/components/Toasts";
import { FOCUS_LOGGED_EVENT, useFocus } from "@/components/focus/FocusProvider";
import { Segmented } from "@/components/ui/Segmented";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { IconField, ItemIcon } from "@/components/ui/IconPicker";
import { api, type Habit } from "@/lib/api";
import { useT } from "@/lib/i18n";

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

function frequencyLabel(m: Messages, rule: string) {
  const days = parseFrequencyRule(rule);
  return days.length === 7 ? m.habits.everyDay : days.map((d) => m.weekdays.short[d]).join(", ");
}

export default function HabitsPage() {
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [showArchived, setShowArchived] = useState(false);
  const toast = useToast();
  const focus = useFocus();
  const m = useT();

  const load = useCallback(async () => {
    const res = await api<{ habits: Habit[] }>("/api/habits?archived=1");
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
    if (form.days.length === 0) return toast("error", m.habits.pickDay);
    const body = {
      title: form.title,
      icon: form.icon,
      frequencyRule: form.days.length === 7 ? "daily" : `days:${form.days.join(",")}`,
      trackingType: form.trackingType,
      targetValue: form.trackingType === "binary" ? 1 : Number(form.targetValue),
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
      setEditing(null);
      await load();
      toast("info", m.habits.saved);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  async function setArchived(h: Habit, isArchived: boolean) {
    await api(`/api/habits/${h.id}`, {
      method: "PATCH",
      body: { isArchived },
    }).catch((e) => toast("error", e.message));
    await load();
  }

  async function remove(h: Habit) {
    if (!window.confirm(m.habits.confirmDelete(h.title))) return;
    await api(`/api/habits/${h.id}`, { method: "DELETE" }).catch((e) => toast("error", e.message));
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
          <Plus /> {m.habits.newHabit}
        </ShellAction>
      }
    >
      {editing && (
        <form onSubmit={save} className="card flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{editing === "new" ? m.habits.newHabit : m.habits.editHabit}</h2>
            <button type="button" onClick={() => setEditing(null)} aria-label={m.common.close}>
              <X className="h-4 w-4 text-zinc-400" />
            </button>
          </div>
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

          <TraitPicker value={form.traits} onChange={(traits) => setForm({ ...form, traits })} />

          <div className="grid gap-3 lg:grid-cols-2">
            <Segmented
              label={m.habits.tracking}
              value={form.trackingType}
              options={TRACKING.map((v) => ({
                value: v,
                label: m.trackingShort[v],
                title: m.tracking[v],
              }))}
              onChange={(v) =>
                setForm({
                  ...form,
                  trackingType: v,
                  minimumValue: 0,
                  // Give each measured type a sensible starting target on the dial.
                  targetValue: v === "duration" && form.targetValue < 5 ? 30 : v === "counter" && form.trackingType === "duration" ? 1 : form.targetValue,
                })
              }
            />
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
            {form.trackingType !== "binary" && (
              <WheelPicker
                label={form.trackingType === "duration" ? m.habits.target : m.habits.targetCount}
                unit={form.trackingType === "duration" ? m.common.min : "×"}
                value={form.targetValue}
                options={numberOptions(
                  form.trackingType === "duration" ? numberRange(5, 300, 5, [form.targetValue]) : numberRange(1, 100, 1, [form.targetValue]),
                )}
                onChange={(v) =>
                  setForm({
                    ...form,
                    targetValue: v,
                    minimumValue: form.minimumValue >= v ? 0 : form.minimumValue,
                  })
                }
              />
            )}
            <WheelPicker
              label={m.habits.minimumVersion}
              unit={form.minimumValue > 0 && form.trackingType !== "binary" ? (form.trackingType === "duration" ? m.common.min : "×") : undefined}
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
            <WheelPicker
              label={m.habits.pomodoroLength}
              unit={m.common.min}
              value={form.pomodoroMinutes}
              options={numberOptions(numberRange(5, 120, 5, [form.pomodoroMinutes]))}
              onChange={(v) => setForm({ ...form, pomodoroMinutes: v })}
            />
            <WheelPicker
              label={m.habits.dailyFocusGoal}
              unit={form.estimatedPomodoros > 0 ? "🍅" : undefined}
              value={form.estimatedPomodoros}
              options={numberOptions(numberRange(0, 20), (n) => (n === 0 ? m.common.off : String(n)))}
              onChange={(v) => setForm({ ...form, estimatedPomodoros: v })}
            />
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
      )}

      <SubNav
        label={m.habits.status}
        items={[
          {
            key: "active",
            label: m.habits.active,
            count: (habits ?? []).filter((h) => !h.isArchived).length,
          },
          {
            key: "archived",
            label: m.habits.archived,
            count: (habits ?? []).filter((h) => h.isArchived).length,
          },
        ]}
        value={showArchived ? "archived" : "active"}
        onChange={(k) => setShowArchived(k === "archived")}
      />

      {habits === null ? (
        <div className="skeleton h-40" />
      ) : visible.length === 0 ? (
        <EmptyState glyph={showArchived ? "scroll" : "repeat"} title={showArchived ? m.habits.noArchived : m.habits.startFirst}>
          {showArchived ? m.habits.noArchivedBody : m.habits.startFirstBody}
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
                    <ItemIcon icon={h.icon} className={`text-xl ${h.isArchived ? "opacity-40 grayscale" : ""}`} />
                    <span className="truncate">{h.title}</span>
                  </p>
                  <p className="meta flex flex-wrap items-center gap-x-1.5">
                    <TraitChips traits={h.traits} size={12} />
                    {frequencyLabel(m, h.frequencyRule)} · {m.buckets[h.timeBucket as keyof typeof m.buckets] ?? h.timeBucket} · {effortLabel(m, h.effort)}
                    {h.trackingType !== "binary" && ` · ${h.targetValue}${h.trackingType === "duration" ? ` ${m.common.min}` : "×"}`}
                    {h.currentHabitStreak > 0 && ` · ${m.habits.streak(h.currentHabitStreak)}`}
                  </p>
                  {(today || h.estimatedPomodoros > 0) && (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-accent/90">
                      <Timer className="h-3 w-3" />
                      {m.habits.focusToday(
                        `${today?.pomodoros ?? 0}${h.estimatedPomodoros > 0 ? `/${h.estimatedPomodoros}` : ""}`,
                        Math.round((today?.seconds ?? 0) / 60),
                      )}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 sm:gap-1">
                  {!h.isArchived && (
                    <IconBtn
                      label={running ? m.habits.openTimer : m.habits.startFocus}
                      onClick={() => (running ? focus.setSheetOpen(true) : focus.start({ kind: "habit", id: h.id, title: h.title }, h.pomodoroMinutes))}
                    >
                      {running ? <Timer className=" h-4 w-4 text-accent" /> : <Play className="h-4 w-4" />}
                    </IconBtn>
                  )}
                  {!h.isArchived && (
                    <IconBtn
                      label={m.common.edit}
                      onClick={() => {
                        setForm(toForm(h));
                        setEditing(h.id);
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </IconBtn>
                  )}
                  <IconBtn label={h.isArchived ? m.common.restore : m.common.archive} onClick={() => setArchived(h, !h.isArchived)}>
                    {h.isArchived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                  </IconBtn>
                  <IconBtn label={m.common.delete} danger onClick={() => remove(h)}>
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

function IconBtn({ label, onClick, danger, children }: { label: string; onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className={`icon-btn ${danger ? "icon-btn-danger" : ""}`}>
      {children}
    </button>
  );
}
