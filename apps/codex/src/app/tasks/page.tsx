"use client";
import dynamic from "next/dynamic";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { PomodoroIcon } from "@/components/focus/PomodoroIcon";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import {
  memo,
  useRef,
  useLayoutEffect,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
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
  Inbox,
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
  SMART_LISTS,
  effortBaseXp,
  addDays,
  formatMinutes,
  groupTasksByDay,
  isOpenTask,
  matchesSmartList,
  parseQuickAdd,
  relativeDayLabel,
  remainingMinutes,
  type SmartListKey,
  type Subtask,
} from "@habit-fire/core";
import { AppShell, ShellAction } from "@/components/AppShell";
import { SubNav } from "@/components/SubNav";
import { Segmented } from "@/components/ui/Segmented";
import {
  WheelPicker,
  numberOptions,
  numberRange,
} from "@/components/ui/WheelPicker";
import { IconField, ItemIcon } from "@/components/ui/IconPicker";
import { Sheet } from "@/components/Sheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { refreshAppearance } from "@/components/Appearance";
import { useToast } from "@/components/Toasts";
import { useCelebrate } from "@/components/celebrate/CelebrationProvider";
import { celebrationsFromResult } from "@/components/celebrate/fromResult";
import { FOCUS_LOGGED_EVENT, useFocus } from "@/components/focus/FocusProvider";
const TaskDetail = dynamic(() => import("@/components/tasks/TaskDetail").then(m => m.TaskDetail), {
  ssr: false,
  loading: () => <div className="loading-detail-status" role="status"><LocaleText text="Loading…" /></div>,
});
import {
  PRIORITY_STYLE,
  PomodoroDots,
  dayToIso,
  localDay,
  todayLocal,
  type TaskPatch,
} from "@/components/tasks/taskUi";
import {
  api,
  newKey,
  type CompletionResult,
  type Project,
  type Task,
} from "@/lib/api";
import { reconcileRows } from "@/lib/collections";
type ListKey = SmartListKey | `project:${string}` | `tag:${string}`;
const ESTIMATE_OPTIONS = numberOptions(numberRange(0, 20), (n) =>
  n === 0 ? "–" : String(n),
);
const LIST_ICON: Partial<
  Record<
    SmartListKey,
    React.ComponentType<{
      className?: string;
    }>
  >
> = {
  today: Sun,
  overdue: AlarmClock,
  tomorrow: Sunrise,
  week: CalendarRange,
  next7: CalendarDays,
  inbox: Inbox,
  high: Flag,
  medium: Flag,
  low: Flag,
  planned: CalendarDays,
  all: ListChecks,
  completed: CheckCircle2,
  extinguished: Archive,
};
/** Lists shown as chips on phones; the rest live in the Lists sheet. */
const CHIP_LISTS: SmartListKey[] = [
  "today",
  "tomorrow",
  "next7",
  "overdue",
  "high",
  "all",
  "completed",
];
const LIST_STORAGE = "ascend.tasks.list";
export default function TasksPage() {
  const { t: tx, localeTag } = useLocale();
  const pageRenders = useRef(0);
  pageRenders.current += 1;
  const instrumentationReady = useRef(false);
  useEffect(() => {
    instrumentationReady.current = true;
  }, []);
  const toast = useToast();
  const celebrate = useCelebrate();
  const focus = useFocus();
  const [open, setOpen] = useState<Task[] | null>(null);
  const [closed, setClosed] = useState<Task[] | null>(null);
  const optimistic = useRef(new Map<string, Task>());
  const locks = useRef(new Set<string>());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [saveErrors, setSaveErrors] = useState<Record<string, string>>({});
  const patchVersions = useRef(new Map<string, number>());
  const patchQueues = useRef(new Map<string, Promise<unknown>>());
  const closedRequest = useRef(0);
  const handlers = useRef({
    complete: (_task: Task) => {},
    undo: (_task: Task) => {},
    focus: (_task: Task) => {},
  });
  const [projects, setProjects] = useState<Project[]>([]);
  const [list, setList] = useState<ListKey>("today");
  const activeList = useRef(list);
  activeList.current = list;
  const [listsOpen, setListsOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const task = query.get("task");
    if (task) {
      setSelectedId(task);
      if (query.get("status") === "completed") setList("completed");
    }
  }, []);
  const [today, setToday] = useState(todayLocal);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const isClosedList = (CLOSED_LISTS as readonly string[]).includes(list);
  useEffect(() => {
    try {
      if (new URLSearchParams(window.location.search).has("task")) return;
      const saved = localStorage.getItem(LIST_STORAGE) as ListKey | null;
      if (saved) setList(saved);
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
    const [t, p] = await Promise.all([
      api<{
        tasks: Task[];
      }>("/api/tasks?status=inbox,today,scheduled"),
      api<{
        projects: Project[];
      }>("/api/projects"),
    ]);
    const rows = new Map(t.tasks.map((task) => [task.id, task]));
    optimistic.current.forEach((task, id) => rows.set(id, task));
    setOpen((previous) =>
      reconcileRows(previous, [...rows.values()].filter(isOpenTask)),
    );
    setProjects((previous) => reconcileRows(previous, p.projects));
    setToday(todayLocal());
  }, []);
  const loadClosed = useCallback(async (status: string) => {
    const request = ++closedRequest.current;
    const t = await api<{
      tasks: Task[];
    }>(`/api/tasks?status=${status}`);
    if (request !== closedRequest.current) return;
    const rows = new Map(t.tasks.map((task) => [task.id, task]));
    optimistic.current.forEach((task, id) => rows.set(id, task));
    setClosed((previous) =>
      reconcileRows(
        previous,
        [...rows.values()].filter((task) => task.status === status),
      ),
    );
  }, []);
  useEffect(() => {
    loadOpen().catch((e) => toast("error", e.message));
  }, [loadOpen, toast]);
  useEffect(() => {
    if (!isClosedList) return;
    setClosed(null);
    loadClosed(list).catch((e) => toast("error", e.message));
  }, [isClosedList, list, loadClosed, toast]);
  // Pomodoro counts change when the focus timer logs a block.
  useEffect(() => {
    const onLogged = () => void loadOpen().catch(() => {});
    window.addEventListener(FOCUS_LOGGED_EVENT, onLogged);
    return () => window.removeEventListener(FOCUS_LOGGED_EVENT, onLogged);
  }, [loadOpen]);
  const all = useMemo(
    () => [...(open ?? []), ...(closed ?? [])],
    [open, closed],
  );
  const selected = all.find((t) => t.id === selectedId) ?? null;
  const replace = (row: Task) => {
    const put = (arr: Task[] | null) =>
      arr ? arr.map((t) => (t.id === row.id ? row : t)) : arr;
    setOpen(put);
    setClosed(put);
  };
  const refreshAll = () =>
    Promise.all([
      loadOpen(),
      (CLOSED_LISTS as readonly string[]).includes(activeList.current)
        ? loadClosed(activeList.current)
        : null,
    ]);
  async function patchTask(t: Task, patch: TaskPatch) {
    setSaveErrors((previous) => {
      const next = { ...previous };
      delete next[t.id];
      return next;
    });
    setPending((previous) => new Set(previous).add(t.id));
    const version = (patchVersions.current.get(t.id) ?? 0) + 1;
    patchVersions.current.set(t.id, version);
    const next = { ...(optimistic.current.get(t.id) ?? t), ...patch } as Task;
    optimistic.current.set(t.id, next);
    replace(next);
    const queued = (patchQueues.current.get(t.id) ?? Promise.resolve())
      .catch(() => {})
      .then(() =>
        api<{ task: Task }>(`/api/tasks/${t.id}`, {
          method: "PATCH",
          body: patch,
        }),
      );
    patchQueues.current.set(t.id, queued);
    try {
      const result = await queued;
      if (patchVersions.current.get(t.id) === version) {
        optimistic.current.delete(t.id);
        replace(result.task);
      }
    } catch (error) {
      toast("error", (error as Error).message);
      if (patchVersions.current.get(t.id) === version) {
        setSaveErrors((previous) => ({
          ...previous,
          [t.id]: (error as Error).message,
        }));
        optimistic.current.delete(t.id);
        await refreshAll().catch(() => {});
      }
    } finally {
      if (patchQueues.current.get(t.id) === queued)
        patchQueues.current.delete(t.id);
      if (
        patchVersions.current.get(t.id) === version &&
        !locks.current.has(t.id)
      )
        setPending((previous) => {
          const next = new Set(previous);
          next.delete(t.id);
          return next;
        });
    }
  }
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!patchQueues.current.size && !locks.current.size) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);
  async function withTaskLock(task: Task, work: () => Promise<void>) {
    if (locks.current.has(task.id)) return;
    locks.current.add(task.id);
    setPending((previous) => new Set(previous).add(task.id));
    try {
      await (patchQueues.current.get(task.id) ?? Promise.resolve()).catch(
        () => {},
      );
      await work();
    } finally {
      locks.current.delete(task.id);
      setPending((previous) => {
        const next = new Set(previous);
        next.delete(task.id);
        return next;
      });
    }
  }
  async function complete(t: Task) {
    optimistic.current.set(t.id, { ...t, status: "completed" });
    replace({ ...t, status: "completed" });
    try {
      const res = await api<CompletionResult>("/api/completions", {
        body: { entityType: "task", entityId: t.id, idempotencyKey: newKey() },
      });
      const gains = res.traitGains.map((g) => `${g.name} +${g.xp}`).join(" · ");
      toast(
        "xp",
        `+${res.xpAwarded} XP${gains ? ` · ${gains}` : ""} · +${res.coinsAwarded} coins`,
      );
      if (res.momentumMultiplier > 1)
        toast("xp", `Momentum x${res.momentumMultiplier}`);
      for (const q of res.questsCompleted)
        toast("quest", `Quest complete: ${q.title}`);
      for (const b of res.badgesUnlocked)
        toast("achievement", `Badge earned: ${b.name}`);
      refreshAppearance();
      celebrationsFromResult(res).forEach(celebrate);
      if (t.repeatRule) toast("info", "Next occurrence scheduled");
      if (focus.timer?.target?.id === t.id) focus.stop();
    } catch (err) {
      toast("error", (err as Error).message);
    }
    optimistic.current.delete(t.id);
    await refreshAll().catch(() => {});
  }
  async function undo(t: Task) {
    const next = { ...t, status: "today" } as Task;
    optimistic.current.set(t.id, next);
    replace(next);
    try {
      await api("/api/completions", {
        method: "DELETE",
        body: { entityType: "task", entityId: t.id },
      });
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      optimistic.current.delete(t.id);
      await refreshAll().catch(() => {});
    }
  }
  async function remove(t: Task) {
    if (!window.confirm(tx('Delete "{name}"?', { name: t.title }))) return;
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
  useLayoutEffect(() => {
    handlers.current.complete = (task) => {
      void withTaskLock(task, () => complete(task));
    };
    handlers.current.undo = (task) => {
      void withTaskLock(task, () => undo(task));
    };
    handlers.current.focus = (task) => {
      focus.timer?.target?.id === task.id
        ? focus.setSheetOpen(true)
        : focus.start(
            { kind: "task", id: task.id, title: task.title },
            task.pomodoroMinutes,
          );
    };
  });
  const openTask = useCallback((task: Task) => setSelectedId(task.id), []);
  const completeTask = useCallback(
    (task: Task) => handlers.current.complete(task),
    [],
  );
  const undoTask = useCallback((task: Task) => handlers.current.undo(task), []);
  const focusTask = useCallback(
    (task: Task) => handlers.current.focus(task),
    [],
  );
  // ----- list maths -----
  const tags = useMemo(
    () => Array.from(new Set((open ?? []).flatMap((t) => t.tags))).sort(),
    [open],
  );
  const inList = useCallback(
    (t: Task, key: ListKey) => {
      if (key.startsWith("project:"))
        return isOpenTask(t) && t.projectId === key.slice(8);
      if (key.startsWith("tag:"))
        return isOpenTask(t) && t.tags.includes(key.slice(4));
      return matchesSmartList(t, key as SmartListKey, today, localDay);
    },
    [today],
  );
  const stats = useCallback(
    (key: ListKey) => {
      const items = (open ?? []).filter((t) => inList(t, key));
      return {
        count: items.length,
        minutes: items.reduce((s, t) => s + remainingMinutes(t), 0),
      };
    },
    [open, inList],
  );
  const visible = useMemo(
    () =>
      (isClosedList ? (closed ?? []) : (open ?? [])).filter((t) =>
        inList(t, list),
      ),
    [isClosedList, closed, open, inList, list],
  );
  const groups = useMemo(() => {
    if (!isClosedList) return groupTasksByDay(visible, today, localDay);
    // Closed lists: newest first, grouped by the day they were finished.
    const map = new Map<string, Task[]>();
    const sorted = [...visible].sort((a, b) =>
      String(b.completedAt ?? b.lastTouchedAt).localeCompare(
        String(a.completedAt ?? a.lastTouchedAt),
      ),
    );
    for (const t of sorted) {
      const day = t.completedOn ?? localDay(t.lastTouchedAt);
      map.set(day, [...(map.get(day) ?? []), t]);
    }
    return [...map.entries()].map(([day, tasks]) => ({
      key: day,
      label: relativeDayLabel(day, today),
      overdue: false,
      tasks,
      minutes: 0,
    }));
  }, [visible, isClosedList, today]);
  const summary = useMemo(() => {
    const minutes = visible.reduce((s, t) => s + remainingMinutes(t), 0);
    const pomos = visible.reduce(
      (s, t) => s + Math.max(t.estimatedPomodoros - t.completedPomodoros, 0),
      0,
    );
    return { minutes, pomos, count: visible.length };
  }, [visible]);
  const listLabel = (k: ListKey) => {
    if (k.startsWith("project:"))
      return projects.find((p) => p.id === k.slice(8))?.name ?? "Project";
    if (k.startsWith("tag:")) return `#${k.slice(4)}`;
    return tx(SMART_LISTS.find((s) => s.key === k)?.label ?? "Tasks");
  };
  const nav = (
    <ListNav
      list={list}
      onChoose={chooseList}
      stats={stats}
      projects={projects}
      tags={tags}
      onProjectAdded={(p) =>
        setProjects((ps) =>
          [...ps, p].sort((a, b) => a.name.localeCompare(b.name)),
        )
      }
    />
  );
  const startFocus = (t: Task) =>
    focus.timer?.target?.id === t.id
      ? focus.setSheetOpen(true)
      : focus.start(
          { kind: "task", id: t.id, title: t.title },
          t.pomodoroMinutes,
        );
  return (
    <AppShell>
      <div
        data-tasks-render-revision={
          process.env.NODE_ENV === "development" && instrumentationReady.current
            ? pageRenders.current
            : undefined
        }
        className="md:grid md:grid-cols-[208px_minmax(0,1fr)] md:gap-5"
      >
        <aside className="hidden md:block">
          <div className="sticky top-4">{nav}</div>
        </aside>

        <div className="flex min-w-0 flex-col gap-4">
          {/* Phone: the main smart lists as two equal rows of chips (no sideways scrolling); the full set is in the Lists sheet. */}
          <div className="flex flex-col gap-2 md:hidden">
            <div className="tasks-mobile-toolbar">
            {!CHIP_LISTS.includes(list as SmartListKey) && (
              <p className="text-xs text-zinc-500">
                <LocaleText text={"Showing "} />
                <span className="font-medium text-accent">
                  {list.startsWith("project:") || list.startsWith("tag:")
                    ? listLabel(list)
                    : tx(listLabel(list))}
                </span>
              </p>
            )}
              <ShellAction label="Lists" className="tasks-list-action" onClick={() => setListsOpen(true)}>
                <ListFilter /><span>{tx("Lists")}</span>
              </ShellAction>
            </div>
            <SubNav
              label={tx("Task lists")}
              items={CHIP_LISTS.map((k) => {
                const s = stats(k);
                return {
                  key: k,
                  label: SMART_LISTS.find((x) => x.key === k)!.label,
                  count: CLOSED_LISTS.includes(k) ? undefined : s.count,
                  danger: k === "overdue" && s.count > 0,
                };
              })}
              value={
                CHIP_LISTS.includes(list as SmartListKey)
                  ? (list as SmartListKey)
                  : null
              }
              onChange={chooseList}
            />
          </div>

          {/* Summary header */}
          <section className="p-task-summary card grid grid-cols-3 divide-x divide-line overflow-hidden">
            <SummaryStat
              label={tx("Estimated")}
              value={isClosedList ? "—" : formatMinutes(summary.minutes)}
              hint={
                isClosedList
                  ? undefined
                  : tx("{count} pomodoros left", { count: summary.pomos })
              }
            />
            <SummaryStat
              label={isClosedList ? "Tasks" : "To complete"}
              value={String(summary.count)}
              hint={listLabel(list)}
            />
            <button
              type="button"
              className="text-left transition-colors hover:bg-base/60"
              disabled={!focus.ready}
              onClick={() =>
                focus.timer ? focus.setSheetOpen(true) : focus.start(null, 25)
              }
            >
              <SummaryStat
                label={tx("Focus today")}
                value={
                  focus.summary
                    ? formatMinutes(Math.round(focus.summary.seconds / 60))
                    : "0m"
                }
                hint={
                  <span className="inline-flex items-center gap-1 text-accent">
                    <Timer className="h-3 w-3" />{" "}
                    {focus.summary?.pomodoros ?? 0} <PomodoroIcon /> ·{" "}
                    {tx(focus.timer ? "Open timer" : "Start")}
                  </span>
                }
              />
            </button>
          </section>

          {!isClosedList && (
            <QuickAdd
              list={list}
              today={today}
              projects={projects}
              onCreated={(t) => setOpen((o) => [t, ...(o ?? [])])}
            />
          )}

          {(isClosedList ? closed : open) === null ? (
            <LoadingSkeleton variant="rows" />
          ) : groups.length === 0 ? (
            <EmptyState
              glyph={isClosedList ? "scroll" : "check"}
              title={isClosedList ? "Nothing here yet" : "All clear"}
            >
              {isClosedList
                ? tx("Finished and expired tasks show up here.")
                : tx("Add a task above or pick another list.")}
            </EmptyState>
          ) : (
            <div className="flex flex-col gap-4">
              {groups.map((g) => (
                <section key={g.key} className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsed((c) => ({ ...c, [g.key]: !c[g.key] }))
                    }
                    className="eyebrow px-1 text-left"
                    aria-expanded={!collapsed[g.key]}
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${collapsed[g.key] ? "-rotate-90" : ""}`}
                    />
                    <span
                      className={g.overdue ? "text-red-400" : "text-zinc-400"}
                    >
                      {<LocaleText text={g.label} />}
                    </span>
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
                          pending={pending.has(t.id)}
                          onOpen={openTask}
                          onComplete={completeTask}
                          onUndo={undoTask}
                          onFocus={focusTask}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          )}
          <details className="p-task-help">
            <summary>
              {localeTag.startsWith("vi") ? "Hướng dẫn" : "Help"}
            </summary>
            <p className="px-1 text-center text-[11px] text-zinc-600">
              <LocaleText text={"Tip: type "} />
              <code>!3</code>
              <LocaleText text={" for high priority, "} />
              <code>*4</code>
              <LocaleText text={" for 4 pomodoros, "} />
              <code>#tag</code>
              <LocaleText
                text={" to tag. Tasks untouched for 14 days burn out."}
              />
            </p>
          </details>
        </div>
      </div>

      <Sheet
        open={listsOpen}
        onClose={() => setListsOpen(false)}
        title={tx("Lists")}
      >
        {nav}
      </Sheet>

      {selected && <TaskDetail
        task={selected}
        pending={selected ? pending.has(selected.id) : false}
        saveError={selected ? saveErrors[selected.id] : undefined}
        projects={projects}
        onClose={() => setSelectedId(null)}
        onPatch={patchTask}
        onComplete={(t) => {
          setSelectedId(null);
          completeTask(t);
        }}
        onUndo={undoTask}
        onDelete={(task) => {
          void withTaskLock(task, () => remove(task));
        }}
        onRekindle={(task) => {
          void withTaskLock(task, () => rekindle(task));
        }}
      />}
    </AppShell>
  );
}
function SummaryStat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: React.ReactNode;
}) {
  const { t: tx, localeTag } = useLocale();
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-3 py-3 sm:px-4">
      <span className="eyebrow leading-tight">
        {<LocaleText text={label} />}
      </span>
      <span className="stat-value truncate text-xl sm:text-2xl">{value}</span>
      {hint && (
        <span className="truncate text-[11px] text-zinc-500">{hint}</span>
      )}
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
  stats: (k: ListKey) => {
    count: number;
    minutes: number;
  };
  projects: Project[];
  tags: string[];
  onProjectAdded: (p: Project) => void;
}) {
  const { t: tx, localeTag } = useLocale();
  const toast = useToast();
  const [name, setName] = useState("");
  async function addProject(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const res = await api<{
        project: Project;
      }>("/api/projects", { body: { name } });
      onProjectAdded(res.project);
      setName("");
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }
  const item = (
    key: ListKey,
    label: string,
    icon: React.ReactNode,
    opts: {
      danger?: boolean;
      noCount?: boolean;
    } = {},
  ) => {
    const s = stats(key);
    const active = list === key;
    return (
      <li key={key}>
        <button
          type="button"
          onClick={() => onChoose(key)}
          className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition-colors md:min-h-9 ${active ? "bg-surface text-accent" : "text-zinc-300 hover:bg-surface/60"}`}
        >
          <span
            className={
              opts.danger && s.count > 0
                ? "text-red-400"
                : active
                  ? "text-accent"
                  : "text-zinc-500"
            }
          >
            {icon}
          </span>
          <span className="min-w-0 flex-1 truncate">
            {key.startsWith("project:") || key.startsWith("tag:")
              ? label
              : tx(label)}
          </span>
          {!opts.noCount && s.minutes > 0 && (
            <span className="text-[11px] tabular-nums text-zinc-600">
              {formatMinutes(s.minutes)}
            </span>
          )}
          {!opts.noCount && s.count > 0 && (
            <span
              className={`min-w-5 text-right text-xs tabular-nums ${opts.danger ? "text-red-400" : "text-zinc-500"}`}
            >
              {s.count}
            </span>
          )}
        </button>
      </li>
    );
  };
  const smart = (key: SmartListKey) => {
    const Icon = LIST_ICON[key] ?? ListChecks;
    const flag =
      key === "high"
        ? "fill-red-500 text-red-500"
        : key === "medium"
          ? "fill-coin text-coin"
          : key === "low"
            ? "fill-info text-info"
            : "";
    return item(
      key,
      SMART_LISTS.find((s) => s.key === key)!.label,
      <Icon className={`h-4 w-4 ${flag}`} />,
      {
        danger: key === "overdue",
        noCount: CLOSED_LISTS.includes(key),
      },
    );
  };
  return (
    <nav className="flex flex-col gap-4 text-sm" aria-label={tx("Task lists")}>
      <ul className="flex flex-col gap-0.5">
        {(
          ["today", "overdue", "tomorrow", "week", "next7", "inbox"] as const
        ).map(smart)}
      </ul>
      <ul className="flex flex-col gap-0.5 border-t border-line pt-3">
        {(["high", "medium", "low", "planned", "all"] as const).map(smart)}
      </ul>
      <div className="border-t border-line pt-3">
        <p className="mb-1 px-2.5 eyebrow">
          <LocaleText text={"Projects"} />
        </p>
        <ul className="flex flex-col gap-0.5">
          {projects.map((p) =>
            item(
              `project:${p.id}`,
              p.name,
              <Folder className="h-4 w-4" style={{ color: p.colorHex }} />,
            ),
          )}
        </ul>
        <form onSubmit={addProject} className="mt-1 flex gap-1.5 px-1">
          <input
            className="input py-1"
            placeholder={tx("New project")}
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            className="btn btn-ghost shrink-0 px-2"
            aria-label={tx("Add project")}
          >
            <Plus className="h-4 w-4" />
          </button>
        </form>
      </div>
      {tags.length > 0 && (
        <div className="border-t border-line pt-3">
          <p className="mb-1 px-2.5 eyebrow">
            <LocaleText text={"Tags"} />
          </p>
          <ul className="flex flex-col gap-0.5">
            {tags.map((tag) =>
              item(`tag:${tag}`, tag, <Hash className="h-4 w-4" />),
            )}
          </ul>
        </div>
      )}
      <ul className="flex flex-col gap-0.5 border-t border-line pt-3">
        {(["completed", "extinguished"] as const).map(smart)}
      </ul>
    </nav>
  );
}
function QuickAdd({
  list,
  today,
  projects,
  onCreated,
}: {
  list: ListKey;
  today: string;
  projects: Project[];
  onCreated: (t: Task) => void;
}) {
  const { t: tx, localeTag } = useLocale();
  const toast = useToast();
  const [title, setTitle] = useState("");
  const [icon, setIcon] = useState<string | null>(null);
  const [estimate, setEstimate] = useState(0);
  const [priority, setPriority] = useState(0);
  /** undefined = follow the list's default date; "" = explicitly no date. */
  const [day, setDay] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  // The date defaults from the list being viewed (Today → today, Tomorrow → tomorrow).
  const defaultDay =
    list === "today" || list === "next7" || list === "week"
      ? today
      : list === "tomorrow"
        ? addDays(today, 1)
        : "";
  const effectiveDay = day ?? defaultDay;
  const defaultPriority =
    list === "high" ? 3 : list === "medium" ? 2 : list === "low" ? 1 : 0;
  const shownPriority = priority || defaultPriority;
  const projectId = list.startsWith("project:") ? list.slice(8) : undefined;
  const listTag = list.startsWith("tag:") ? list.slice(4) : undefined;
  const target =
    projects.find((p) => p.id === projectId)?.name ??
    (listTag
      ? `#${listTag}`
      : (SMART_LISTS.find((s) => s.key === list)?.label ?? "Inbox"));
  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = parseQuickAdd(title);
    if (!parsed.title) return;
    setBusy(true);
    try {
      const res = await api<{
        task: Task;
      }>("/api/tasks", {
        body: {
          title: parsed.title,
          icon,
          status: "inbox",
          priority: parsed.priority ?? shownPriority,
          estimatedPomodoros: parsed.pomodoros ?? estimate,
          tags: Array.from(
            new Set([...parsed.tags, ...(listTag ? [listTag] : [])]),
          ),
          dueAt: effectiveDay ? dayToIso(effectiveDay) : undefined,
          projectId,
        },
      });
      onCreated(res.task);
      setTitle("");
      setIcon(null);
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
    <form onSubmit={submit} className="card flex flex-col gap-2 p-2.5 sm:p-3">
      <IconField value={icon} onChange={setIcon} compact>
        <div className="flex items-center gap-2">
          <input
            className="input border-transparent bg-transparent px-1 focus:border-transparent"
            placeholder={tx('Add task to "{name}"', { name: target })}
            value={title}
            maxLength={200}
            onFocus={() => setExpanded(true)}
            onChange={(e) => setTitle(e.target.value)}
            aria-label={tx("New task title")}
          />
          <button
            className="btn btn-primary shrink-0 px-3"
            disabled={busy || !title.trim()}
            aria-label={tx("Add task")}
          >
            <Check className="h-4 w-4" />
          </button>
        </div>
      </IconField>
      {(expanded || title) && (
        <div
          className="animate-fade flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2"
          data-no-swipe
        >
          <div className="flex w-full items-center gap-2">
            <span className="shrink-0 text-xs text-zinc-400">
              <LocaleText text={"Estimate"} />
            </span>
            <WheelPicker
              orientation="horizontal"
              ariaLabel={tx("Pomodoro estimate")}
              unit={<PomodoroIcon />}
              unitLabel="Pomodoro"
              itemSize={48}
              className="min-w-0 flex-1"
              value={estimate}
              options={ESTIMATE_OPTIONS}
              onChange={setEstimate}
            />
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:max-w-sm">
            <Segmented
              ariaLabel={tx("Due date")}
              size="sm"
              className="min-w-0 flex-1"
              value={quickDays.includes(effectiveDay) ? effectiveDay : ""}
              options={[
                { value: "", label: "None", title: "No date" },
                { value: quickDays[0]!, label: "Today" },
                { value: quickDays[1]!, label: "Tmrw", title: "Tomorrow" },
                { value: quickDays[2]!, label: "+7d", title: "Next week" },
              ]}
              onChange={setDay}
            />
            <input type="date" className="quick-date-picker" aria-label={tx("Choose due date")} value={effectiveDay} onChange={e=>setDay(e.target.value)} />
            <button
              type="button"
              onClick={() =>
                setPriority((p) => ((p || defaultPriority) + 1) % 4)
              }
              className={`tap rounded-md border border-line p-1.5 ${ps.text}`}
              title={`Priority: ${ps.label}`}
              aria-label={`Priority: ${ps.label}. Tap to change`}
            >
              <Flag className={`h-4 w-4 ${ps.flag}`} />
            </button>
          </div>
          {estimate > 0 && (
            <p className="w-full text-[11px] text-zinc-500">
              <LocaleText text={"Estimate: "} />
              {estimate} <PomodoroIcon /> · {formatMinutes(estimate * 25)}
            </p>
          )}
        </div>
      )}
    </form>
  );
}
const TaskRow = memo(function TaskRow({
  task: t,
  today,
  project,
  running,
  pending,
  onOpen,
  onComplete,
  onUndo,
  onFocus,
}: {
  task: Task;
  today: string;
  project?: Project;
  running: boolean;
  pending: boolean;
  onOpen: (task: Task) => void;
  onComplete: (task: Task) => void;
  onUndo: (task: Task) => void;
  onFocus: (task: Task) => void;
}) {
  const { t: tx, localeTag } = useLocale();
  const renders = useRef(0);
  renders.current += 1;
  const done = t.status === "completed";
  const burnt = t.status === "extinguished";
  const dueDay = t.dueAt ? localDay(t.dueAt) : null;
  const overdue = !done && !burnt && dueDay !== null && dueDay < today;
  const subtasks = t.subtasks as Subtask[];
  const subDone = subtasks.filter((s) => s.done).length;
  const style = PRIORITY_STYLE[t.priority] ?? PRIORITY_STYLE[0]!;
  return (
    <li
      data-task-id={t.id}
      data-render-revision={
        process.env.NODE_ENV === "development" ? renders.current : undefined
      }
      aria-busy={pending}
      className={`card lift flex items-center gap-1 pl-1 pr-1 ${running ? "card-active" : ""} ${done || burnt ? "opacity-60" : ""}`}
    >
      <button
        type="button"
        disabled={pending}
        onClick={() => (done ? onUndo(t) : burnt ? onOpen(t) : onComplete(t))}
        aria-label={`${tx(done ? "Undo completion" : "Complete task")}: ${t.title}`}
        className="tap flex shrink-0 items-center justify-center p-2"
      >
        <span
          className={`flex h-5 w-5 items-center justify-center rounded-md border-2 transition-colors ${style.ring} ${done ? "bg-accent" : "hover:bg-accent/20"}`}
        >
          {done && <Check className="animate-check h-3.5 w-3.5 text-base" />}
        </span>
      </button>
      <button
        type="button"
        onClick={() => onOpen(t)}
        className="flex min-h-14 min-w-0 flex-1 flex-col justify-center gap-0.5 py-2 text-left"
      >
        <span
          className={`flex min-w-0 items-center gap-1.5 truncate text-sm font-medium ${done ? "text-zinc-500 line-through" : "text-zinc-100"}`}
        >
          <ItemIcon icon={t.icon} className="text-[1rem]" />
          {t.isMit && (
            <Star className="mr-1 inline h-3.5 w-3.5 -translate-y-px fill-coin text-coin" />
          )}
          <span className="truncate">{t.title}</span>
        </span>
        <span className="task-row-meta flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-zinc-500">
          <PomodoroDots
            done={t.completedPomodoros}
            estimate={t.estimatedPomodoros}
          />
          <span className="task-row-xp whitespace-nowrap">+{effortBaseXp(t.effort as import("@habit-fire/core").Effort)} XP</span>
          {dueDay && (
            <span className={overdue ? "font-semibold text-red-400" : ""}>
              {relativeDayLabel(dueDay, today)}
            </span>
          )}
          {t.repeatRule && (
            <Repeat className="h-3 w-3" aria-label={tx("Repeats")} />
          )}
          {t.reminderAt && (
            <Bell className="h-3 w-3" aria-label={tx("Has reminder")} />
          )}
          {subtasks.length > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <ListChecks className="h-3 w-3" /> {subDone}/{subtasks.length}
            </span>
          )}
          {project && (
            <span style={{ color: project.colorHex }}>{project.name}</span>
          )}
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
          onClick={() => onFocus(t)}
          aria-label={
            running
              ? tx("Open timer")
              : tx("Start focus on {name}", { name: t.title })
          }
          className={`icon-btn shrink-0 rounded-full ${running ? "animate-pulse-soft text-accent" : ""}`}
        >
          {running ? (
            <Timer className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4" />
          )}
        </button>
      )}
    </li>
  );
});
