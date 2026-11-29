"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { addDays, effortLabel, isHabitDueOn } from "@habit-fire/core";
import { Archive, ArchiveRestore, ChevronLeft, ChevronRight, Pencil, Play, Timer, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ItemIcon } from "@/components/ui/IconPicker";
import { TraitChips } from "@/components/traits/TraitPicker";
import { HabitForm, frequencyLabel, toForm } from "@/components/habits/HabitForm";
import { CheckButton, MonthGrid, StreakBadge } from "@/components/habits/HabitViews";
import { useHabits } from "@/components/habits/useHabits";
import { useFocus } from "@/components/focus/FocusProvider";
import { useToast } from "@/components/Toasts";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

/** One habit: month calendar, check, timer, notes, and edit / archive / delete, with a back link. */
export default function HabitDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { habits, today, doneOf, doneToday, streakOf, toggle, busy, load } = useHabits(371);
  const [editing, setEditing] = useState(false);
  const [month, setMonth] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const focus = useFocus();
  const toast = useToast();
  const { m, fmt } = useI18n();

  const h = habits?.find((x) => x.id === id) ?? null;
  useEffect(() => {
    if (h && notes === null) setNotes(h.notes ?? "");
  }, [h, notes]);

  if (habits && !h) {
    return (
      <AppShell>
        <BackLink />
        <p className="text-sm text-zinc-400">{m.habits.notFound}</p>
      </AppShell>
    );
  }
  if (!h || !today) {
    return (
      <AppShell>
        <BackLink />
        <div className="skeleton h-64" />
      </AppShell>
    );
  }

  const done = doneOf(h.id);
  const shown = month ?? today.slice(0, 7);
  const firstShown = `${shown}-01`;
  const prevMonth = addDays(firstShown, -1).slice(0, 7);
  const nextMonth = addDays(`${shown}-28`, 7).slice(0, 7);
  // Due and done days in the shown month, up to today.
  let due = 0;
  let hits = 0;
  for (let d = firstShown; d.slice(0, 7) === shown && d <= today; d = addDays(d, 1)) {
    if (isHabitDueOn(h.frequencyRule, d)) due++;
    if (done.has(d)) hits++;
  }
  const running = focus.timer?.target?.id === h.id;

  async function patch(body: Record<string, unknown>, okMsg?: string) {
    try {
      await api(`/api/habits/${h!.id}`, { method: "PATCH", body });
      if (okMsg) toast("info", okMsg);
      await load();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  async function remove() {
    if (!window.confirm(m.habits.confirmDelete(h!.title))) return;
    try {
      await api(`/api/habits/${h!.id}`, { method: "DELETE" });
      router.push("/habits");
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  return (
    <AppShell>
      <BackLink />

      {editing ? (
        <HabitForm
          habitId={h.id}
          initial={toForm(h)}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            void load();
          }}
        />
      ) : (
        <section className="card flex flex-col gap-3 p-4">
          <div className="flex items-center gap-3">
            <ItemIcon icon={h.icon} className={`text-3xl ${h.isArchived ? "opacity-40 grayscale" : ""}`} />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-semibold leading-snug">{h.title}</h2>
            </div>
            <StreakBadge n={streakOf(h)} />
            {!h.isArchived && (
              <CheckButton done={doneToday(h.id)} busy={busy === h.id} onClick={() => toggle(h)} label={doneToday(h.id) ? m.habits.uncheck(h.title) : m.habits.check(h.title)} />
            )}
          </div>
          <p className="meta -mt-1 flex flex-wrap items-center gap-x-1.5">
            <TraitChips traits={h.traits} size={12} />
            {frequencyLabel(m, h.frequencyRule)} · {m.buckets[h.timeBucket as keyof typeof m.buckets] ?? h.timeBucket} · {effortLabel(m, h.effort)}
            {h.trackingType !== "binary" && ` · ${h.targetValue}${h.trackingType === "duration" ? ` ${m.common.min}` : "×"}`}
          </p>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {!h.isArchived && (
              <button
                type="button"
                className="btn btn-ghost justify-center"
                onClick={() => (running ? focus.setSheetOpen(true) : focus.start({ kind: "habit", id: h.id, title: h.title }, h.pomodoroMinutes))}
              >
                {running ? <Timer className="h-4 w-4 text-accent" /> : <Play className="h-4 w-4" />}
                {running ? m.habits.openTimer : m.habits.startFocus}
              </button>
            )}
            {!h.isArchived && (
              <button type="button" className="btn btn-ghost justify-center" onClick={() => setEditing(true)}>
                <Pencil className="h-4 w-4" /> {m.common.edit}
              </button>
            )}
            <button type="button" className="btn btn-ghost justify-center" onClick={() => patch({ isArchived: !h.isArchived })}>
              {h.isArchived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
              {h.isArchived ? m.common.restore : m.common.archive}
            </button>
            <button type="button" className="btn btn-ghost justify-center text-red-300 hover:text-red-200" onClick={remove}>
              <Trash2 className="h-4 w-4" /> {m.common.delete}
            </button>
          </div>
        </section>
      )}

      <section className="card flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="eyebrow">{fmt.monthYear(firstShown)}</h2>
          <div className="flex items-center gap-1">
            <span className="mr-1 whitespace-nowrap text-xs text-zinc-400">{m.habits.doneOfDue(hits, due)}</span>
            <button type="button" className="icon-btn" aria-label={m.habits.prevMonth} onClick={() => setMonth(prevMonth)}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" className="icon-btn" aria-label={m.habits.nextMonth} disabled={shown >= today.slice(0, 7)} onClick={() => setMonth(nextMonth)}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="mx-auto w-full max-w-sm">
          <MonthGrid rule={h.frequencyRule} done={done} today={today} month={shown} />
        </div>
      </section>

      <section className="card flex flex-col gap-2 p-4">
        <h2 className="eyebrow">{m.habits.notes}</h2>
        <textarea
          className="input min-h-28 resize-y leading-relaxed"
          placeholder={m.habits.notesPlaceholder}
          value={notes ?? ""}
          maxLength={4000}
          onChange={(e) => setNotes(e.target.value)}
        />
        <button
          type="button"
          className="btn btn-primary self-start"
          disabled={(notes ?? "") === (h.notes ?? "")}
          onClick={() => patch({ notes: notes ?? "" }, m.habits.notesSaved)}
        >
          {m.habits.saveNotes}
        </button>
      </section>
    </AppShell>
  );
}

function BackLink() {
  const { m } = useI18n();
  return (
    <Link href="/habits" className="-mt-1 flex w-fit items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200">
      <ChevronLeft className="h-4 w-4" /> {m.habits.back}
    </Link>
  );
}
