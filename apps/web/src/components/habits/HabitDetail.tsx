"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { effortLabel } from "@habit-fire/core";
import { Archive, ArchiveRestore, ChevronLeft, Pencil, Play, Timer, Trash2 } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ItemIcon } from "@/components/ui/IconPicker";
import { TraitChips } from "@/components/traits/TraitPicker";
import { frequencyLabel, toForm } from "@/components/habits/habitFormModel";
const HabitForm = dynamic(() => import("@/components/habits/HabitForm").then((m) => m.HabitForm), { ssr: false });
import { CheckButton, StreakBadge } from "@/components/habits/HabitViews";
import { HabitStats } from "@/components/habits/HabitStats";
import { ProgressPill, habitHue } from "@/components/habits/HabitProgress";
import { isMeasured, targetText } from "@/lib/habitActions";
import { useHabits } from "@/components/habits/useHabits";
import { useFocus } from "@/components/focus/FocusProvider";
import { useToast } from "@/components/Toasts";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { localDay } from "@/components/tasks/taskUi";

/** One habit (page body for /habits/[id], and /habits/view/?id= in the static build): month calendar, check, timer, notes, and edit / archive / delete, with a back link. */
export function HabitDetail({ id }: { id: string }) {
  const router = useRouter();
  const { habits, history, today, doneOf, doneToday, streakOf, toggle, change, valueOf, valueOn, setDay, busy, load } = useHabits(1500);
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState<string | null>(null);
  const focus = useFocus();
  const toast = useToast();
  const { m } = useI18n();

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
      <BackLink archived={h.isArchived} />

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
              <h2 className="font-display text-lg font-semibold leading-snug" style={{ color: habitHue(h) }}>{h.title}</h2>
            </div>
            <StreakBadge n={streakOf(h)} />
            {!h.isArchived && (
              <CheckButton done={doneToday(h.id)} busy={busy === h.id} onClick={() => toggle(h)} label={doneToday(h.id) ? m.habits.uncheck(h.title) : m.habits.check(h.title)} />
            )}
          </div>
          <p className="meta -mt-1 flex flex-wrap items-center gap-x-1.5">
            <TraitChips traits={h.traits} customTraits={h.customTraits} size={12} />
            {frequencyLabel(m, h.frequencyRule)} · {m.buckets[h.timeBucket as keyof typeof m.buckets] ?? h.timeBucket} · {effortLabel(m, h.effort)}
            · {m.trackingShort[h.trackingType as keyof typeof m.trackingShort] ?? h.trackingType}
            {isMeasured(h) && ` · ${targetText(m, h)}`}
          </p>
          {isMeasured(h) && !h.isArchived && (
            <div className="flex items-center gap-2">
              <ProgressPill
                habit={h}
                color={habitHue(h)}
                value={valueOf(h)}
                done={doneToday(h.id)}
                busy={busy === h.id}
                onDelta={(delta) => change(h, { delta })}
                onSet={(value) => change(h, { value })}
              />
              <span className="text-xs text-zinc-500">{doneToday(h.id) ? m.habits.reached : m.habits.left(Math.max(0, h.targetValue - valueOf(h)))}</span>
            </div>
          )}

          <div className={`grid gap-2 ${!h.isArchived && h.trackingType === "pomodoro" ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
            {!h.isArchived && h.trackingType === "pomodoro" && (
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

      <HabitStats
        key={h.id}
        rule={h.frequencyRule}
        done={done}
        today={today}
        start={[localDay(h.createdAt), ...done].sort()[0]!}
        earliest={history?.from ?? today}
        color={habitHue(h)}
        day={{
          habit: h,
          createdOn: localDay(h.createdAt),
          archived: h.isArchived,
          busy: busy === h.id,
          valueOn: (date) => valueOn(h, date),
          onChange: (date, c) => void setDay(h, date, c),
        }}
      />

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

/** Back to where the habit is listed: the Habits tab, or Settings for an archived one. */
function BackLink({ archived = false }: { archived?: boolean }) {
  const { m } = useI18n();
  return (
    <Link href={archived ? "/settings/archived" : "/habits"} className="-mt-1 flex w-fit items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200">
      <ChevronLeft className="h-4 w-4" /> {archived ? m.nav.settings : m.habits.back}
    </Link>
  );
}
