"use client";
import { PomodoroIcon } from "@/components/focus/PomodoroIcon";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import { useEffect, useState } from "react";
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
import {
  EFFORTS,
  EFFORT_LABEL,
  REPEAT_LABELS,
  REPEAT_RULES,
  addDays,
  formatMinutes,
  relativeDayLabel,
  remainingMinutes,
  type Subtask,
} from "@habit-fire/core";
import { Sheet } from "@/components/Sheet";
import { useFocus } from "@/components/focus/FocusProvider";
import { Segmented } from "@/components/ui/Segmented";
import {
  TimeWheel,
  WheelPicker,
  numberOptions,
  numberRange,
} from "@/components/ui/WheelPicker";
import { IconField } from "@/components/ui/IconPicker";
import { TraitPicker } from "@/components/traits/TraitPicker";
import type { Project, Task } from "@/lib/api";
import {
  PRIORITY_STYLE,
  PomodoroDots,
  dayToIso,
  localDay,
  localTime,
  todayLocal,
  type TaskPatch,
} from "./taskUi";
/** Labels read with the row title "Reminder · before due". */
const REMINDER_OFFSETS = [
  { key: "0", label: "At due", min: 0 },
  { key: "10", label: "10 min", min: 10 },
  { key: "30", label: "30 min", min: 30 },
  { key: "60", label: "1 hour", min: 60 },
  { key: "1440", label: "1 day", min: 1440 },
];
const PRIORITY_DOT: Record<number, string> = {
  3: "bg-red-500",
  2: "bg-coin",
  1: "bg-info",
  0: "border border-zinc-500",
};
function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : String(Math.random()).slice(2);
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
  pending = false,
  saveError,
}: {
  task: Task | null;
  projects: Project[];
  onClose: () => void;
  onPatch: (t: Task, patch: TaskPatch) => void;
  onComplete: (t: Task) => void;
  onUndo: (t: Task) => void;
  onDelete: (t: Task) => void;
  onRekindle: (t: Task) => void;
  pending?: boolean;
  saveError?: string;
}) {
  const { t: tx, localeTag } = useLocale();
  const focus = useFocus();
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
      reminderAt = new Date(
        new Date(dueAt).getTime() -
          (new Date(t.dueAt).getTime() - new Date(t.reminderAt).getTime()),
      ).toISOString();
    if (!dueAt) reminderAt = t.reminderAt;
    patch({ dueAt, reminderAt });
  };
  const reminderKey = (() => {
    if (!t.reminderAt) return "none";
    if (!t.dueAt) return "custom";
    const diff = Math.round(
      (new Date(t.dueAt).getTime() - new Date(t.reminderAt).getTime()) / 60000,
    );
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
          {tx(
            t.status === "completed"
              ? "Completed"
              : t.status === "extinguished"
                ? "Expired"
                : t.status === "inbox"
                  ? "Inbox"
                  : t.status === "today"
                    ? "Today"
                    : "Scheduled",
          )}
          {t.repeatRule && <Repeat className="h-3.5 w-3.5" />}
        </span>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            className="btn btn-ghost text-red-300"
            disabled={pending}
            onClick={() => onDelete(t)}
          >
            <Trash2 className="h-4 w-4" />
            {tx("Delete")}
          </button>
          <div className="flex gap-2">
            {t.status === "extinguished" && (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={pending}
                onClick={() => onRekindle(t)}
              >
                <RotateCcw className="h-4 w-4 text-accent" />
                {tx("Restore")}
              </button>
            )}
            {t.status === "completed" && t.completedOn && (
              <button
                type="button"
                className="btn btn-ghost"
                disabled={pending}
                onClick={() => onUndo(t)}
              >
                <RotateCcw className="h-4 w-4" />
                {tx("Undo")}
              </button>
            )}
            {!closed && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending}
                onClick={() => onComplete(t)}
              >
                <Check className="h-4 w-4" />
                {tx("Complete")}
              </button>
            )}
          </div>
          <span
            className={`w-full text-[11px] ${saveError ? "text-red-400" : "text-zinc-500"}`}
            role={saveError ? "alert" : "status"}
            aria-live="polite"
          >
            {saveError ? tx(saveError) : tx(pending ? "Saving…" : "Saved")}
          </span>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            disabled={closed || pending}
            onClick={() => onComplete(t)}
            aria-label={tx("Complete task")}
            className={`mt-2.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${PRIORITY_STYLE[t.priority]?.ring} ${t.status === "completed" ? "bg-accent" : ""}`}
          >
            {t.status === "completed" && (
              <Check className="h-3.5 w-3.5 text-base" />
            )}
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
                onKeyDown={(e) =>
                  e.key === "Enter" &&
                  (e.preventDefault(), (e.target as HTMLTextAreaElement).blur())
                }
                aria-label={tx("Title")}
              />
            </IconField>
          </div>
        </div>

        {/* Pomodoro block */}
        <section className="rounded-xl border border-line bg-base/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
              <Timer className="h-4 w-4 text-accent" />
              <LocaleText text={" Pomodoro"} />
            </div>
            <span className="text-xs text-zinc-500">
              {t.completedPomodoros}/{t.estimatedPomodoros}
              <LocaleText text={" done \u00B7 "} />
              {formatMinutes(remainingMinutes(t))}
              <LocaleText text={" left"} />
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <WheelPicker
              label={tx("Estimate")}
              rows={3}
              unit={<PomodoroIcon />}
              unitLabel="Pomodoro"
              value={t.estimatedPomodoros}
              options={numberOptions(
                numberRange(0, 50, 1, [t.estimatedPomodoros]),
              )}
              onChange={(v) => patch({ estimatedPomodoros: v })}
            />
            <WheelPicker
              label={tx("Length each")}
              rows={3}
              unit={tx("min")}
              value={t.pomodoroMinutes}
              options={numberOptions(
                numberRange(5, 120, 5, [t.pomodoroMinutes]),
              )}
              onChange={(v) => patch({ pomodoroMinutes: v })}
            />
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <PomodoroDots
              done={t.completedPomodoros}
              estimate={t.estimatedPomodoros}
              max={12}
              size="md"
            />
            {!closed && (
              <button
                type="button"
                className="btn btn-primary ml-auto"
                onClick={() => {
                  onClose();
                  if (timerOnThis) focus.setSheetOpen(true);
                  else
                    focus.start(
                      { kind: "task", id: t.id, title: t.title },
                      t.pomodoroMinutes,
                    );
                }}
              >
                <Play className="h-4 w-4" />{" "}
                {timerOnThis ? tx("Open timer") : tx("Start focus")}
              </button>
            )}
          </div>
        </section>

        {/* Planning rows */}
        <section className="flex flex-col divide-y divide-line rounded-xl border border-line">
          <Row
            icon={
              <CalendarDays
                className={`h-4 w-4 ${overdue ? "text-red-400" : ""}`}
              />
            }
            label={tx("Due")}
          >
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {dueDay && (
                <span
                  className={`text-xs ${overdue ? "font-semibold text-red-400" : "text-zinc-400"}`}
                >
                  {relativeDayLabel(dueDay, today)}
                </span>
              )}
              <input
                type="date"
                className="input w-auto py-1"
                value={dueDay}
                onInput={(e) => setDue(e.currentTarget.value || null)}
                aria-label={tx("Due date")}
              />
            </div>
          </Row>
          {dueDay && (
            <div className="flex items-center justify-between gap-3 px-3 py-2">
              <span className="text-sm text-zinc-400">
                <LocaleText text={"Due time"} />
              </span>
              <TimeWheel
                value={time}
                onChange={(v) => setDue(dueDay, v)}
                name="Due time"
              />
            </div>
          )}
          <div className="px-3 py-2">
            <Segmented
              ariaLabel={tx("Quick due date")}
              size="sm"
              value={
                dueDay === today
                  ? "today"
                  : dueDay === addDays(today, 1)
                    ? "tomorrow"
                    : dueDay === addDays(today, 7)
                      ? "week"
                      : dueDay
                        ? "other"
                        : "none"
              }
              options={[
                { value: "today", label: "Today" },
                { value: "tomorrow", label: "Tomorrow" },
                { value: "week", label: "Next week" },
                { value: "none", label: "No date" },
              ]}
              onChange={(v) =>
                setDue(
                  v === "today"
                    ? today
                    : v === "tomorrow"
                      ? addDays(today, 1)
                      : v === "week"
                        ? addDays(today, 7)
                        : null,
                )
              }
            />
          </div>
          <Stack
            icon={
              <Flag className={`h-4 w-4 ${PRIORITY_STYLE[t.priority]?.flag}`} />
            }
            label={tx("Priority")}
          >
            <Segmented
              ariaLabel={tx("Priority")}
              size="sm"
              value={t.priority}
              options={[3, 2, 1, 0].map((p) => ({
                value: p,
                label: (
                  <>
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${PRIORITY_DOT[p]}`}
                    />
                    <span className={p > 0 ? PRIORITY_STYLE[p]!.text : ""}>
                      {tx(PRIORITY_STYLE[p]!.label)}
                    </span>
                  </>
                ),
              }))}
              onChange={(p) => patch({ priority: p })}
            />
          </Stack>
          <Stack
            icon={<Bell className="h-4 w-4" />}
            label={t.dueAt ? "Reminder · before due" : "Reminder"}
          >
            <Segmented
              ariaLabel={tx("Reminder")}
              size="sm"
              maxPerRowWide={4}
              value={reminderKey}
              options={[
                { value: "none", label: "None" },
                ...(t.dueAt
                  ? REMINDER_OFFSETS.map((r) => ({
                      value: r.key,
                      label: r.label,
                    }))
                  : []),
                { value: "custom", label: "Custom" },
              ]}
              onChange={(v) => {
                if (v === "none") return patch({ reminderAt: null });
                if (v === "custom")
                  return patch({
                    reminderAt:
                      t.reminderAt ??
                      new Date(Date.now() + 3600000).toISOString(),
                  });
                const off = REMINDER_OFFSETS.find((r) => r.key === v)!;
                if (t.dueAt)
                  patch({
                    reminderAt: new Date(
                      new Date(t.dueAt).getTime() - off.min * 60000,
                    ).toISOString(),
                  });
              }}
            />
            {reminderKey === "custom" && t.reminderAt && (
              <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
                <input
                  type="date"
                  className="input w-auto py-1"
                  value={localDay(t.reminderAt)}
                  onInput={(e) =>
                    e.currentTarget.value &&
                    patch({
                      reminderAt: dayToIso(
                        e.currentTarget.value,
                        localTime(t.reminderAt!),
                      ),
                    })
                  }
                  aria-label={tx("Reminder date")}
                />
                <TimeWheel
                  value={localTime(t.reminderAt)}
                  onChange={(v) =>
                    patch({ reminderAt: dayToIso(localDay(t.reminderAt!), v) })
                  }
                  name="Reminder time"
                />
              </div>
            )}
          </Stack>
          <Stack icon={<Repeat className="h-4 w-4" />} label={tx("Repeat")}>
            <Segmented
              ariaLabel={tx("Repeat")}
              size="sm"
              maxPerRow={3}
              value={t.repeatRule ?? ""}
              options={[
                { value: "", label: "Never" },
                ...REPEAT_RULES.map((r) => ({
                  value: r as string,
                  label: REPEAT_LABELS[r],
                })),
              ]}
              onChange={(v) =>
                patch({ repeatRule: (v || null) as Task["repeatRule"] })
              }
            />
          </Stack>
          <Stack icon={<Folder className="h-4 w-4" />} label={tx("Project")}>
            <Segmented
              ariaLabel={tx("Project")}
              size="sm"
              maxPerRow={3}
              maxPerRowWide={4}
              value={t.projectId ?? ""}
              options={[
                { value: "", label: "Inbox" },
                ...projects.map((p) => ({
                  value: p.id,
                  label: (
                    <>
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ background: p.colorHex }}
                      />
                      <span className="truncate normal-case">{p.name}</span>
                    </>
                  ),
                  title: p.name,
                })),
              ]}
              onChange={(v) => patch({ projectId: v || null })}
            />
          </Stack>
          <Row
            icon={
              <Star
                className={`h-4 w-4 ${t.isMit ? "fill-coin text-coin" : ""}`}
              />
            }
            label={tx("Most important")}
          >
            <button
              type="button"
              role="switch"
              aria-checked={t.isMit}
              onClick={() => patch({ isMit: !t.isMit })}
              className={`relative h-6 w-11 rounded-full transition-colors ${t.isMit ? "bg-coin" : "bg-line"}`}
            >
              <span
                className={`absolute top-0.5 h-5 w-5 rounded-full bg-zinc-100 transition-all ${t.isMit ? "left-[22px]" : "left-0.5"}`}
              />
            </button>
          </Row>
          <Stack icon={<Gauge className="h-4 w-4" />} label={tx("Effort")}>
            <Segmented
              ariaLabel={tx("Effort")}
              size="sm"
              value={tx(t.effort)}
              options={EFFORTS.map((x) => ({
                value: x as string,
                label: EFFORT_LABEL[x],
              }))}
              onChange={(v) => patch({ effort: v })}
            />
          </Stack>
          <div className="px-1 py-2">
            <TraitPicker
              value={t.traits}
              onChange={(traits) => patch({ traits })}
            />
          </div>
        </section>

        {/* Subtasks */}
        <section>
          <h3 className="mb-2 eyebrow">
            <ListChecks className="h-4 w-4" />
            <LocaleText text={" Subtasks"} />{" "}
            {subtasks.length > 0 && (
              <span className="normal-case tracking-normal">
                {doneSubs}/{subtasks.length}
              </span>
            )}
          </h3>
          <ul className="flex flex-col gap-1">
            {subtasks.map((s) => (
              <li
                key={s.id}
                className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-base"
              >
                <button
                  type="button"
                  onClick={() =>
                    patch({
                      subtasks: subtasks.map((x) =>
                        x.id === s.id ? { ...x, done: !x.done } : x,
                      ),
                    })
                  }
                  className={`tap flex h-4 w-4 shrink-0 items-center justify-center rounded border ${s.done ? "border-accent bg-accent" : "border-zinc-600"}`}
                  aria-label={s.done ? "Untick subtask" : "Tick subtask"}
                >
                  {s.done && <Check className="h-3 w-3 text-base" />}
                </button>
                <span
                  className={`flex-1 text-sm ${s.done ? "text-zinc-500 line-through" : "text-zinc-200"}`}
                >
                  {s.title}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    patch({ subtasks: subtasks.filter((x) => x.id !== s.id) })
                  }
                  className="tap rounded p-1 text-zinc-600 hover:text-zinc-300 sm:opacity-0 sm:group-hover:opacity-100"
                  aria-label={tx("Remove subtask")}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex gap-2">
            <input
              className="input"
              placeholder={tx("Add a subtask")}
              value={newSub}
              maxLength={200}
              onChange={(e) => setNewSub(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addSub()}
            />
            <button
              type="button"
              className="btn btn-ghost shrink-0"
              onClick={addSub}
              aria-label={tx("Add subtask")}
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Notes */}
        <section>
          <h3 className="mb-2 eyebrow">
            <StickyNote className="h-4 w-4" />
            <LocaleText text={" Notes"} />
          </h3>
          <textarea
            className="input min-h-24 resize-y"
            placeholder={tx("Details, links, ideas…")}
            value={notes}
            maxLength={5000}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() =>
              notes !== (t.notes ?? "") && patch({ notes: notes || null })
            }
          />
        </section>

        {/* Tags */}
        <section>
          <h3 className="mb-2 eyebrow">
            <Hash className="h-4 w-4" />
            <LocaleText text={" Tags"} />
          </h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {t.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1 rounded-full bg-line px-2.5 py-1 text-xs text-zinc-300"
              >
                #{tag}
                <button
                  type="button"
                  onClick={() =>
                    patch({ tags: t.tags.filter((x) => x !== tag) })
                  }
                  aria-label={`Remove ${tag}`}
                  className="text-zinc-500 hover:text-zinc-200"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <input
              className="input w-36 py-1"
              placeholder={tx("Add tag")}
              value={newTag}
              maxLength={30}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) =>
                (e.key === "Enter" || e.key === ",") &&
                (e.preventDefault(), addTag())
              }
              onBlur={addTag}
            />
          </div>
        </section>
      </div>
    </Sheet>
  );
}
function Row({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  const { t: tx, localeTag } = useLocale();
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-3 py-2">
      <span className="flex shrink-0 items-center gap-2 text-sm text-zinc-400">
        {icon} {typeof label === "string" ? tx(label) : label}
      </span>
      {children}
    </div>
  );
}
/** A planning row whose control needs the full width (selector buttons): label on top, control below. */
function Stack({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  const { t: tx, localeTag } = useLocale();
  return (
    <div className="flex flex-col gap-2 px-3 py-2.5">
      <span className="flex items-center gap-2 text-sm text-zinc-400">
        {icon} {label}
      </span>
      {children}
    </div>
  );
}
