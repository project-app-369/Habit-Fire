"use client";

import { HabitTile } from "./HabitTile";
import { LoadingSkeleton } from "@/components/ui/LoadingSkeleton";
import { DotHeatmap, type DotValue } from "@/components/streaks/DotHeatmap";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Check,
  Flame,
  Minus,
  Plus,
  Play,
  Pencil,
  Archive,
  ArchiveRestore,
  Trash2,
  Rows3,
  LayoutGrid,
  List,
  ChevronLeft,
  ChevronRight,
  Save,
} from "lucide-react";
import { addDays, diffDays, isHabitDueOn, weekStartOf } from "@habit-fire/core";
import { api, newKey, type Habit, type TodayState } from "@/lib/api";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useToast } from "@/components/Toasts";
import { useFocus, FOCUS_LOGGED_EVENT } from "@/components/focus/FocusProvider";
import { refreshAppearance } from "@/components/Appearance";
import { ItemIcon } from "@/components/ui/IconPicker";
import { TraitChips } from "@/components/traits/TraitPicker";
import { Segmented } from "@/components/ui/Segmented";

type History = {
  today: string;
  from: string;
  to: string;
  completions: { habitId: string; date: string; isMinimum: boolean }[];
};
type Props = {
  habits: Habit[] | null;
  editing: boolean;
  refresh: () => Promise<void>;
  onEdit: (habit: Habit) => void;
  onArchive: (habit: Habit, archived: boolean) => Promise<void>;
  onRemove: (habit: Habit) => Promise<void>;
};

const PERIOD_KEY = "codex2.habits.period";
const LAYOUT_KEY = "codex2.habits.layout";
const PERIODS = ["week", "month", "year", "custom"];
const LAYOUTS = ["card", "grid", "list"];

function monthRange(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  const start = `${month}-01`;
  const next = new Date(`${start}T12:00:00Z`);
  if (Number.isNaN(next.getTime())) return null;
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { from: start, to: addDays(next.toISOString().slice(0, 10), -1) };
}

/** Moves a week/month/year anchor date by one period. */
function shiftAnchor(anchor: string, period: string, step: number) {
  if (!anchor) return anchor;
  if (period === "week") return addDays(anchor, step * 7);
  const d = new Date(`${anchor.slice(0, 7)}-01T12:00:00Z`);
  if (period === "month") d.setUTCMonth(d.getUTCMonth() + step);
  else d.setUTCFullYear(d.getUTCFullYear() + step);
  return d.toISOString().slice(0, 10);
}

function rangeIncludes(
  range: { from: string; to: string } | null,
  date: string,
) {
  return !!range && range.from <= date && date <= range.to;
}

function periodLabel(
  range: { from: string; to: string },
  period: string,
  localeTag: string,
) {
  const at = (date: string) => new Date(`${date}T12:00:00Z`);
  const fmt = (date: string, options: Intl.DateTimeFormatOptions) =>
    at(date).toLocaleDateString(localeTag, { timeZone: "UTC", ...options });
  if (period === "year") return range.from.slice(0, 4);
  if (period === "month")
    return fmt(range.from, { month: "long", year: "numeric" });
  const short = { day: "numeric", month: "numeric" } as const;
  return `${fmt(range.from, short)} – ${fmt(range.to, short)}/${range.to.slice(0, 4)}`;
}

export function HabitLibrary({
  habits,
  editing,
  refresh,
  onEdit,
  onArchive,
  onRemove,
}: Props) {
  const { t, localeTag } = useLocale();
  const toast = useToast();
  const focus = useFocus();
  const [selected, setSelected] = useState<string | null>(null);
  const linkedHabitOpened = useRef(false);
  useEffect(() => {
    if (!habits || linkedHabitOpened.current) return;
    linkedHabitOpened.current = true;
    const id = new URLSearchParams(window.location.search).get("habit");
    if (id && habits.some((h) => h.id === id)) setSelected(id);
  }, [habits]);
  const [archived, setArchived] = useState(false);
  const [period, setPeriodState] = useState("month");
  const [layout, setLayoutState] = useState("grid");
  // Remember the viewer's chosen period and layout on this device.
  useEffect(() => {
    try {
      const p = localStorage.getItem(PERIOD_KEY);
      const l = localStorage.getItem(LAYOUT_KEY);
      if (p && PERIODS.includes(p)) setPeriodState(p);
      if (l && LAYOUTS.includes(l)) setLayoutState(l);
    } catch {
      /* storage blocked: keep defaults */
    }
  }, []);
  const setPeriod = useCallback((next: string) => {
    setPeriodState(next);
    try {
      localStorage.setItem(PERIOD_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);
  const setLayout = useCallback((next: string) => {
    setLayoutState(next);
    try {
      localStorage.setItem(LAYOUT_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);
  const [anchor, setAnchor] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [history, setHistory] = useState<History | null>(null);
  const [state, setState] = useState<TodayState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const locks = useRef(new Set<string>());
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [optimistic, setOptimistic] = useState<Record<string, boolean>>({});
  const requestVersion = useRef(0);
  const handlers = useRef<{ check: (h: Habit) => void }>({ check: () => {} });
  const [revision, setRevision] = useState(0);
  const [progressInput, setProgressInput] = useState(1);
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const habit = habits?.find((h) => h.id === selected);
  const today = state?.today ?? history?.today ?? "";
  const range =
    period === "year" && anchor
      ? {
          from: `${anchor.slice(0, 4)}-01-01`,
          to: `${anchor.slice(0, 4)}-12-31`,
        }
      : period === "month"
        ? monthRange(anchor.slice(0, 7))
        : period === "week" && anchor
          ? { from: weekStartOf(anchor), to: addDays(weekStartOf(anchor), 6) }
          : period === "custom"
            ? { from, to }
            : null;
  const valid =
    range &&
    /^\d{4}-\d{2}-\d{2}$/.test(range.from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(range.to) &&
    range.from <= range.to &&
    diffDays(range.from, range.to) < 3660;
  const rangeFrom = valid ? range.from : "";
  const rangeTo = valid ? range.to : "";
  const activeRange = useRef({ from: rangeFrom, to: rangeTo });
  activeRange.current = { from: rangeFrom, to: rangeTo };

  // Bootstrap the user's effective day once. Changing the calendar range only
  // needs history, not another complete Today snapshot.
  useEffect(() => {
    let active = true;
    api<TodayState>("/api/state").then(next => {
      if (!active) return;
      setState(next);
      setAnchor(previous => previous || next.today);
      setFrom(previous => previous || addDays(next.today, -29));
      setTo(previous => previous || next.today);
    }).catch(e => {
      if (active) { setError(e.message); setLoading(false); }
    });
    return () => { active = false; };
  }, [revision]);

  useEffect(() => {
    if (!rangeFrom) { if (anchor) setLoading(false); return; }
    let active = true;
    const request = ++requestVersion.current;
    setLoading(true);
    setError("");
    const query = `?from=${rangeFrom}&to=${rangeTo}`;
    api<History>(`/api/habits/history${query}`)
      .then(data => {
        if (!active || request !== requestVersion.current) return;
        setHistory(data);
      })
      .catch((e) => {
        if (active) {
          setError(e.message);
          setHistory(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rangeFrom, rangeTo, anchor, revision]);
  useEffect(() => {
    if (selected && !editing) detailHeading.current?.focus();
  }, [selected, editing]);
  const back = () => {
    setSelected(null);
    requestAnimationFrame(() => trigger.current?.focus());
  };
  const reload = useCallback(async () => {
    const request = ++requestVersion.current;
    const current = activeRange.current;
    const query = current.from ? `?from=${current.from}&to=${current.to}` : "";
    const [, next, history] = await Promise.all([
      refresh(),
      api<TodayState>("/api/state"),
      api<History>(`/api/habits/history${query}`),
    ]);
    if (request === requestVersion.current) {
      setState(next);
      setHistory(history);
    }
    refreshAppearance();
  }, [refresh]);
  useEffect(() => {
    const update = () => {
      void reload().catch((e) => toast("error", e.message));
    };
    window.addEventListener(FOCUS_LOGGED_EVENT, update);
    return () => window.removeEventListener(FOCUS_LOGGED_EVENT, update);
  }, [reload, toast]);
  async function action(
    work: () => Promise<unknown>,
    target = selected ?? "library",
  ) {
    if (locks.current.has(target)) return;
    locks.current.add(target);
    setPending((previous) => new Set(previous).add(target));
    setBusy(true);
    try {
      await work();
      await reload();
    } catch (e) {
      toast("error", (e as Error).message);
      await reload().catch(() => {});
    } finally {
      locks.current.delete(target);
      setPending((previous) => {
        const next = new Set(previous);
        next.delete(target);
        return next;
      });
      setBusy(locks.current.size > 0);
    }
  }
  async function check(h: Habit) {
    const item = state?.queue.find((q) => q.kind === "habit" && q.id === h.id);
    if (!item || locks.current.has(h.id)) return;
    if (h.trackingType !== "binary" && !item.done) {
      setSelected(h.id);
      return;
    }
    setOptimistic((previous) => ({ ...previous, [h.id]: !item.done }));
    await action(
      () =>
        api("/api/completions", {
          method: item.done ? "DELETE" : "POST",
          body: {
            entityType: "habit",
            entityId: h.id,
            ...(item.done ? {} : { idempotencyKey: newKey() }),
          },
        }),
      h.id,
    );
    setOptimistic((previous) => {
      const next = { ...previous };
      delete next[h.id];
      return next;
    });
  }
  useLayoutEffect(() => {
    handlers.current.check = (h) => {
      void check(h);
    };
  });
  const checkHabit = useCallback((h: Habit) => handlers.current.check(h), []);
  const openHabit = useCallback(
    (h: Habit, button: HTMLButtonElement | null) => {
      trigger.current = button;
      setSelected(h.id);
      setNoteDraft(null);
      setProgressInput(h.trackingType === "duration" ? 5 : 1);
    },
    [],
  );
  const wasEditing = useRef(editing);
  useEffect(() => {
    if (wasEditing.current && !editing)
      void reload().catch((e) => toast("error", e.message));
    wasEditing.current = editing;
  }, [editing, reload, toast]);
  const dates =
    history && valid
      ? Array.from({ length: diffDays(range.from, range.to) + 1 }, (_, i) =>
          addDays(range.from, i),
        )
      : [];
  function calendar(h: Habit) {
    if (!valid || !history) return null;
    const completed = new Set(
      history.completions.filter((c) => c.habitId === h.id).map((c) => c.date),
    );
    const values = new Map<string, DotValue>(
      dates.map((date) => [
        date,
        {
          value: completed.has(date) ? 1 : 0,
          rest:
            !isHabitDueOn(h.frequencyRule, date) ||
            date < h.createdAt.slice(0, 10),
          detail: t(
            completed.has(date)
              ? "Completed"
              : date > today
                ? "Upcoming"
                : isHabitDueOn(h.frequencyRule, date) &&
                    date >= h.createdAt.slice(0, 10)
                  ? "Not completed"
                  : "Rest day",
          ),
        },
      ]),
    );
    return (
      <DotHeatmap
        from={range.from}
        to={range.to}
        today={today}
        values={values}
        scroll
        label={`${t("Habit history")}: ${h.title}`}
      />
    );
  }
  function checkButton(h: Habit) {
    const item = state?.queue.find((q) => q.kind === "habit" && q.id === h.id);
    const label = item?.done
      ? "Undo today's check-in"
      : h.trackingType === "binary"
        ? "Check in today"
        : "Log progress";
    return (
      <button
        type="button"
        disabled={busy || loading || !item || h.isArchived}
        className={`habit-check ${item?.done ? "is-done" : ""}`}
        aria-label={`${t(label)}: ${h.title}`}
        aria-pressed={!!item?.done}
        title={t(!item ? "Not scheduled today" : label)}
        onClick={() => void check(h)}
      >
        {item?.done ? (
          <Check size={20} />
        ) : h.trackingType === "binary" ? (
          <span className="habit-check-empty" />
        ) : (
          <Plus size={20} />
        )}
      </button>
    );
  }
  if (editing) return null;
  if (habit) {
    const item = state?.queue.find(
      (q) => q.kind === "habit" && q.id === habit.id,
    );
    const running =
      focus.timer?.target?.kind === "habit" &&
      focus.timer.target.id === habit.id;
    return (
      <section className="habit-detail flex flex-col gap-4">
        <button className="btn btn-ghost self-start" onClick={back}>
          <ArrowLeft size={18} />
          {t("Back to habits")}
        </button>
        <div className="card flex flex-col gap-4 p-4">
          <div className="flex items-center gap-3">
            <ItemIcon icon={habit.icon} />
            <h2
              ref={detailHeading}
              tabIndex={-1}
              className="min-w-0 flex-1 break-words font-semibold"
            >
              {habit.title}
            </h2>
            {checkButton(habit)}
          </div>
          <TraitChips traits={habit.traits} showNames />
          <p className="meta flex items-center gap-2">
            <Flame size={16} />
            {habit.currentHabitStreak} {t("day streak")} · {t(habit.timeBucket)}
          </p>
          <form
            className="habit-notes"
            onSubmit={(e) => {
              e.preventDefault();
              const notes = noteDraft ?? habit.notes ?? "";
              void action(async () => {
                await api(`/api/habits/${habit.id}`, {
                  method: "PATCH",
                  body: { notes },
                });
                setNoteDraft(null);
                toast("info", "Note saved");
              });
            }}
          >
            <label className="journey-field">
              {t("Notes")}
              <textarea
                className="input min-h-20"
                maxLength={5000}
                value={noteDraft ?? habit.notes ?? ""}
                placeholder={t("Notes for this habit")}
                onChange={(e) => setNoteDraft(e.target.value)}
              />
            </label>
            {noteDraft !== null && noteDraft !== (habit.notes ?? "") && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={busy}
                >
                  <Save size={16} />
                  {t("Save note")}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setNoteDraft(null)}
                >
                  {t("Cancel")}
                </button>
              </div>
            )}
          </form>
          {habit.trackingType !== "binary" && !habit.isArchived && (
            <div className="flex flex-col gap-2">
              <span className="meta">
                {t("Today's progress")}: {item?.progressValue ?? 0}/
                {habit.targetValue}{" "}
                {habit.trackingType === "duration"
                  ? t("min")
                  : habit.trackingType === "pomodoro"
                    ? "Pomodoro"
                    : habit.unit || t("times")}
              </span>
              {habit.trackingType === "pomodoro" && (
                <span className="meta">
                  {habit.targetValue} × {habit.pomodoroMinutes} {t("min")}
                </span>
              )}
              <label className="journey-field">
                {t("Amount to log")}
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={100000}
                  value={progressInput}
                  onChange={(e) => setProgressInput(Number(e.target.value))}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  className="btn btn-ghost"
                  disabled={
                    busy ||
                    loading ||
                    !item ||
                    item.progressValue <= 0 ||
                    !Number.isInteger(progressInput) ||
                    progressInput <= 0
                  }
                  onClick={() =>
                    void action(() =>
                      api(`/api/habits/${habit.id}/progress`, {
                        body: { delta: -progressInput },
                      }),
                    )
                  }
                >
                  <Minus size={16} />
                  {t("Remove progress")}
                </button>
                <button
                  className="btn btn-primary"
                  disabled={
                    busy ||
                    loading ||
                    !item ||
                    item.done ||
                    !Number.isInteger(progressInput) ||
                    progressInput <= 0 ||
                    progressInput > 100000
                  }
                  onClick={() =>
                    void action(() =>
                      api(`/api/habits/${habit.id}/progress`, {
                        body: { delta: progressInput },
                      }),
                    )
                  }
                >
                  <Plus size={16} />
                  {t("Log progress")}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={
                    busy ||
                    !item ||
                    !Number.isInteger(progressInput) ||
                    progressInput < 0 ||
                    progressInput > 100000
                  }
                  onClick={() =>
                    void action(() =>
                      api(`/api/habits/${habit.id}/progress`, {
                        body: {
                          delta: progressInput - (item?.progressValue ?? 0),
                        },
                      }),
                    )
                  }
                >
                  {t("Set value")}
                </button>
              </div>
            </div>
          )}
          {!item && !habit.isArchived && (
            <p className="meta">{t("Not scheduled today")}</p>
          )}
          <div className="flex flex-wrap gap-2">
            {!habit.isArchived && (
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={() =>
                  running
                    ? focus.setSheetOpen(true)
                    : focus.start(
                        { kind: "habit", id: habit.id, title: habit.title },
                        habit.pomodoroMinutes,
                      )
                }
              >
                <Play size={16} />
                {t(running ? "Open timer" : "Start focus")}
              </button>
            )}
            <button
              className="btn btn-ghost"
              disabled={busy}
              onClick={() => onEdit(habit)}
            >
              <Pencil size={16} />
              {t("Edit habit")}
            </button>
            <button
              className="btn btn-ghost"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  await onArchive(habit, !habit.isArchived);
                  setSelected(null);
                })
              }
            >
              {habit.isArchived ? (
                <ArchiveRestore size={16} />
              ) : (
                <Archive size={16} />
              )}
              {t(habit.isArchived ? "Restore" : "Archive")}
            </button>
            <button
              className="btn btn-ghost text-red-400"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  await onRemove(habit);
                })
              }
            >
              <Trash2 size={16} />
              {t("Delete")}
            </button>
          </div>
        </div>
        <div className="card p-4">
          <h3 className="mb-3 font-semibold">{t("Habit history")}</h3>
          {loading ? (
            <p role="status">{t("Loading…")}</p>
          ) : error ? (
            <p role="alert">{error}</p>
          ) : (
            calendar(habit)
          )}
        </div>
      </section>
    );
  }
  const visible = (habits ?? []).filter(
    (h) =>
      h.isArchived === archived &&
      (!rangeTo || h.createdAt.slice(0, 10) <= rangeTo),
  );
  return (
    <section className="habit-library-page flex min-w-0 flex-col gap-4">
      <div className="card habit-filters p-3">
        <div className="habit-toolbar">
          {" "}
          <Segmented
            ariaLabel={t("Period")}
            value={period}
            size="sm"
            options={[
              { value: "week", label: "Week" },
              { value: "month", label: "Month" },
              { value: "year", label: "Year" },
            ]}
            onChange={setPeriod}
          />
          <div
            className="habit-layout-picker"
            role="group"
            aria-label={t("Layout")}
          >
            {[
              { key: "card", label: "Cards", Icon: Rows3 },
              { key: "grid", label: "Grid", Icon: LayoutGrid },
              { key: "list", label: "List", Icon: List },
            ].map(({ key, label, Icon }) => (
              <button
                key={key}
                type="button"
                aria-label={t(label)}
                title={t(label)}
                aria-pressed={layout === key}
                onClick={() => setLayout(key)}
              >
                <Icon size={20} />
                <span className="sr-only">{t(label)}</span>
              </button>
            ))}
          </div>
        </div>
        {period === "custom" ? (
          <div className="habit-filter-dates">
            <label className="journey-field">
              {t("From")}
              <input
                className="input"
                type="date"
                value={from}
                max={to}
                onInput={(e) => setFrom(e.currentTarget.value)}
              />
            </label>
            <label className="journey-field">
              {t("To")}
              <input
                className="input"
                type="date"
                value={to}
                min={from}
                onInput={(e) => setTo(e.currentTarget.value)}
              />
            </label>
          </div>
        ) : (
          <div className="habit-period-nav">
            <button
              type="button"
              className="habit-period-step"
              aria-label={t("Previous period")}
              disabled={!anchor}
              onClick={() => setAnchor(shiftAnchor(anchor, period, -1))}
            >
              <ChevronLeft size={18} />
            </button>
            <span className="habit-period-label" aria-live="polite">
              {valid ? periodLabel(range, period, localeTag) : ""}
            </span>
            <button
              type="button"
              className="habit-period-step"
              aria-label={t("Next period")}
              disabled={!anchor}
              onClick={() => setAnchor(shiftAnchor(anchor, period, 1))}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
        <div className="habit-filter-foot">
          <button
            type="button"
            className="habit-custom-action"
            aria-pressed={period === "custom"}
            onClick={() => setPeriod(period === "custom" ? "month" : "custom")}
          >
            {t("Custom")}
          </button>
          <label className="habit-archived-toggle">
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => setArchived(e.target.checked)}
            />
            {t("Archived habits")}
          </label>
          {today && anchor && !rangeIncludes(range, today) && (
            <button
              type="button"
              className="text-sm text-accent"
              onClick={() => setAnchor(today)}
            >
              {t("Today")}
            </button>
          )}
        </div>
      </div>
      {!valid && anchor && (
        <p className="meta" role="alert">
          {t("Choose a valid period of up to 3660 days")}
        </p>
      )}
      {error && (
        <div role="alert" className="card p-3">
          {error}
          <button
            className="btn btn-ghost"
            onClick={() => setRevision((r) => r + 1)}
          >
            {t("Retry")}
          </button>
        </div>
      )}
      {loading || habits === null ? (
        <LoadingSkeleton variant="habits" layout={layout} period={period} />
      ) : (
        valid &&
        !error && (
          <>
            <p className="meta secondary-guidance">
              {t("Tap a habit for details. Check-ins apply to today.")}
            </p>
            {!visible.length && (
              <div className="card p-5 text-sm">
                {t("No habits in this period")}
              </div>
            )}
            <ul className={`habit-library habit-library-${layout}`}>
              {visible.map((h) => {
                const item = state?.queue.find(
                  (q) => q.kind === "habit" && q.id === h.id,
                );
                let completions = (history?.completions ?? [])
                  .filter((c) => c.habitId === h.id)
                  .map((c) => c.date);
                if (
                  optimistic[h.id] !== undefined &&
                  today >= rangeFrom &&
                  today <= rangeTo
                )
                  completions = [
                    ...completions.filter((date) => date !== today),
                    ...(optimistic[h.id] ? [today] : []),
                  ];
                return (
                  <HabitTile
                    key={h.id}
                    habit={h}
                    awardedXp={item?.xpAwarded}
                    layout={layout}
                    from={rangeFrom}
                    to={rangeTo}
                    today={today}
                    completionDates={completions.sort().join(",")}
                    done={optimistic[h.id] ?? !!item?.done}
                    scheduled={!!item}
                    pending={pending.has(h.id)}
                    onOpen={openHabit}
                    onCheck={checkHabit}
                  />
                );
              })}
            </ul>
            {layout === "card" && (
              <p className="meta">
                {t("Completed")} ·{" "}
                {t("Rest days are dimmed. Future dates are outlined.")}
              </p>
            )}
          </>
        )
      )}
    </section>
  );
}
