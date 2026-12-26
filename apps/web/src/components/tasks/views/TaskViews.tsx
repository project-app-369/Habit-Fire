"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronLeft, ChevronRight, ChartGantt, Kanban as KanbanIcon, LayoutGrid, List, CalendarDays, Star } from "lucide-react";
import { addDays, diffDays, weekdayOf, type WeekdayKey } from "@habit-fire/core";
import { Segmented } from "@/components/ui/Segmented";
import { ItemIcon } from "@/components/ui/IconPicker";
import { taskHue } from "@/lib/palette";
import { PRIORITY_STYLE, dayToIso, localDay, localTime, type TaskPatch } from "@/components/tasks/taskUi";
import type { Project, Task } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

export type TaskView = "list" | "kanban" | "matrix" | "calendar" | "gantt";
export const TASK_VIEWS: TaskView[] = ["list", "kanban", "matrix", "calendar", "gantt"];
export const TASK_VIEW_STORAGE = "hf.tasks.view";
const VIEW_ICON: Record<TaskView, React.ComponentType<{ className?: string }>> = {
  list: List,
  kanban: KanbanIcon,
  matrix: LayoutGrid,
  calendar: CalendarDays,
  gantt: ChartGantt,
};

/** Segmented switch between the five ways to look at tasks. */
export function TaskViewSwitch({ value, onChange }: { value: TaskView; onChange: (v: TaskView) => void }) {
  const { m } = useI18n();
  const v = m.taskViews;
  return (
    <Segmented<TaskView>
      value={value}
      onChange={onChange}
      ariaLabel={v.label}
      size="sm"
      maxPerRow={5}
      collapse={false}
      options={TASK_VIEWS.map((k) => {
        const Icon = VIEW_ICON[k];
        return { value: k, title: v[k], label: <Icon className="mx-auto h-4 w-4" aria-hidden /> };
      })}
    />
  );
}

interface ViewProps {
  tasks: Task[];
  today: string;
  projects: Project[];
  onOpen: (t: Task) => void;
  onComplete: (t: Task) => void;
  onPatch: (t: Task, p: TaskPatch) => void;
}

/** Renders every view except the plain list (the page keeps its grouped list). */
export function TaskViews({ view, ...p }: ViewProps & { view: Exclude<TaskView, "list"> }) {
  if (view === "kanban") return <Kanban {...p} />;
  if (view === "matrix") return <Matrix {...p} />;
  if (view === "calendar") return <CalendarView {...p} />;
  return <Gantt {...p} />;
}

/* ---------- shared bits ---------- */

function useDrag() {
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const drag = (id: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.setData("text/plain", id);
      e.dataTransfer.effectAllowed = "move";
      setDragId(id);
    },
    onDragEnd: () => {
      setDragId(null);
      setOver(null);
    },
  });
  const drop = (key: string, onDrop: (id: string) => void) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!dragId) return;
      e.preventDefault();
      setOver(key);
    },
    onDragLeave: () => setOver((o) => (o === key ? null : o)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const id = e.dataTransfer.getData("text/plain") || dragId;
      setDragId(null);
      setOver(null);
      if (id) onDrop(id);
    },
  });
  return { dragId, over, drag, drop };
}

/** A task's title colour: most important, urgent, project, icon. */
const hueOf = (t: Task, projects: Project[], today: string) => taskHue(t, projects.find((p) => p.id === t.projectId)?.colorHex, today);

function MiniCard({
  task: t,
  today,
  projects,
  onOpen,
  onComplete,
  extra,
  dragProps,
  dragging,
}: {
  task: Task;
  today: string;
  projects: Project[];
  onOpen: () => void;
  onComplete: () => void;
  extra?: ReactNode;
  dragProps?: object;
  dragging?: boolean;
}) {
  const { m, fmt } = useI18n();
  const style = PRIORITY_STYLE[t.priority] ?? PRIORITY_STYLE[0]!;
  const day = t.dueAt ? localDay(t.dueAt) : null;
  const overdue = day !== null && day < today;
  return (
    <li
      {...dragProps}
      className={`card flex min-w-0 cursor-grab items-start gap-1 p-1 active:cursor-grabbing ${dragging ? "opacity-40" : ""}`}
    >
      <button type="button" onClick={onComplete} aria-label={m.tasks.completeTask} className="tap flex shrink-0 items-center justify-center p-1.5">
        <span className={`flex h-4 w-4 items-center justify-center rounded border-2 ${style.ring}`}>
          <Check className="h-3 w-3 opacity-0" />
        </span>
      </button>
      <button type="button" onClick={onOpen} className="flex min-h-9 min-w-0 flex-1 flex-col justify-center gap-0.5 py-1 pr-1 text-left">
        <span className="flex min-w-0 items-center gap-1 text-sm font-medium" style={{ color: hueOf(t, projects, today) }}>
          <ItemIcon icon={t.icon} className="text-[0.95rem]" />
          {t.isMit && <Star className="h-3 w-3 shrink-0 fill-coin text-coin" />}
          <span className="truncate">{t.title}</span>
        </span>
        {(day || extra) && (
          <span className="flex flex-wrap items-center gap-x-2 text-[11px] text-zinc-500">
            {day && <span className={overdue ? "font-semibold text-rose-400" : ""}>{fmt.dayMonth(day)}</span>}
            {extra}
          </span>
        )}
      </button>
    </li>
  );
}

function Column({
  title,
  hint,
  count,
  active,
  className = "",
  children,
  dropProps,
}: {
  title: string;
  hint?: string;
  count: number;
  active: boolean;
  className?: string;
  children: ReactNode;
  dropProps: object;
}) {
  return (
    <section
      {...dropProps}
      className={`flex min-w-0 flex-col gap-2 rounded-xl border p-2 transition-colors ${active ? "border-accent bg-accent/10" : "border-line bg-surface/40"} ${className}`}
    >
      <header className="flex items-baseline justify-between gap-2 px-1">
        <h3 className="eyebrow truncate text-zinc-300">{title}</h3>
        <span className="text-xs tabular-nums text-zinc-500">{count}</span>
      </header>
      {hint && <p className="px-1 text-[11px] leading-snug text-zinc-500">{hint}</p>}
      <ul className="flex flex-col gap-1.5">{children}</ul>
    </section>
  );
}

/* ---------- Kanban ---------- */

const KANBAN: Array<"inbox" | "today" | "scheduled"> = ["inbox", "today", "scheduled"];

function Kanban({ tasks, today, projects, onOpen, onComplete, onPatch }: ViewProps) {
  const { m } = useI18n();
  const v = m.taskViews;
  const { dragId, over, drag, drop } = useDrag();
  const titles = { inbox: v.colInbox, today: v.colToday, scheduled: v.colScheduled };
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
      {KANBAN.map((status) => {
        const items = tasks.filter((t) => t.status === status);
        return (
          <Column
            key={status}
            title={titles[status]}
            count={items.length}
            active={over === status}
            className="w-[82%] shrink-0 snap-start md:w-auto"
            dropProps={drop(status, (id) => {
              const t = tasks.find((x) => x.id === id);
              if (t && t.status !== status) onPatch(t, { status });
            })}
          >
            {items.map((t) => (
              <MiniCard
                key={t.id}
                task={t}
                today={today}
                projects={projects}
                onOpen={() => onOpen(t)}
                onComplete={() => onComplete(t)}
                dragProps={drag(t.id)}
                dragging={dragId === t.id}
              />
            ))}
            {items.length === 0 && <li className="px-1 py-3 text-center text-xs text-zinc-600">{v.dropHere}</li>}
          </Column>
        );
      })}
    </div>
  );
}

/* ---------- Eisenhower matrix ---------- */

/** Urgent: due today, tomorrow or already late. Important: high/medium priority or starred. */
const isUrgent = (t: Task, today: string) => !!t.dueAt && localDay(t.dueAt) <= addDays(today, 1);
const isImportant = (t: Task) => t.priority >= 2 || t.isMit;

function Matrix({ tasks, today, projects, onOpen, onComplete, onPatch }: ViewProps) {
  const { m } = useI18n();
  const v = m.taskViews;
  const { dragId, over, drag, drop } = useDrag();
  const cells = [
    { key: "do", urgent: true, important: true, title: v.qDo, hint: v.qDoHint, tone: "text-rose-400" },
    { key: "plan", urgent: false, important: true, title: v.qPlan, hint: v.qPlanHint, tone: "text-accent" },
    { key: "quick", urgent: true, important: false, title: v.qQuick, hint: v.qQuickHint, tone: "text-coin" },
    { key: "drop", urgent: false, important: false, title: v.qDrop, hint: v.qDropHint, tone: "text-zinc-400" },
  ];

  function moveTo(t: Task, urgent: boolean, important: boolean) {
    const p: TaskPatch = {};
    if (important && !isImportant(t)) p.priority = 3;
    if (!important && isImportant(t)) {
      p.priority = 1;
      p.isMit = false;
    }
    if (urgent && !isUrgent(t, today)) p.dueAt = dayToIso(today, t.dueAt ? localTime(t.dueAt) : "09:00");
    if (!urgent && isUrgent(t, today)) p.dueAt = dayToIso(addDays(today, 3), t.dueAt ? localTime(t.dueAt) : "09:00");
    if (Object.keys(p).length) onPatch(t, p);
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-x-2 px-1 text-center text-[11px] uppercase tracking-wide text-zinc-500">
        <span>{v.urgent}</span>
        <span>{v.notUrgent}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {/* Rows are Important then Not important; columns Urgent then Not urgent. */}
        {[cells[0]!, cells[1]!, cells[2]!, cells[3]!].map((c) => {
          const items = tasks.filter((t) => isUrgent(t, today) === c.urgent && isImportant(t) === c.important);
          return (
            <Column
              key={c.key}
              title={c.title}
              hint={c.hint}
              count={items.length}
              active={over === c.key}
              className="min-h-32"
              dropProps={drop(c.key, (id) => {
                const t = tasks.find((x) => x.id === id);
                if (t) moveTo(t, c.urgent, c.important);
              })}
            >
              {items.map((t) => (
                <MiniCard
                  key={t.id}
                  task={t}
                  today={today}
                  projects={projects}
                  onOpen={() => onOpen(t)}
                  onComplete={() => onComplete(t)}
                  dragProps={drag(t.id)}
                  dragging={dragId === t.id}
                />
              ))}
            </Column>
          );
        })}
      </div>
      <p className="px-1 text-center text-[11px] text-zinc-600">{v.matrixRule}</p>
    </div>
  );
}

/* ---------- Calendar ---------- */

const WEEK: WeekdayKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

function CalendarView({ tasks, today, projects, onOpen, onComplete, onPatch }: ViewProps) {
  const { m, fmt } = useI18n();
  const v = m.taskViews;
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const { dragId, over, drag, drop } = useDrag();

  const first = `${month}-01`;
  const gridStart = addDays(first, -((WEEK.indexOf(weekdayOf(first)) + 7) % 7));
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const weeks = days.slice(35).some((d) => d.slice(0, 7) === month) ? 6 : 5;
  const shown = days.slice(0, weeks * 7);

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) if (t.dueAt) map.set(localDay(t.dueAt), [...(map.get(localDay(t.dueAt)) ?? []), t]);
    return map;
  }, [tasks]);
  const undated = tasks.filter((t) => !t.dueAt);

  const shift = (n: number) => {
    const d = new Date(`${month}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + n);
    setMonth(d.toISOString().slice(0, 7));
  };
  const moveTo = (id: string, day: string) => {
    const t = tasks.find((x) => x.id === id);
    if (t && (!t.dueAt || localDay(t.dueAt) !== day)) onPatch(t, { dueAt: dayToIso(day, t.dueAt ? localTime(t.dueAt) : "09:00") });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="tap btn-ghost p-2" aria-label={m.datePicker.previousMonth} onClick={() => shift(-1)}>
          <ChevronLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          className="text-sm font-semibold capitalize text-zinc-100"
          onClick={() => {
            setMonth(today.slice(0, 7));
            setSelected(today);
          }}
        >
          {fmt.monthYear(first)}
        </button>
        <button type="button" className="tap btn-ghost p-2" aria-label={m.datePicker.nextMonth} onClick={() => shift(1)}>
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line">
        {WEEK.map((w) => (
          <div key={w} className="bg-surface px-1 py-1.5 text-center text-[11px] text-zinc-500">
            {m.weekdays.short[w]}
          </div>
        ))}
        {shown.map((d) => {
          const items = byDay.get(d) ?? [];
          const inMonth = d.slice(0, 7) === month;
          const isSel = d === selected;
          return (
            <div
              key={d}
              {...drop(d, (id) => moveTo(id, d))}
              onClick={() => setSelected(d)}
              className={`flex min-h-14 min-w-0 cursor-pointer flex-col gap-0.5 p-1 text-left md:min-h-24 ${over === d ? "bg-accent/20" : "bg-base"} ${
                inMonth ? "" : "opacity-40"
              } ${isSel ? "ring-1 ring-inset ring-accent" : ""}`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] tabular-nums ${
                  d === today ? "bg-accent font-semibold text-base" : "text-zinc-400"
                }`}
              >
                {Number(d.slice(8))}
              </span>
              <div className="flex flex-wrap gap-0.5 md:hidden">
                {items.slice(0, 4).map((t) => (
                  <span key={t.id} className="h-1.5 w-1.5 rounded-full" style={{ background: hueOf(t, projects, today) }} />
                ))}
              </div>
              <ul className="hidden min-w-0 flex-col gap-0.5 md:flex">
                {items.slice(0, 3).map((t) => (
                  <li
                    key={t.id}
                    {...drag(t.id)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(t);
                    }}
                    className={`cursor-grab truncate rounded px-1 text-[11px] leading-5 ${dragId === t.id ? "opacity-40" : ""}`}
                    style={{ color: hueOf(t, projects, today), background: "color-mix(in srgb, currentColor 14%, transparent)" }}
                  >
                    {t.title}
                  </li>
                ))}
                {items.length > 3 && <li className="px-1 text-[10px] text-zinc-500">+{items.length - 3}</li>}
              </ul>
            </div>
          );
        })}
      </div>

      <section className="flex flex-col gap-1.5">
        <h3 className="eyebrow px-1 text-zinc-300">{fmt.weekdayDate(selected)}</h3>
        <ul className="flex flex-col gap-1.5">
          {(byDay.get(selected) ?? []).map((t) => (
            <MiniCard projects={projects} key={t.id} task={t} today={today} onOpen={() => onOpen(t)} onComplete={() => onComplete(t)} dragProps={drag(t.id)} dragging={dragId === t.id} />
          ))}
          {(byDay.get(selected) ?? []).length === 0 && <li className="px-1 py-2 text-xs text-zinc-600">{v.emptyDay}</li>}
        </ul>
      </section>

      {undated.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <h3 className="eyebrow px-1 text-zinc-400">
            {v.noDate} <span className="font-normal normal-case tracking-normal text-zinc-600">{undated.length}</span>
          </h3>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {undated.map((t) => (
              <MiniCard projects={projects} key={t.id} task={t} today={today} onOpen={() => onOpen(t)} onComplete={() => onComplete(t)} dragProps={drag(t.id)} dragging={dragId === t.id} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/* ---------- Gantt ---------- */

const DAY_W = 34;

function Gantt({ tasks, today, projects, onOpen, onPatch }: ViewProps) {
  const { m, fmt } = useI18n();
  const v = m.taskViews;
  const dated = useMemo(
    () =>
      tasks
        .filter((t) => t.dueAt)
        .map((t) => {
          const end = localDay(t.dueAt!);
          const created = localDay(t.createdAt);
          const start = created > end ? end : diffDays(created, end) > 30 ? addDays(end, -30) : created;
          return { t, start, end };
        })
        .sort((a, b) => a.end.localeCompare(b.end) || a.start.localeCompare(b.start)),
    [tasks],
  );
  const undated = tasks.length - dated.length;

  const lo = dated.reduce((s, r) => (r.start < s ? r.start : s), today);
  const hi = dated.reduce((s, r) => (r.end > s ? r.end : s), addDays(today, 13));
  const rangeStart = addDays(lo < addDays(today, -45) ? addDays(today, -45) : lo, -1);
  const rangeEnd = addDays(hi > addDays(today, 120) ? addDays(today, 120) : hi, 2);
  const span = diffDays(rangeStart, rangeEnd) + 1;
  const dayList = Array.from({ length: span }, (_, i) => addDays(rangeStart, i));
  const x = (d: string) => diffDays(rangeStart, d) * DAY_W;

  // Dragging the right handle moves the due date; the new day is only sent on release.
  const [drag, setDrag] = useState<{ id: string; delta: number } | null>(null);
  const origin = useRef<{ x: number; id: string } | null>(null);

  if (dated.length === 0)
    return <p className="rounded-xl border border-line bg-surface/40 p-4 text-center text-sm text-zinc-500">{v.ganttEmpty}</p>;

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-x-auto rounded-xl border border-line" data-no-swipe>
        <div className="relative" style={{ width: span * DAY_W, minWidth: "100%" }}>
          <div className="sticky top-0 z-10 flex border-b border-line bg-surface">
            {dayList.map((d) => {
              const dow = weekdayOf(d);
              return (
                <div
                  key={d}
                  style={{ width: DAY_W }}
                  className={`shrink-0 py-1 text-center text-[10px] leading-tight tabular-nums ${d === today ? "font-semibold text-accent" : dow === "sat" || dow === "sun" ? "text-zinc-600" : "text-zinc-400"}`}
                >
                  <div>{d.slice(8) === "01" || d === rangeStart ? fmt.month(d) : m.weekdays.tiny[dow]}</div>
                  <div className="text-xs">{Number(d.slice(8))}</div>
                </div>
              );
            })}
          </div>
          <div className="pointer-events-none absolute inset-y-0" style={{ left: x(today), width: DAY_W, background: "color-mix(in srgb, var(--accent) 10%, transparent)" }} />
          <ul className="relative">
            {dated.map(({ t, start, end }) => {
              const delta = drag?.id === t.id ? drag.delta : 0;
              const shownEnd = addDays(end, delta);
              const finalEnd = shownEnd < start ? start : shownEnd;
              const left = x(start);
              const width = (diffDays(start, finalEnd) + 1) * DAY_W;
              const labelLeft = left + width + t.title.length * 7 + 20 > span * DAY_W;
              return (
                <li key={t.id} className="relative h-10 border-b border-line/60">
                  <button
                    type="button"
                    onClick={() => onOpen(t)}
                    className="absolute top-1.5 h-7 max-w-[60vw] truncate text-xs font-medium"
                    style={{ color: hueOf(t, projects, today), ...(labelLeft ? { right: span * DAY_W - left + 6 } : { left: left + width + 6 }) }}
                  >
                    {t.title}
                  </button>
                  <div
                    className="absolute top-1.5 flex h-7 items-center justify-end rounded-md"
                    style={{ left, width, background: "color-mix(in srgb, currentColor 30%, transparent)", color: hueOf(t, projects, today) }}
                  >
                    <span
                      role="slider"
                      aria-label={v.ganttResize}
                      aria-valuetext={finalEnd}
                      aria-valuenow={diffDays(rangeStart, finalEnd)}
                      className="flex h-full w-4 shrink-0 cursor-ew-resize touch-none items-center justify-center rounded-r-md"
                      style={{ background: "color-mix(in srgb, currentColor 45%, transparent)" }}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        origin.current = { x: e.clientX, id: t.id };
                        setDrag({ id: t.id, delta: 0 });
                      }}
                      onPointerMove={(e) => {
                        if (origin.current?.id === t.id) setDrag({ id: t.id, delta: Math.round((e.clientX - origin.current.x) / DAY_W) });
                      }}
                      onPointerUp={() => {
                        const d = drag?.id === t.id ? drag.delta : 0;
                        origin.current = null;
                        setDrag(null);
                        if (d !== 0) onPatch(t, { dueAt: dayToIso(finalEnd, localTime(t.dueAt!)) });
                      }}
                      onPointerCancel={() => {
                        origin.current = null;
                        setDrag(null);
                      }}
                    >
                      <span className="h-3 w-px bg-current" />
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <p className="px-1 text-[11px] text-zinc-600">
        {v.ganttHint}
        {undated > 0 && ` ${v.ganttUndated(undated)}`}
      </p>
    </div>
  );
}
