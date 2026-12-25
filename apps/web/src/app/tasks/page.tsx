"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  AlarmClock,
  Bell,
  CalendarDays,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  Flag,
  Archive,
  Folder,
  Hash,
  ListChecks,
  ListFilter,
  Play,
  Plus,
  Repeat,
  Star,
  Sun,
  Sunrise,
  Timer,
} from "lucide-react";
import {
  CLOSED_LISTS,
  addDays,
  groupTasksByDay,
  isOpenTask,
  matchesSmartList,
  parseQuickAdd,
  questTitle,
  relativeDay,
  remainingMinutes,
  taskGroupLabel,
  traitShort,
  type SmartListKey,
  type Subtask,
  type TraitKey,
} from "@habit-fire/core";
import { AppShell, ShellAction } from "@/components/AppShell";
import { SubNav } from "@/components/SubNav";
import { Segmented } from "@/components/ui/Segmented";
import { DatePicker } from "@/components/ui/DatePicker";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { IconField, ItemIcon } from "@/components/ui/IconPicker";
import { itemHue } from "@/lib/palette";
import { Sheet } from "@/components/Sheet";
import { TraitPicker } from "@/components/traits/TraitPicker";
import { PomodoroIcon } from "@/components/ui/PomodoroIcon";
import { EmptyState } from "@/components/ui/EmptyState";
import { refreshAppearance } from "@/components/Appearance";
import { useToast } from "@/components/Toasts";
import { useCelebrate } from "@/components/celebrate/CelebrationProvider";
import { celebrationsFromResult } from "@/components/celebrate/fromResult";
import { useRewardFeedback } from "@/components/celebrate/useRewardFeedback";
import { FOCUS_LOGGED_EVENT, useFocus } from "@/components/focus/FocusProvider";
const loadTaskDetail = () => import("@/components/tasks/TaskDetail");
const TaskDetail = dynamic(() => loadTaskDetail().then((m) => m.TaskDetail), { ssr: false });
import { preloadIdle } from "@/lib/idle";
import { TASK_VIEWS, TASK_VIEW_STORAGE, TaskViewSwitch, TaskViews, type TaskView } from "@/components/tasks/views/TaskViews";
import { PRIORITY_STYLE, PomodoroDots, dayToIso, localDay, todayLocal, type TaskPatch } from "@/components/tasks/taskUi";
import { api, newKey, type CompletionResult, type Project, type Task } from "@/lib/api";
import { peek } from "@/lib/cache";
import { usePeek } from "@/lib/usePeek";
import { useDataChanged, useDataRev } from "@/lib/dataEvents";
import { useI18n } from "@/lib/i18n";

type ListKey = SmartListKey | `project:${string}` | `tag:${string}`;

const ESTIMATE_OPTIONS = numberOptions(numberRange(0, 20), (n) => (n === 0 ? "–" : String(n)));

const LIST_ICON: Partial<Record<SmartListKey, React.ComponentType<{ className?: string }>>> = {
  today: Sun,
  overdue: AlarmClock,
  tomorrow: Sunrise,
  week: CalendarRange,
  next7: CalendarDays,
  high: Flag,
  medium: Flag,
  low: Flag,
  planned: CalendarDays,
  all: ListChecks,
  completed: CheckCircle2,
  extinguished: Archive,
};

/** Lists shown as chips on phones (one calm row); the rest live in the Lists sheet. */
const CHIP_LISTS: SmartListKey[] = ["today", "tomorrow", "next7", "overdue"];
const LIST_STORAGE = "hf.tasks.list";

const importance = (t: Task) => (t.isMit ? 10 : 0) + t.priority;
const byImportance = (a: Task, b: Task) => importance(b) - importance(a);

export default function TasksPage() {
  useEffect(() => preloadIdle(loadTaskDetail), []);
  const toast = useToast();
  const celebrate = useCelebrate();
  const announce = useRewardFeedback();
  const focus = useFocus();
  const { m, fmt } = useI18n();
  const formatMinutes = m.common.duration;
  const [open, setOpen] = useState<Task[] | null>(null);
  const [closed, setClosed] = useState<Task[] | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [list, setList] = useState<ListKey>("today");
  const [listsOpen, setListsOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [today, setToday] = useState(todayLocal);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [view, setView] = useState<TaskView>("list");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(TASK_VIEW_STORAGE) as TaskView | null;
      if (saved && TASK_VIEWS.includes(saved)) setView(saved);
    } catch {
      /* ignore */
    }
  }, []);

  const chooseView = (v: TaskView) => {
    setView(v);
    try {
      localStorage.setItem(TASK_VIEW_STORAGE, v);
    } catch {
      /* ignore */
    }
  };

  const isClosedList = (CLOSED_LISTS as readonly string[]).includes(list);

  // Today links here as /tasks?task=<id>: open that task's detail sheet.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("task");
    if (id) {
      setSelectedId(id);
      window.history.replaceState(null, "", "/tasks");
    }
  }, []);

  useEffect(() => {
    try {
      // A link can open a list directly (/tasks?list=all); the old Inbox list now lives in All open.
      const fromUrl = new URLSearchParams(window.location.search).get("list") as ListKey | null;
      const saved = fromUrl ?? (localStorage.getItem(LIST_STORAGE) as ListKey | null);
      if (saved) setList(saved === "inbox" ? "all" : saved);
    } catch {
      /* ignore */
    }
  }, []);

  const chooseList = (k: ListKey) => {
    setList(k);
    setListsOpen(false);
    try {
      localStorage.setItem(LIST_STORAGE, k);
    } catch {
      /* ignore */
    }
  };

  const loadOpen = useCallback(async () => {
    const [t, p] = await Promise.all([api<{ tasks: Task[] }>("/api/tasks?status=inbox,today,scheduled"), api<{ projects: Project[] }>("/api/projects")]);
    setOpen(t.tasks);
    setProjects(p.projects);
    setToday(todayLocal());
  }, []);

  const loadClosed = useCallback(async (status: string) => {
    const t = await api<{ tasks: Task[] }>(`/api/tasks?status=${status}`);
    setClosed(t.tasks);
  }, []);

  // Last visit's lists paint first; loadOpen() replaces them a moment later.
  usePeek<{ tasks: Task[] }>("/api/tasks?status=inbox,today,scheduled", (r) => {
    setOpen((cur) => cur ?? r.tasks);
    setToday(todayLocal());
  });
  usePeek<{ projects: Project[] }>("/api/projects", (r) => setProjects((cur) => (cur.length ? cur : r.projects)));

  useEffect(() => {
    loadOpen().catch((e) => toast("error", e.message));
  }, [loadOpen, toast]);

  useEffect(() => {
    if (!isClosedList) return;
    setClosed(peek<{ tasks: Task[] }>(`/api/tasks?status=${list}`)?.tasks ?? null);
    loadClosed(list).catch((e) => toast("error", e.message));
  }, [isClosedList, list, loadClosed, toast]);

  // Pomodoro counts change when the focus timer logs a block.
  useEffect(() => {
    const onLogged = () => void loadOpen().catch(() => {});
    window.addEventListener(FOCUS_LOGGED_EVENT, onLogged);
    return () => window.removeEventListener(FOCUS_LOGGED_EVENT, onLogged);
  }, [loadOpen]);

  useDataChanged(() => {
    void loadOpen().catch(() => {});
    if (isClosedList) void loadClosed(list).catch(() => {});
  });

  const all = useMemo(() => [...(open ?? []), ...(closed ?? [])], [open, closed]);
  const selected = all.find((t) => t.id === selectedId) ?? null;

  const replace = (row: Task) => {
    const put = (arr: Task[] | null) => (arr ? arr.map((t) => (t.id === row.id ? row : t)) : arr);
    setOpen(put);
    setClosed(put);
  };

  const refreshAll = () => Promise.all([loadOpen(), isClosedList ? loadClosed(list) : null]);

  async function patchTask(t: Task, p: TaskPatch) {
    replace({ ...t, ...p } as Task);
    try {
      const res = await api<{ task: Task }>(`/api/tasks/${t.id}`, { method: "PATCH", body: p });
      replace(res.task);
    } catch (err) {
      toast("error", (err as Error).message);
      void loadOpen();
    }
  }

  async function complete(t: Task) {
    replace({ ...t, status: "completed" });
    try {
      const res = await api<CompletionResult>("/api/completions", {
        body: { entityType: "task", entityId: t.id, idempotencyKey: newKey() },
      });
      const gains = res.traitGains.map((g) => `${traitShort(m, g.trait)} +${g.xp}`).join(" · ");
      toast("xp", m.toasts.taskDone(res.xpAwarded, gains, res.coinsAwarded));
      if (res.momentumMultiplier > 1) toast("xp", m.toasts.momentum(res.momentumMultiplier));
      for (const q of res.questsCompleted) toast("quest", m.toasts.questCompleteShort(questTitle(m, q)));
      announce(res);
      refreshAppearance();
      celebrationsFromResult(res).forEach(celebrate);
      if (t.repeatRule) toast("info", m.toasts.nextOccurrence);
      if (focus.timer?.target?.id === t.id) focus.stop();
    } catch (err) {
      toast("error", (err as Error).message);
    }
    await refreshAll().catch(() => {});
  }

  async function undo(t: Task) {
    try {
      await api("/api/completions", { method: "DELETE", body: { entityType: "task", entityId: t.id } });
      await refreshAll();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  async function remove(t: Task) {
    if (!window.confirm(m.tasks.confirmDelete(t.title))) return;
    setSelectedId(null);
    try {
      await api(`/api/tasks/${t.id}`, { method: "DELETE" });
      await refreshAll();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  async function rekindle(t: Task) {
    try {
      await api(`/api/tasks/${t.id}/rekindle`, { method: "POST" });
      await refreshAll();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  // ----- list maths -----
  const tags = useMemo(() => Array.from(new Set((open ?? []).flatMap((t) => t.tags))).sort(), [open]);

  const inList = useCallback(
    (t: Task, key: ListKey) => {
      if (key.startsWith("project:")) return isOpenTask(t) && t.projectId === key.slice(8);
      if (key.startsWith("tag:")) return isOpenTask(t) && t.tags.includes(key.slice(4));
      return matchesSmartList(t, key as SmartListKey, today, localDay);
    },
    [today],
  );

  const stats = useCallback(
    (key: ListKey) => {
      const items = (open ?? []).filter((t) => inList(t, key));
      return { count: items.length, minutes: items.reduce((s, t) => s + remainingMinutes(t), 0) };
    },
    [open, inList],
  );

  const visible = useMemo(() => (isClosedList ? (closed ?? []) : (open ?? [])).filter((t) => inList(t, list)), [isClosedList, closed, open, inList, list]);
  const groups = useMemo(() => {
    if (!isClosedList)
      return groupTasksByDay(visible, today, localDay).map((g) => ({
        ...g,
        // Most important first: starred (MIT), then higher priority; the sort is stable so everything else keeps its order.
        tasks: [...g.tasks].sort(byImportance),
        label: taskGroupLabel(m, fmt, g.key, today),
      }));
    // Closed lists: newest first, grouped by the day they were finished.
    const map = new Map<string, Task[]>();
    const sorted = [...visible].sort((a, b) => String(b.completedAt ?? b.lastTouchedAt).localeCompare(String(a.completedAt ?? a.lastTouchedAt)));
    for (const t of sorted) {
      const day = t.completedOn ?? localDay(t.lastTouchedAt);
      map.set(day, [...(map.get(day) ?? []), t]);
    }
    return [...map.entries()].map(([day, tasks]) => ({
      key: day,
      label: relativeDay(m, fmt, day, today),
      overdue: false,
      tasks,
      minutes: 0,
    }));
  }, [visible, isClosedList, today, m, fmt]);

  const summary = useMemo(() => {
    const minutes = visible.reduce((s, t) => s + remainingMinutes(t), 0);
    const pomos = visible.reduce((s, t) => s + Math.max(t.estimatedPomodoros - t.completedPomodoros, 0), 0);
    return { minutes, pomos, count: visible.length };
  }, [visible]);

  const listLabel = (k: ListKey) => {
    if (k.startsWith("project:")) return projects.find((p) => p.id === k.slice(8))?.name ?? m.tasks.project;
    if (k.startsWith("tag:")) return `#${k.slice(4)}`;
    return m.smartLists[k as SmartListKey] ?? m.tasks.tasksLabel;
  };

  const nav = (
    <ListNav
      list={list}
      onChoose={chooseList}
      stats={stats}
      projects={projects}
      tags={tags}
      onProjectAdded={(p) => setProjects((ps) => [...ps, p].sort((a, b) => a.name.localeCompare(b.name)))}
    />
  );

  const startFocus = (t: Task) =>
    focus.timer?.target?.id === t.id ? focus.setSheetOpen(true) : focus.start({ kind: "task", id: t.id, title: t.title }, t.pomodoroMinutes);

  return (
    <AppShell
      actions={
        <ShellAction className="md:hidden" onClick={() => setListsOpen(true)}>
          <ListFilter /> {m.tasks.lists}
        </ShellAction>
      }
    >
      <div className="md:grid md:grid-cols-[208px_minmax(0,1fr)] md:gap-5">
        <aside className="hidden md:block">
          <div className="sticky top-4">{nav}</div>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          {/* Phone: the main smart lists as one row of chips (no sideways scrolling); the full set is in the Lists sheet. */}
          <div className="flex flex-col gap-2 md:hidden">
            {!CHIP_LISTS.includes(list as SmartListKey) && (
              <p className="text-xs text-zinc-500">
                {m.tasks.showing} <span className="font-medium text-accent">{listLabel(list)}</span>
              </p>
            )}
            <SubNav
              label={m.tasks.taskLists}
              items={CHIP_LISTS.map((k) => {
                const s = stats(k);
                return {
                  key: k,
                  label: m.smartLists[k],
                  count: CLOSED_LISTS.includes(k) ? undefined : s.count,
                  danger: k === "overdue" && s.count > 0,
                };
              })}
              value={CHIP_LISTS.includes(list as SmartListKey) ? (list as SmartListKey) : null}
              onChange={chooseList}
            />
          </div>

          {/* Summary header */}
          <section className="card grid grid-cols-3 divide-x divide-line overflow-hidden">
            <SummaryStat
              label={m.tasks.estimated}
              value={isClosedList ? "—" : formatMinutes(summary.minutes)}
              hint={
                isClosedList ? undefined : (
                  <span className="inline-flex items-center gap-1">
                    <PomodoroIcon size={12} className="text-accent" /> {m.tasks.pomosLeft(summary.pomos)}
                  </span>
                )
              }
            />
            <SummaryStat label={isClosedList ? m.tasks.tasksLabel : m.tasks.toComplete} value={String(summary.count)} hint={listLabel(list)} />
            <button
              type="button"
              className="text-left transition-colors hover:bg-base/60"
              onClick={() => (focus.timer ? focus.setSheetOpen(true) : focus.prepare(null))}
            >
              <SummaryStat
                label={m.tasks.focusToday}
                value={formatMinutes(focus.summary ? Math.round(focus.summary.seconds / 60) : 0)}
                hint={
                  <span className="inline-flex items-center gap-1 text-accent">
                    <PomodoroIcon size={12} /> {focus.summary?.pomodoros ?? 0} · {focus.timer ? m.tasks.open : m.tasks.start}
                  </span>
                }
              />
            </button>
          </section>

          {!isClosedList && <TaskViewSwitch value={view} onChange={chooseView} />}

          {!isClosedList && <QuickAdd list={list} today={today} projects={projects} onCreated={(t) => setOpen((o) => [t, ...(o ?? [])])} />}

          {(isClosedList ? closed : open) === null ? (
            <div className="flex flex-col gap-2">
              <div className="skeleton h-14" />
              <div className="skeleton h-14" />
              <div className="skeleton h-14" />
            </div>
          ) : !isClosedList && view !== "list" ? (
            <TaskViews
              view={view}
              tasks={visible}
              today={today}
              projects={projects}
              onOpen={(t) => setSelectedId(t.id)}
              onComplete={(t) => void complete(t)}
              onPatch={(t, p) => void patchTask(t, p)}
            />
          ) : groups.length === 0 ? (
            <EmptyState glyph={isClosedList ? "scroll" : "check"} title={isClosedList ? m.tasks.nothingHere : m.tasks.allClear}>
              {isClosedList ? m.tasks.closedEmpty : m.tasks.openEmpty}
            </EmptyState>
          ) : (
            <div className="flex flex-col gap-4">
              {groups.map((g) => (
                <section key={g.key} className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCollapsed((c) => ({ ...c, [g.key]: !c[g.key] }))}
                    className="eyebrow px-1 text-left"
                    aria-expanded={!collapsed[g.key]}
                  >
                    <ChevronDown className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${collapsed[g.key] ? "-rotate-90" : ""}`} />
                    <span className={g.overdue ? "text-red-400" : "text-zinc-400"}>{g.label}</span>
                    <span className="font-normal normal-case tracking-normal text-zinc-600">
                      {g.tasks.length}
                      {g.minutes > 0 && ` · ${formatMinutes(g.minutes)}`}
                    </span>
                  </button>
                  {!collapsed[g.key] && (
                    <ul className="stagger flex flex-col gap-1.5">
                      {g.tasks.map((t) => (
                        <TaskRow
                          key={t.id}
                          task={t}
                          today={today}
                          project={projects.find((p) => p.id === t.projectId)}
                          running={focus.timer?.target?.id === t.id}
                          onOpen={() => setSelectedId(t.id)}
                          onComplete={() => complete(t)}
                          onUndo={() => undo(t)}
                          onFocus={() => startFocus(t)}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          )}
          <p className="px-1 text-center text-[11px] text-zinc-600">
            {m.tasks.tipBefore} <code>!3</code> {m.tasks.tipPriority} <code>*4</code> {m.tasks.tipPomos} <code>#tag</code> {m.tasks.tipTag}
          </p>
        </div>
      </div>

      <Sheet open={listsOpen} onClose={() => setListsOpen(false)} title={m.tasks.lists}>
        {nav}
      </Sheet>

      <TaskDetail
        task={selected}
        projects={projects}
        onClose={() => setSelectedId(null)}
        onPatch={patchTask}
        onComplete={(t) => {
          setSelectedId(null);
          void complete(t);
        }}
        onUndo={undo}
        onDelete={remove}
        onRekindle={rekindle}
      />
    </AppShell>
  );
}

function SummaryStat({ label, value, hint }: { label: string; value: string; hint?: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-3 py-3 sm:px-4">
      <span className="eyebrow leading-tight">{label}</span>
      <span className="stat-value truncate text-xl sm:text-2xl">{value}</span>
      {hint && <span className="truncate text-[11px] text-zinc-500">{hint}</span>}
    </div>
  );
}

function ListNav({
  list,
  onChoose,
  stats,
  projects,
  tags,
  onProjectAdded,
}: {
  list: ListKey;
  onChoose: (k: ListKey) => void;
  stats: (k: ListKey) => { count: number; minutes: number };
  projects: Project[];
  tags: string[];
  onProjectAdded: (p: Project) => void;
}) {
  const toast = useToast();
  const { m } = useI18n();
  const formatMinutes = m.common.duration;
  const [name, setName] = useState("");

  async function addProject(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const res = await api<{ project: Project }>("/api/projects", { body: { name } });
      onProjectAdded(res.project);
      setName("");
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  const item = (key: ListKey, label: string, icon: React.ReactNode, opts: { danger?: boolean; noCount?: boolean } = {}) => {
    const s = stats(key);
    const active = list === key;
    return (
      <li key={key}>
        <button
          type="button"
          onClick={() => onChoose(key)}
          className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors md:min-h-9 ${
            active ? "bg-surface text-accent" : "text-zinc-300 hover:bg-surface/60"
          }`}
        >
          <span className={opts.danger && s.count > 0 ? "text-red-400" : active ? "text-accent" : "text-zinc-500"}>{icon}</span>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {!opts.noCount && s.minutes > 0 && <span className="text-[11px] tabular-nums text-zinc-600">{formatMinutes(s.minutes)}</span>}
          {!opts.noCount && s.count > 0 && (
            <span className={`min-w-5 text-right text-xs tabular-nums ${opts.danger ? "text-red-400" : "text-zinc-500"}`}>{s.count}</span>
          )}
        </button>
      </li>
    );
  };

  const smart = (key: SmartListKey) => {
    const Icon = LIST_ICON[key] ?? ListChecks;
    const flag = key === "high" ? "fill-red-500 text-red-500" : key === "medium" ? "fill-coin text-coin" : key === "low" ? "fill-info text-info" : "";
    return item(key, m.smartLists[key], <Icon className={`h-4 w-4 ${flag}`} />, {
      danger: key === "overdue",
      noCount: CLOSED_LISTS.includes(key),
    });
  };

  return (
    <nav className="flex flex-col gap-4 text-sm" aria-label={m.tasks.taskLists}>
      <ul className="flex flex-col gap-0.5">{(["today", "tomorrow", "next7", "overdue", "week"] as const).map(smart)}</ul>
      <ul className="flex flex-col gap-0.5 border-t border-line pt-3">{(["all", "planned", "high", "medium", "low"] as const).map(smart)}</ul>
      <div className="border-t border-line pt-3">
        <p className="mb-1 px-2.5 eyebrow">{m.tasks.projects}</p>
        <ul className="flex flex-col gap-0.5">
          {projects.map((p) => item(`project:${p.id}`, p.name, <Folder className="h-4 w-4" style={{ color: p.colorHex }} />))}
        </ul>
        <form onSubmit={addProject} className="mt-1 flex gap-1.5 px-1">
          <input className="input py-1" placeholder={m.tasks.newProject} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          <button className="btn btn-ghost shrink-0 px-2" aria-label={m.tasks.addProject}>
            <Plus className="h-4 w-4" />
          </button>
        </form>
      </div>
      {tags.length > 0 && (
        <div className="border-t border-line pt-3">
          <p className="mb-1 px-2.5 eyebrow">{m.tasks.tags}</p>
          <ul className="flex flex-col gap-0.5">{tags.map((tag) => item(`tag:${tag}`, tag, <Hash className="h-4 w-4" />))}</ul>
        </div>
      )}
      <ul className="flex flex-col gap-0.5 border-t border-line pt-3">{(["completed", "extinguished"] as const).map(smart)}</ul>
    </nav>
  );
}

function QuickAdd({ list, today, projects, onCreated }: { list: ListKey; today: string; projects: Project[]; onCreated: (t: Task) => void }) {
  const toast = useToast();
  const { m, fmt } = useI18n();
  const formatMinutes = m.common.duration;
  const [title, setTitle] = useState("");
  const [icon, setIcon] = useState<string | null>(null);
  const [estimate, setEstimate] = useState(0);
  const [traits, setTraits] = useState<TraitKey[]>([]);
  const [customTraits, setCustomTraits] = useState<string[]>([]);
  const [priority, setPriority] = useState(0);
  /** undefined = follow the list's default date; "" = explicitly no date. */
  const [day, setDay] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // The details show only while the add box is in use: tapping anywhere else hides them (pickers float in portals, so they count as inside).
  useEffect(() => {
    if (!expanded) return;
    const away = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      if (formRef.current?.contains(el) || el?.closest(".date-pop, [role=dialog], [data-keep-add]")) return;
      setExpanded(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [expanded]);

  // The date defaults from the list being viewed (Today → today, Tomorrow → tomorrow).
  const defaultDay = list === "today" || list === "next7" || list === "week" ? today : list === "tomorrow" ? addDays(today, 1) : "";
  const effectiveDay = day ?? defaultDay;
  const defaultPriority = list === "high" ? 3 : list === "medium" ? 2 : list === "low" ? 1 : 0;
  const shownPriority = priority || defaultPriority;
  const projectId = list.startsWith("project:") ? list.slice(8) : undefined;
  const listTag = list.startsWith("tag:") ? list.slice(4) : undefined;
  const target = projects.find((p) => p.id === projectId)?.name ?? (listTag ? `#${listTag}` : (m.smartLists[list as SmartListKey] ?? m.smartLists.all));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = parseQuickAdd(title);
    if (!parsed.title) return;
    setBusy(true);
    try {
      const res = await api<{ task: Task }>("/api/tasks", {
        body: {
          title: parsed.title,
          icon,
          traits,
          customTraits,
          status: "inbox",
          priority: parsed.priority ?? shownPriority,
          estimatedPomodoros: parsed.pomodoros ?? estimate,
          tags: Array.from(new Set([...parsed.tags, ...(listTag ? [listTag] : [])])),
          dueAt: effectiveDay ? dayToIso(effectiveDay) : undefined,
          projectId,
        },
      });
      onCreated(res.task);
      setTitle("");
      setIcon(null);
      setTraits([]);
      setCustomTraits([]);
      setEstimate(0);
      setPriority(0);
      setDay(undefined);
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const quickDays = [today, addDays(today, 1), addDays(today, 7)];
  const ps = PRIORITY_STYLE[shownPriority]!;

  return (
    <form ref={formRef} onSubmit={submit} className="card flex flex-col gap-2 p-2.5 sm:p-3">
      <IconField value={icon} onChange={setIcon} compact>
        <div className="flex items-center gap-2">
          <input
            className="input border-transparent bg-transparent px-1 focus:border-transparent"
            placeholder={m.tasks.addTaskTo(target)}
            value={title}
            maxLength={200}
            onFocus={() => setExpanded(true)}
            onChange={(e) => setTitle(e.target.value)}
            aria-label={m.tasks.newTaskTitle}
          />
          <button className="btn btn-primary shrink-0 px-3" disabled={busy || !title.trim()} aria-label={m.tasks.addTask}>
            <Check className="h-4 w-4" />
          </button>
        </div>
      </IconField>
      {expanded && (
        <div className="animate-fade flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2" data-no-swipe>
          <div className="flex w-full items-center gap-2">
            <span className="shrink-0 text-xs text-zinc-400">{m.tasks.estimate}</span>
            <WheelPicker
              orientation="horizontal"
              ariaLabel={m.tasks.pomodoroEstimate}
              unit={<PomodoroIcon size={16} />}
              unitLabel={m.tasks.pomodoro}
              itemSize={48}
              className="min-w-0 flex-1"
              value={estimate}
              options={ESTIMATE_OPTIONS}
              onChange={setEstimate}
            />
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:max-w-sm">
            <Segmented
              ariaLabel={m.tasks.dueDate}
              size="sm"
              className="min-w-0 flex-1"
              value={quickDays.includes(effectiveDay) ? effectiveDay : ""}
              options={[
                { value: "", label: m.common.none, title: m.tasks.noDate },
                { value: quickDays[0]!, label: m.tasks.today },
                {
                  value: quickDays[1]!,
                  label: m.tasks.tmrw,
                  title: m.tasks.tomorrow,
                },
                {
                  value: quickDays[2]!,
                  label: m.tasks.plus7,
                  title: m.tasks.nextWeek,
                },
              ]}
              onChange={setDay}
            />
            <DatePicker compact highlight={!!effectiveDay && !quickDays.includes(effectiveDay)} label={m.tasks.dueDate} value={effectiveDay} today={today} clearable align="right" onChange={setDay} />
            <button
              type="button"
              onClick={() => setPriority((p) => ((p || defaultPriority) + 1) % 4)}
              className={`tap rounded-md border border-line p-1.5 ${ps.text}`}
              title={m.tasks.priorityIs(m.priority[shownPriority]!)}
              aria-label={m.tasks.priorityTap(m.priority[shownPriority]!)}
            >
              <Flag className={`h-4 w-4 ${ps.flag}`} />
            </button>
          </div>
          {!!effectiveDay && !quickDays.includes(effectiveDay) && <p className="w-full text-[11px] text-zinc-500">{m.tasks.dueOn(fmt.weekdayDate(effectiveDay))}</p>}
          {estimate > 0 && <p className="w-full text-[11px] text-zinc-500">{m.tasks.estimateLine(estimate, formatMinutes(estimate * 25))}</p>}
          <div className="w-full">
            <TraitPicker
              value={traits}
              customValue={customTraits}
              onChange={(t, c) => {
                setTraits(t);
                setCustomTraits(c);
              }}
              hint={false}
            />
          </div>
        </div>
      )}
    </form>
  );
}

function TaskRow({
  task: t,
  today,
  project,
  running,
  onOpen,
  onComplete,
  onUndo,
  onFocus,
}: {
  task: Task;
  today: string;
  project?: Project;
  running: boolean;
  onOpen: () => void;
  onComplete: () => void;
  onUndo: () => void;
  onFocus: () => void;
}) {
  const { m, fmt } = useI18n();
  const done = t.status === "completed";
  const burnt = t.status === "extinguished";
  const dueDay = t.dueAt ? localDay(t.dueAt) : null;
  const overdue = !done && !burnt && dueDay !== null && dueDay < today;
  const subtasks = t.subtasks as Subtask[];
  const subDone = subtasks.filter((s) => s.done).length;
  const style = PRIORITY_STYLE[t.priority] ?? PRIORITY_STYLE[0]!;

  return (
    <li className={`card lift flex items-center gap-1 pl-1 pr-1 ${running ? "card-active" : ""} ${done || burnt ? "opacity-60" : ""}`}>
      <button
        type="button"
        onClick={done ? onUndo : burnt ? onOpen : onComplete}
        aria-label={done ? m.tasks.undoCompletion : m.tasks.completeTask}
        className="tap flex shrink-0 items-center justify-center p-2"
      >
        <span
          className={`flex h-5 w-5 items-center justify-center rounded-md border-2 transition-colors ${style.ring} ${done ? "bg-accent" : "hover:bg-accent/20"}`}
        >
          {done && <Check className="animate-check h-3.5 w-3.5 text-base" />}
        </span>
      </button>
      <button type="button" onClick={onOpen} className="flex min-h-14 min-w-0 flex-1 flex-col justify-center gap-0.5 py-2 text-left">
        <span
          className={`flex min-w-0 items-center gap-1.5 truncate text-sm font-medium ${done ? "text-zinc-500 line-through" : "text-zinc-100"}`}
          style={done ? undefined : { color: itemHue(t) }}
        >
          <ItemIcon icon={t.icon} className="text-[1rem]" />
          {t.isMit && <Star className="mr-1 inline h-3.5 w-3.5 -translate-y-px fill-coin text-coin" />}
          <span className="truncate">{t.title}</span>
        </span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500">
          <PomodoroDots done={t.completedPomodoros} estimate={t.estimatedPomodoros} />
          {dueDay && <span className={overdue ? "font-semibold text-red-400" : ""}>{relativeDay(m, fmt, dueDay, today)}</span>}
          {t.repeatRule && <Repeat className="h-3 w-3" aria-label={m.tasks.repeats} />}
          {t.reminderAt && <Bell className="h-3 w-3" aria-label={m.tasks.hasReminder} />}
          {subtasks.length > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <ListChecks className="h-3 w-3" /> {subDone}/{subtasks.length}
            </span>
          )}
          {project && <span style={{ color: project.colorHex }}>{project.name}</span>}
          {t.tags.slice(0, 3).map((tag) => (
            <span key={tag} className="text-zinc-400">
              #{tag}
            </span>
          ))}
        </span>
      </button>
      {!done && !burnt && (
        <button
          type="button"
          onClick={onFocus}
          aria-label={running ? m.tasks.openTimer : m.today.startFocusOn(t.title)}
          className={`icon-btn shrink-0 rounded-full ${running ? "animate-pulse-soft text-accent" : ""}`}
        >
          {running ? <Timer className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
      )}
    </li>
  );
}
