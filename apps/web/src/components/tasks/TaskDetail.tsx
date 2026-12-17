"use client";

import { useEffect, useState } from "react";
import { PomodoroIcon } from "@/components/ui/PomodoroIcon";
import {
  Bell,
  CalendarDays,
  Check,
  Flag,
  Gauge,
  Folder,
  Hash,
  ListChecks,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Star,
  StickyNote,
  Timer,
  Trash2,
  X,
} from "lucide-react";
import { EFFORTS, REPEAT_RULES, addDays, relativeDay, remainingMinutes, type Subtask } from "@habit-fire/core";
import { useI18n } from "@/lib/i18n";
import { Sheet } from "@/components/Sheet";
import { useFocus } from "@/components/focus/FocusProvider";
import { Segmented } from "@/components/ui/Segmented";
import { DatePicker } from "@/components/ui/DatePicker";
import { TimeWheel, WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { IconField } from "@/components/ui/IconPicker";
import { TraitPicker } from "@/components/traits/TraitPicker";
import type { Project, Task } from "@/lib/api";
import { PRIORITY_STYLE, PomodoroDots, dayToIso, localDay, localTime, todayLocal, type TaskPatch } from "./taskUi";

/** Labels (m.tasks.reminderOffsets) read with the row title "Reminder · before due". */
const REMINDER_OFFSETS = [
  { key: "0", min: 0 },
  { key: "10", min: 10 },
  { key: "30", min: 30 },
  { key: "60", min: 60 },
  { key: "1440", min: 1440 },
];

const PRIORITY_DOT: Record<number, string> = { 3: "bg-red-500", 2: "bg-coin", 1: "bg-info", 0: "border border-zinc-500" };

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2);
}

export function TaskDetail({
  task,
  projects,
  onClose,
  onPatch,
  onComplete,
  onUndo,
  onDelete,
  onRekindle,
}: {
  task: Task | null;
  projects: Project[];
  onClose: () => void;
  onPatch: (t: Task, patch: TaskPatch) => void;
  onComplete: (t: Task) => void;
  onUndo: (t: Task) => void;
  onDelete: (t: Task) => void;
  onRekindle: (t: Task) => void;
}) {
  const focus = useFocus();
  const { m, fmt } = useI18n();
  const formatMinutes = m.common.duration;
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [newSub, setNewSub] = useState("");
  const [newTag, setNewTag] = useState("");

  useEffect(() => {
    setTitle(task?.title ?? "");
    setNotes(task?.notes ?? "");
    setNewSub("");
    setNewTag("");
  }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!task)
    return (
      <Sheet open={false} onClose={onClose}>
        {null}
      </Sheet>
    );

  const t = task;
  const patch = (p: TaskPatch) => onPatch(t, p);
  const closed = t.status === "completed" || t.status === "extinguished";
  const today = todayLocal();
  const dueDay = t.dueAt ? localDay(t.dueAt) : "";
  const overdue = !closed && dueDay !== "" && dueDay < today;
  const time = t.dueAt ? localTime(t.dueAt) : "09:00";
  const subtasks = t.subtasks as Subtask[];
  const doneSubs = subtasks.filter((s) => s.done).length;
  const timerOnThis = focus.timer?.target?.id === t.id;

  const setDue = (day: string | null, at = time) => {
    const dueAt = day ? dayToIso(day, at) : null;
    // Keep a relative reminder in step with the new due time.
    let reminderAt = t.reminderAt;
    if (t.reminderAt && t.dueAt && dueAt)
      reminderAt = new Date(new Date(dueAt).getTime() - (new Date(t.dueAt).getTime() - new Date(t.reminderAt).getTime())).toISOString();
    if (!dueAt) reminderAt = t.reminderAt;
    patch({ dueAt, reminderAt });
  };

  const reminderKey = (() => {
    if (!t.reminderAt) return "none";
    if (!t.dueAt) return "custom";
    const diff = Math.round((new Date(t.dueAt).getTime() - new Date(t.reminderAt).getTime()) / 60000);
    return REMINDER_OFFSETS.find((r) => r.min === diff)?.key ?? "custom";
  })();

  const saveTitle = () => {
    const v = title.trim();
    if (v && v !== t.title) patch({ title: v });
    else setTitle(t.title);
  };

  const addSub = () => {
    const v = newSub.trim();
    if (!v) return;
    patch({ subtasks: [...subtasks, { id: newId(), title: v, done: false }] });
    setNewSub("");
  };

  const addTag = () => {
    const v = newTag.trim().replace(/^#/, "").toLowerCase();
    if (!v || t.tags.includes(v)) return setNewTag("");
    patch({ tags: [...t.tags, v].slice(0, 10) });
    setNewTag("");
  };

  return (
    <Sheet
      open
      onClose={onClose}
      variant="drawer"
      title={
        <span className="eyebrow">
          {m.tasks.status[t.status] ?? m.tasks.status.scheduled}
          {t.repeatRule && <Repeat className="h-3.5 w-3.5" />}
        </span>
      }
      footer={
        <div className="flex items-center justify-between gap-2">
          <button type="button" className="btn btn-ghost text-red-300" onClick={() => onDelete(t)}>
            <Trash2 className="h-4 w-4" /> {m.common.delete}
          </button>
          <div className="flex gap-2">
            {t.status === "extinguished" && (
              <button type="button" className="btn btn-ghost" onClick={() => onRekindle(t)}>
                <RotateCcw className="h-4 w-4 text-accent" /> {m.common.restore}
              </button>
            )}
            {t.status === "completed" && t.completedOn && (
              <button type="button" className="btn btn-ghost" onClick={() => onUndo(t)}>
                <RotateCcw className="h-4 w-4" /> {m.common.undo}
              </button>
            )}
            {!closed && (
              <button type="button" className="btn btn-primary" onClick={() => onComplete(t)}>
                <Check className="h-4 w-4" /> {m.tasks.complete}
              </button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            disabled={closed}
            onClick={() => onComplete(t)}
            aria-label={m.tasks.completeTask}
            className={`mt-2.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${PRIORITY_STYLE[t.priority]?.ring} ${t.status === "completed" ? "bg-accent" : ""}`}
          >
            {t.status === "completed" && <Check className="h-3.5 w-3.5 text-base" />}
          </button>
          <div className="min-w-0 flex-1">
            <IconField value={t.icon} onChange={(icon) => patch({ icon })}>
              <textarea
                className={`min-h-[2.75rem] w-full resize-none bg-transparent py-2 text-lg font-semibold leading-snug text-zinc-100 outline-none ${t.status === "completed" ? "text-zinc-500 line-through" : ""}`}
                value={title}
                rows={Math.min(4, Math.max(1, Math.ceil(title.length / 32)))}
                maxLength={200}
                onChange={(e) => setTitle(e.target.value.replace(/\n/g, ""))}
                onBlur={saveTitle}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), (e.target as HTMLTextAreaElement).blur())}
                aria-label={m.tasks.title}
              />
            </IconField>
          </div>
        </div>

        {/* Pomodoro block */}
        <section className="rounded-xl border border-line bg-base/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <Timer className="h-4 w-4 text-accent" /> {m.tasks.pomodoro}
            </div>
            <span className="text-xs text-zinc-500">
              {m.tasks.pomodoroLine(t.completedPomodoros, t.estimatedPomodoros, formatMinutes(remainingMinutes(t)))}
            </span>
          </div>
          {/* Length per pomodoro only matters once the task is planned in pomodoros. */}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <WheelPicker
              label={m.tasks.estimate}
              rows={3}
              unit={<PomodoroIcon size={14} className="text-accent" />}
              unitLabel={m.tasks.pomodoro}
              value={t.estimatedPomodoros}
              options={numberOptions(numberRange(0, 50, 1, [t.estimatedPomodoros]))}
              onChange={(v) => patch({ estimatedPomodoros: v })}
            />
            {t.estimatedPomodoros > 0 && (
            <WheelPicker
              label={m.tasks.lengthEach}
              rows={3}
              unit={m.common.min}
              value={t.pomodoroMinutes}
              options={numberOptions(numberRange(5, 120, 5, [t.pomodoroMinutes]))}
              onChange={(v) => patch({ pomodoroMinutes: v })}
            />
            )}
            {t.estimatedPomodoros === 0 && !closed && (
              <div className="flex items-end">
              <button
                type="button"
                className="btn btn-primary w-full"
                onClick={() => {
                  onClose();
                  if (timerOnThis) focus.setSheetOpen(true);
                  else focus.start({ kind: "task", id: t.id, title: t.title }, t.pomodoroMinutes);
                }}
              >
                <Play className="h-4 w-4" /> {timerOnThis ? m.tasks.openTimer : m.tasks.startFocus}
              </button>
              </div>
            )}
          </div>
          {t.estimatedPomodoros > 0 && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <PomodoroDots done={t.completedPomodoros} estimate={t.estimatedPomodoros} max={12} size="md" />
              {!closed && (
                <button
                  type="button"
                  className="btn btn-primary ml-auto"
                  onClick={() => {
                    onClose();
                    if (timerOnThis) focus.setSheetOpen(true);
                    else focus.start({ kind: "task", id: t.id, title: t.title }, t.pomodoroMinutes);
                  }}
                >
                  <Play className="h-4 w-4" /> {timerOnThis ? m.tasks.openTimer : m.tasks.startFocus}
                </button>
              )}
            </div>
          )}
        </section>

        {/* Planning: compact cells, two per row; selectors float over the content instead of pushing it down. */}
        <section className="grid grid-cols-2 gap-x-3 gap-y-3 rounded-xl border border-line p-3">
          <Cell icon={<CalendarDays className={`h-4 w-4 ${overdue ? "text-red-400" : ""}`} />} label={m.tasks.due} hint={dueDay ? relativeDay(m, fmt, dueDay, today) : undefined} hintClass={overdue ? "font-semibold text-red-400" : ""}>
            <DatePicker className="w-full" label={m.tasks.dueDate} value={dueDay} today={today} clearable align="left" onChange={(d) => setDue(d || null)} />
          </Cell>
          <Cell icon={<CalendarDays className="h-4 w-4" />} label={m.tasks.quickDue}>
            <Segmented
              float
              ariaLabel={m.tasks.quickDue}
              size="sm"
              value={dueDay === today ? "today" : dueDay === addDays(today, 1) ? "tomorrow" : dueDay === addDays(today, 7) ? "week" : dueDay ? "other" : "none"}
              options={[
                { value: "today", label: m.tasks.today },
                { value: "tomorrow", label: m.tasks.tomorrow },
                { value: "week", label: m.tasks.nextWeek },
                { value: "none", label: m.tasks.noDate },
                ...(dueDay && dueDay !== today && dueDay !== addDays(today, 1) && dueDay !== addDays(today, 7) ? [{ value: "other", label: fmt.weekdayDate(dueDay) }] : []),
              ]}
              onChange={(v) => v !== "other" && setDue(v === "today" ? today : v === "tomorrow" ? addDays(today, 1) : v === "week" ? addDays(today, 7) : null)}
            />
          </Cell>
          {dueDay && (
            <Cell icon={<Timer className="h-4 w-4" />} label={m.tasks.dueTime}>
              <TimeWheel value={time} onChange={(v) => setDue(dueDay, v)} name={m.tasks.dueTime} />
            </Cell>
          )}
          <Cell icon={<Flag className={`h-4 w-4 ${PRIORITY_STYLE[t.priority]?.flag}`} />} label={m.tasks.priority}>
            <Segmented
              float
              ariaLabel={m.tasks.priority}
              size="sm"
              value={t.priority}
              options={[3, 2, 1, 0].map((p) => ({
                value: p,
                label: (
                  <>
                    <span className={`h-2 w-2 shrink-0 rounded-full ${PRIORITY_DOT[p]}`} />
                    <span className={p > 0 ? PRIORITY_STYLE[p]!.text : ""}>{m.priority[p]}</span>
                  </>
                ),
              }))}
              onChange={(p) => patch({ priority: p })}
            />
          </Cell>
          <Cell icon={<Gauge className="h-4 w-4" />} label={m.tasks.effort}>
            <Segmented
              float
              ariaLabel={m.tasks.effort}
              size="sm"
              value={t.effort}
              options={EFFORTS.map((x) => ({
                value: x as string,
                label: m.effort[x],
              }))}
              onChange={(v) => patch({ effort: v })}
            />
          </Cell>
          <Cell icon={<Bell className="h-4 w-4" />} label={t.dueAt ? m.tasks.reminderBefore : m.tasks.reminder}>
            <Segmented
              float
              ariaLabel={m.tasks.reminder}
              size="sm"
              value={reminderKey}
              options={[
                { value: "none", label: m.common.none },
                ...(t.dueAt
                  ? REMINDER_OFFSETS.map((r) => ({
                      value: r.key,
                      label: m.tasks.reminderOffsets[r.key]!,
                    }))
                  : []),
                { value: "custom", label: m.tasks.custom },
              ]}
              onChange={(v) => {
                if (v === "none") return patch({ reminderAt: null });
                if (v === "custom") return patch({ reminderAt: t.reminderAt ?? new Date(Date.now() + 3600_000).toISOString() });
                const off = REMINDER_OFFSETS.find((r) => r.key === v)!;
                if (t.dueAt) patch({ reminderAt: new Date(new Date(t.dueAt).getTime() - off.min * 60000).toISOString() });
              }}
            />
          </Cell>
          <Cell icon={<Repeat className="h-4 w-4" />} label={m.tasks.repeat}>
            <Segmented
              float
              ariaLabel={m.tasks.repeat}
              size="sm"
              value={t.repeatRule ?? ""}
              options={[
                { value: "", label: m.tasks.never },
                ...REPEAT_RULES.map((r) => ({
                  value: r as string,
                  label: m.repeat[r],
                })),
              ]}
              onChange={(v) => patch({ repeatRule: (v || null) as Task["repeatRule"] })}
            />
          </Cell>
          {reminderKey === "custom" && t.reminderAt && (
            <div className="col-span-2 grid grid-cols-2 items-end gap-3">
              <DatePicker
                className="w-full"
                label={m.tasks.reminderDate}
                value={localDay(t.reminderAt)}
                today={today}
                onChange={(d) => d && patch({ reminderAt: dayToIso(d, localTime(t.reminderAt!)) })}
              />
              <TimeWheel
                value={localTime(t.reminderAt)}
                onChange={(v) => patch({ reminderAt: dayToIso(localDay(t.reminderAt!), v) })}
                name={m.tasks.reminderTime}
              />
            </div>
          )}
          <Cell icon={<Folder className="h-4 w-4" />} label={m.tasks.project}>
            <Segmented
              float
              ariaLabel={m.tasks.project}
              size="sm"
              value={t.projectId ?? ""}
              options={[
                { value: "", label: m.tasks.inbox },
                ...projects.map((p) => ({
                  value: p.id,
                  label: (
                    <>
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.colorHex }} />
                      <span className="truncate normal-case">{p.name}</span>
                    </>
                  ),
                  title: p.name,
                })),
              ]}
              onChange={(v) => patch({ projectId: v || null })}
            />
          </Cell>
          <Cell icon={<Star className={`h-4 w-4 ${t.isMit ? "fill-coin text-coin" : ""}`} />} label={m.tasks.mostImportant}>
            <button
              type="button"
              role="switch"
              aria-checked={t.isMit}
              aria-label={m.tasks.mostImportant}
              onClick={() => patch({ isMit: !t.isMit })}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${t.isMit ? "bg-coin" : "bg-line"}`}
            >
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-zinc-100 transition-all ${t.isMit ? "left-[22px]" : "left-0.5"}`} />
            </button>
          </Cell>
          <div className="col-span-2 border-t border-line pt-2">
            <TraitPicker value={t.traits} customValue={t.customTraits} onChange={(traits, customTraits) => patch({ traits, customTraits })} />
          </div>
        </section>

        {/* Subtasks */}
        <section>
          <h3 className="mb-2 eyebrow">
            <ListChecks className="h-4 w-4" /> {m.tasks.subtasks}{" "}
            {subtasks.length > 0 && (
              <span className="normal-case tracking-normal">
                {doneSubs}/{subtasks.length}
              </span>
            )}
          </h3>
          <ul className="flex flex-col gap-1">
            {subtasks.map((s) => (
              <li key={s.id} className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-base">
                <button
                  type="button"
                  onClick={() => patch({ subtasks: subtasks.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })}
                  className={`tap flex h-4 w-4 shrink-0 items-center justify-center rounded border ${s.done ? "border-accent bg-accent" : "border-zinc-600"}`}
                  aria-label={s.done ? m.tasks.untick : m.tasks.tick}
                >
                  {s.done && <Check className="h-3 w-3 text-base" />}
                </button>
                <span className={`flex-1 text-sm ${s.done ? "text-zinc-500 line-through" : "text-zinc-200"}`}>{s.title}</span>
                <button
                  type="button"
                  onClick={() => patch({ subtasks: subtasks.filter((x) => x.id !== s.id) })}
                  className="tap rounded p-1 text-zinc-600 hover:text-zinc-300 sm:opacity-0 sm:group-hover:opacity-100"
                  aria-label={m.tasks.removeSubtask}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex gap-2">
            <input
              className="input"
              placeholder={m.tasks.addSubtask}
              value={newSub}
              maxLength={200}
              onChange={(e) => setNewSub(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addSub()}
            />
            <button type="button" className="btn btn-ghost shrink-0" onClick={addSub} aria-label={m.tasks.addSubtaskBtn}>
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Notes */}
        <section>
          <h3 className="mb-2 eyebrow">
            <StickyNote className="h-4 w-4" /> {m.tasks.notes}
          </h3>
          <textarea
            className="input min-h-24 resize-y"
            placeholder={m.tasks.notesPlaceholder}
            value={notes}
            maxLength={5000}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => notes !== (t.notes ?? "") && patch({ notes: notes || null })}
          />
        </section>

        {/* Tags */}
        <section>
          <h3 className="mb-2 eyebrow">
            <Hash className="h-4 w-4" /> {m.tasks.tags}
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {t.tags.map((tag) => (
              <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-line px-2.5 py-1 text-xs text-zinc-300">
                #{tag}
                <button
                  type="button"
                  onClick={() => patch({ tags: t.tags.filter((x) => x !== tag) })}
                  aria-label={m.tasks.removeTag(tag)}
                  className="text-zinc-500 hover:text-zinc-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <input
              className="input w-36 py-1"
              placeholder={m.tasks.addTag}
              value={newTag}
              maxLength={30}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === ",") && (e.preventDefault(), addTag())}
              onBlur={addTag}
            />
          </div>
        </section>
      </div>
    </Sheet>
  );
}

/** A compact planning cell: small label (with icon) above its control; two cells share one row. */
function Cell({ icon, label, hint, hintClass = "", children }: { icon: React.ReactNode; label: string; hint?: string; hintClass?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      <span className="flex max-w-full items-center gap-1.5 text-xs text-zinc-400">
        {icon} <span className="truncate">{label}</span>
        {hint && <span className={`truncate text-zinc-500 ${hintClass}`}>· {hint}</span>}
      </span>
      <div className="w-full min-w-0">{children}</div>
    </div>
  );
}
