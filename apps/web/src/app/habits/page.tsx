"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Archive, ArchiveRestore, Pencil, Plus, Trash2, X } from "lucide-react";
import { WEEKDAYS, parseFrequencyRule, type WeekdayKey } from "@habit-fire/core";
import { AppShell } from "@/components/AppShell";
import { useToast } from "@/components/Toasts";
import { api, type Habit } from "@/lib/api";

const TIERS = ["spark", "ember", "flame", "inferno"] as const;
const ATTRS = ["vitality", "focus", "craft", "mind"] as const;
const BUCKETS = ["morning", "afternoon", "evening", "anytime"] as const;
const TRACKING = ["binary", "counter", "duration"] as const;
const TIER_XP: Record<string, number> = { spark: 10, ember: 25, flame: 50, inferno: 100 };

interface FormState {
  title: string;
  days: WeekdayKey[];
  trackingType: (typeof TRACKING)[number];
  targetValue: number;
  stokeValue: string;
  difficultyTier: (typeof TIERS)[number];
  attributeTag: (typeof ATTRS)[number];
  timeBucket: (typeof BUCKETS)[number];
}

const EMPTY: FormState = {
  title: "",
  days: [...WEEKDAYS],
  trackingType: "binary",
  targetValue: 1,
  stokeValue: "",
  difficultyTier: "ember",
  attributeTag: "focus",
  timeBucket: "anytime",
};

function toForm(h: Habit): FormState {
  return {
    title: h.title,
    days: parseFrequencyRule(h.frequencyRule),
    trackingType: h.trackingType as FormState["trackingType"],
    targetValue: h.targetValue,
    stokeValue: h.stokeValue ? String(h.stokeValue) : "",
    difficultyTier: h.difficultyTier as FormState["difficultyTier"],
    attributeTag: h.attributeTag as FormState["attributeTag"],
    timeBucket: h.timeBucket as FormState["timeBucket"],
  };
}

function frequencyLabel(rule: string) {
  const days = parseFrequencyRule(rule);
  return days.length === 7 ? "Every day" : days.map((d) => d[0]!.toUpperCase() + d.slice(1)).join(", ");
}

export default function HabitsPage() {
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [showArchived, setShowArchived] = useState(false);
  const toast = useToast();

  const load = useCallback(async () => {
    const res = await api<{ habits: Habit[] }>("/api/habits?archived=1");
    setHabits(res.habits);
  }, []);

  useEffect(() => {
    load().catch((e) => toast("error", e.message));
  }, [load, toast]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (form.days.length === 0) return toast("error", "Pick at least one day");
    const body = {
      title: form.title,
      frequencyRule: form.days.length === 7 ? "daily" : `days:${form.days.join(",")}`,
      trackingType: form.trackingType,
      targetValue: form.trackingType === "binary" ? 1 : Number(form.targetValue),
      stokeValue: form.stokeValue ? Number(form.stokeValue) : null,
      difficultyTier: form.difficultyTier,
      attributeTag: form.attributeTag,
      timeBucket: form.timeBucket,
    };
    try {
      if (editing === "new") await api("/api/habits", { body });
      else await api(`/api/habits/${editing}`, { method: "PATCH", body });
      setEditing(null);
      await load();
      toast("info", "Habit saved");
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  async function setArchived(h: Habit, isArchived: boolean) {
    await api(`/api/habits/${h.id}`, { method: "PATCH", body: { isArchived } }).catch((e) => toast("error", e.message));
    await load();
  }

  async function remove(h: Habit) {
    if (!window.confirm(`Delete "${h.title}" and its history? Archiving keeps the history.`)) return;
    await api(`/api/habits/${h.id}`, { method: "DELETE" }).catch((e) => toast("error", e.message));
    await load();
  }

  const visible = (habits ?? []).filter((h) => h.isArchived === showArchived);

  return (
    <AppShell
      title="Habits"
      actions={
        <button
          className="btn btn-primary px-3 py-1.5 text-xs"
          onClick={() => {
            setForm(EMPTY);
            setEditing("new");
          }}
        >
          <Plus className="h-4 w-4" /> New habit
        </button>
      }
    >
      {editing && (
        <form onSubmit={save} className="card flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{editing === "new" ? "New habit" : "Edit habit"}</h2>
            <button type="button" onClick={() => setEditing(null)} aria-label="Close">
              <X className="h-4 w-4 text-zinc-400" />
            </button>
          </div>
          <input className="input" placeholder="e.g. Read 15 pages" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={160} />

          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((d) => {
              const on = form.days.includes(d);
              return (
                <button
                  type="button"
                  key={d}
                  onClick={() => setForm({ ...form, days: on ? form.days.filter((x) => x !== d) : [...form.days, d] })}
                  className={`tap-chip rounded-md border px-2.5 py-1 text-xs capitalize ${on ? "border-ember bg-ember/15 text-ember" : "border-slag text-zinc-500"}`}
                >
                  {d}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Select label="Tracking" value={form.trackingType} options={TRACKING} onChange={(v) => setForm({ ...form, trackingType: v })} />
            <Select label="Difficulty" value={form.difficultyTier} options={TIERS} onChange={(v) => setForm({ ...form, difficultyTier: v })} />
            <Select label="Attribute" value={form.attributeTag} options={ATTRS} onChange={(v) => setForm({ ...form, attributeTag: v })} />
            <Select label="Time" value={form.timeBucket} options={BUCKETS} onChange={(v) => setForm({ ...form, timeBucket: v })} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {form.trackingType !== "binary" && (
              <label className="flex flex-col gap-1 text-xs text-zinc-400">
                Target {form.trackingType === "duration" ? "(minutes)" : "(count)"}
                <input className="input" type="number" min={1} value={form.targetValue} onChange={(e) => setForm({ ...form, targetValue: Number(e.target.value) })} />
              </label>
            )}
            <label className="flex flex-col gap-1 text-xs text-zinc-400">
              Stoke (small version, optional)
              <input
                className="input"
                type="number"
                min={1}
                placeholder={form.trackingType === "binary" ? "e.g. 1" : "e.g. 5"}
                value={form.stokeValue}
                onChange={(e) => setForm({ ...form, stokeValue: e.target.value })}
              />
            </label>
          </div>
          <p className="text-xs text-zinc-500">
            Base reward {TIER_XP[form.difficultyTier]} XP. Stoke lets you do a smaller version on hard days for half the reward while keeping your streak.
          </p>
          <button className="btn btn-primary self-start">Save habit</button>
        </form>
      )}

      <div className="flex gap-2 text-xs">
        <button className={`tap-chip rounded-md px-2.5 py-1 ${!showArchived ? "bg-forge text-ember" : "text-zinc-500"}`} onClick={() => setShowArchived(false)}>
          Active
        </button>
        <button className={`tap-chip rounded-md px-2.5 py-1 ${showArchived ? "bg-forge text-ember" : "text-zinc-500"}`} onClick={() => setShowArchived(true)}>
          Archived
        </button>
      </div>

      {habits === null ? (
        <div className="skeleton h-40" />
      ) : visible.length === 0 ? (
        <p className="card p-6 text-center text-sm text-zinc-400">
          {showArchived ? "No archived habits." : "No habits yet. Start with one small daily habit."}
        </p>
      ) : (
        <ul className="stagger grid gap-2 lg:grid-cols-2">
          {visible.map((h) => (
            <li key={h.id} className="card lift flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{h.title}</p>
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                  {frequencyLabel(h.frequencyRule)} · {h.timeBucket} · {h.attributeTag} · {h.difficultyTier}
                  {h.trackingType !== "binary" && ` · ${h.targetValue}${h.trackingType === "duration" ? " min" : "x"}`}
                  {h.currentHabitStreak > 0 && ` · ${h.currentHabitStreak}d streak`}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                {!h.isArchived && (
                  <IconBtn
                    label="Edit"
                    onClick={() => {
                      setForm(toForm(h));
                      setEditing(h.id);
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </IconBtn>
                )}
                <IconBtn label={h.isArchived ? "Restore" : "Archive"} onClick={() => setArchived(h, !h.isArchived)}>
                  {h.isArchived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                </IconBtn>
                <IconBtn label="Delete" onClick={() => remove(h)}>
                  <Trash2 className="h-4 w-4" />
                </IconBtn>
              </div>
            </li>
          ))}
        </ul>
      )}
    </AppShell>
  );
}

function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly T[]; onChange: (v: T) => void }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-zinc-400">
      {label}
      <select className="input capitalize" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className="tap rounded-md p-1.5 text-zinc-400 hover:bg-obsidian hover:text-zinc-100">
      {children}
    </button>
  );
}
