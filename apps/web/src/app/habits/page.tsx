"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Archive, ArchiveRestore, CalendarCheck, CalendarRange, Check, ChevronLeft, ChevronRight, Flame, LayoutGrid, List, Plus, Rows3, Trash2 } from "lucide-react";
import { WEEKDAYS, addDays, parseFrequencyRule, type Effort, type TraitKey, type WeekdayKey } from "@habit-fire/core";
import { Fold } from "@/components/ui/Fold";
import { AppShell } from "@/components/AppShell";
import { HabitDot } from "@/components/TodayHub";
import { MoodFace } from "@/components/lite/Mood";
import { Sheet } from "@/components/Sheet";
import { TraitPicker } from "@/components/traits/TraitPicker";
import { useToast } from "@/components/Toasts";
import { useConfirm } from "@/components/Confirm";
import { FOCUS_LOGGED_EVENT } from "@/components/focus/FocusProvider";
import { Segmented } from "@/components/ui/Segmented";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { IconField } from "@/components/ui/IconPicker";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { parseFlatIcon } from "@/components/ui/flatIcons";
import { HabitControls } from "@/components/habits/HabitControls";
import { ProgressPill } from "@/components/habits/HabitProgress";
const DayEditor = dynamic(() => import("@/components/habits/DayEditor").then((m) => m.DayEditor), { ssr: false });
import { DatePicker } from "@/components/ui/DatePicker";
import { setHabitDay, tickHabit, type DayChange } from "@/lib/habitActions";
import { HABIT_COLORS, MOOD_COLORS, habitColor, habitTitleColor } from "@/lib/palette";
import { datesBetween, dayKind, monthBlocks, periodRange, shiftAnchor, type DayKind, type Period } from "@/lib/history";
import { api, newKey, type CompletionResult, type Habit, type HistoryData, type QueueItem, type TodayState } from "@/lib/api";
import { useRewardFeedback } from "@/components/celebrate/useRewardFeedback";
import { usePeek } from "@/lib/usePeek";
import { useDataChanged } from "@/lib/dataEvents";
import { useI18n } from "@/lib/i18n";

type Layout = "cards" | "grid" | "list";
/** Week / month / year step through the calendar; custom is any range, several years included. */
type View = Period | "custom";
const PRESETS = [
  { key: "m3", days: 91 },
  { key: "y1", days: 365 },
  { key: "y2", days: 730 },
  { key: "all", days: 0 },
] as const;
const LAYOUT_KEY = "hf.habits.layout";
const TRACKING = ["binary", "counter", "pomodoro"] as const;
/** Counter targets on the dial: 1-100, then bigger round numbers. */
const COUNTER_TARGETS = (current: number) =>
  [...new Set([...numberRange(1, 100, 1, [current]), 150, 200, 250, 300, 500, 1000, 2000, 5000, 10000])].sort((a, b) => a - b);

/** A timestamp's calendar day on this device ("YYYY-MM-DD"). */
function logicalDay(iso: string | Date): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const MONDAY_FIRST = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/* ------------------------------------------------------------------ page */

/**
 * Habits, focus edition: every habit as a card with its days drawn as dots in its own colour,
 * for a week, a month or a year. A tap on the corner button checks it off for today; a tap on a
 * dot tells you that day. Few words: icons, numbers and colour.
 */
export default function HabitsPage() {
  const { m, fmt } = useI18n();
  const toast = useToast();
  const announce = useRewardFeedback();
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [history, setHistory] = useState<Record<number, HistoryData>>({});
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [today, setToday] = useState<string | null>(null);
  const [period, setPeriod] = useState<View>("year");
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null);
  const [anchor, setAnchor] = useState<string | null>(null);
  const [layout, setLayout] = useState<Layout>("grid");
  const [editing, setEditing] = useState<Habit | "new" | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAYOUT_KEY);
      if (saved === "cards" || saved === "grid" || saved === "list") setLayout(saved);
    } catch {
      /* storage blocked: keep the default */
    }
  }, []);
  const chooseLayout = (l: Layout) => {
    setLayout(l);
    try {
      localStorage.setItem(LAYOUT_KEY, l);
    } catch {
      /* ignore */
    }
  };

  const loadYear = useCallback(async (year: number) => {
    const d = await api<HistoryData>(`/api/history?year=${year}`);
    setHistory((h) => ({ ...h, [year]: d }));
    return d;
  }, []);

  const loadAll = useCallback(async () => {
    const [list, state] = await Promise.all([api<{ habits: Habit[] }>("/api/habits?archived=1"), api<TodayState>("/api/state")]);
    setHabits(list.habits);
    setQueue(state.queue.filter((q) => q.kind === "habit"));
    setToday(state.today);
    setAnchor((a) => a ?? state.today);
    return state.today;
  }, []);

  const refresh = useCallback(async () => {
    try {
      const t = await loadAll();
      // Today's check-ins live in this year's history; reload it (and the one on screen).
      const years = new Set([Number(t.slice(0, 4))]);
      if (anchor) years.add(Number(anchor.slice(0, 4)));
      await Promise.all([...years].map(loadYear));
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }, [loadAll, loadYear, anchor, toast]);

  // Last visit's habits and this year's history paint first; the loads below replace them.
  usePeek<{ habits: Habit[] }>("/api/habits?archived=1", (r) => setHabits((cur) => cur ?? r.habits));
  usePeek<TodayState>("/api/state", (s) => {
    setQueue((cur) => (cur.length ? cur : s.queue.filter((q) => q.kind === "habit")));
    setToday((cur) => cur ?? s.today);
    setAnchor((a) => a ?? s.today);
  });
  const thisYear = new Date().getFullYear();
  usePeek<HistoryData>(`/api/history?year=${thisYear}`, (d) => setHistory((h) => (h[thisYear] ? h : { ...h, [thisYear]: d })));

  useDataChanged(() => void refresh());
  useEffect(() => {
    loadAll().catch((e) => toast("error", (e as Error).message));
  }, [loadAll, toast]);

  useEffect(() => {
    const onLogged = () => void refresh();
    window.addEventListener(FOCUS_LOGGED_EVENT, onLogged);
    return () => window.removeEventListener(FOCUS_LOGGED_EVENT, onLogged);
  }, [refresh]);

  /** First day anything can be shown for: the oldest habit's first day. */
  const floor = useMemo(() => {
    const days = (habits ?? []).map((h) => logicalDay(h.createdAt));
    return days.length ? days.sort()[0]! : (today ?? "");
  }, [habits, today]);
  /** A custom range may start before the first habit (those days show as not tracked), up to ten years back. */
  const oldest = today ? `${Number(today.slice(0, 4)) - 10}-01-01` : "";
  const range = !anchor || !today ? null : period === "custom" ? (custom ?? { from: addDays(today, -90), to: today }) : periodRange(period, anchor);
  const years: number[] = [];
  if (range) for (let y = Number(range.from.slice(0, 4)); y <= Number(range.to.slice(0, 4)); y++) years.push(y);
  useEffect(() => {
    for (const y of years) if (!history[y]) loadYear(y).catch((e) => toast("error", (e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [years.join(","), loadYear]);

  /** Per habit: created-on date and all done dates in the loaded years. */
  const info = useMemo(() => {
    const map = new Map<string, { createdOn: string; done: Set<string>; values: Map<string, number> }>();
    for (const y of Object.values(history)) {
      for (const h of y.habits) {
        const e = map.get(h.id) ?? { createdOn: h.createdOn, done: new Set<string>(), values: new Map<string, number>() };
        h.done.forEach((d) => e.done.add(d));
        for (const [d, v] of Object.entries(h.values ?? {})) e.values.set(d, v);
        map.set(h.id, e);
      }
    }
    return map;
  }, [history]);
  const moods = useMemo(() => {
    const map = new Map<string, number>();
    for (const y of Object.values(history)) y.moods.forEach((x) => map.set(x.date, x.mood));
    return map;
  }, [history]);

  /** Tapping a day on a card: changes today or a past day, then reloads that day's year. */
  async function setDay(h: Habit, date: string, change: DayChange) {
    if (busy) return;
    setBusy(h.id);
    try {
      const res = await setHabitDay(h, date, change);
      toast("info", res.xp > 0 ? m.habits.checkedXp(h.title, res.xp) : m.habits.dayChanged(fmt.dayMonth(date)));
      await Promise.all([refresh(), loadYear(Number(date.slice(0, 4)))]);
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /** The tick: completes or undoes today. A counter / pomodoro tick fills the value to its target. */
  async function check(item: QueueItem) {
    if (busy) return;
    setBusy(item.id);
    navigator.vibrate?.(8);
    try {
      announce(await tickHabit(item, item.done, item.progressValue), today ?? undefined);
      await refresh();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  /** Value pill: step (delta) or type (value) today's counter value / pomodoros done. */
  async function changeValue(id: string, change: { delta: number } | { value: number }) {
    if (busy) return;
    setBusy(id);
    try {
      const res = await api<{ completion: CompletionResult | null }>(`/api/habits/${id}/progress`, { body: change });
      announce(res.completion, today ?? undefined);
      await refresh();
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const ready = habits && today && anchor && range && years.every((y) => history[y]);
  // Archived habits live in Settings; this tab shows only the ones in play.
  const visible = (habits ?? []).filter((h) => !h.isArchived);
  const label = !anchor || !range || period === "custom" ? "" : period === "year" ? anchor.slice(0, 4) : period === "month" ? fmt.monthYear(anchor.slice(0, 7)) : `${fmt.dayMonth(range.from)} – ${fmt.dayMonth(range.to)}`;
  const atEnd = !today || !range || range.to >= today;
  /** Custom range on / off: a round icon button at the end of the stepper row. */
  const customToggle = (
    <button
      type="button"
      className="stepper-btn shrink-0"
      data-on={period === "custom"}
      aria-pressed={period === "custom"}
      aria-label={m.habits.custom}
      title={m.habits.custom}
      onClick={() => {
        if (period !== "custom") return setPeriod("custom");
        setPeriod("year");
        if (today) setAnchor(today);
      }}
    >
      <CalendarRange className="h-[1.125rem] w-[1.125rem]" />
    </button>
  );
  /** The map kind: a custom range is drawn like a year, as week columns. */
  const mapPeriod: Period = period === "custom" ? "year" : period;
  const moodDates = range ? datesBetween(range.from, range.to).filter((d) => moods.has(d)) : [];

  const periodName = (p: string) => (p === "week" ? m.lite.week : p === "month" ? m.lite.month : m.lite.year);
  const layoutOptions = [
    ["cards", Rows3, m.lite.layoutCards],
    ["grid", LayoutGrid, m.lite.layoutGrid],
    ["list", List, m.lite.layoutList],
  ] as const;
  const curLayout = layoutOptions.find((o) => o[0] === layout) ?? layoutOptions[0];
  const CurLayoutIcon = curLayout[1];

  return (
    <AppShell>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <Fold folded={period !== "custom"} label={periodName(period)} chip={periodName(period)}>
          <div className="flex gap-1" role="tablist">
            {(["week", "month", "year"] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={period === p}
                className="chip-soft chip-tight"
                data-on={period === p}
                onClick={() => {
                  setPeriod(p);
                  if (today) setAnchor(today);
                }}
              >
                {periodName(p)}
              </button>
            ))}
          </div>
          </Fold>
          <Fold
            label={curLayout[2]}
            chip={<CurLayoutIcon className="h-4 w-4" />}
          >
          <div className="layout-tight flex rounded-full bg-surface p-0.5 shadow-[var(--shadow-soft)]" role="radiogroup">
            {layoutOptions.map(([l, Icon, name]) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={layout === l}
                aria-label={name}
                title={name}
                className="layout-btn"
                data-on={layout === l}
                onClick={() => chooseLayout(l)}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
          </Fold>
        </div>
        {period === "custom" && range && today ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-1">
            <div className="flex flex-1 flex-wrap justify-center gap-1" role="group" aria-label={m.habits.custom}>
              {PRESETS.map((p) => {
                // "All" starts at the oldest habit's first day.
                const f = p.days ? addDays(today, -(p.days - 1)) : floor;
                return (
                  <button key={p.key} type="button" className="chip-soft chip-tight" data-on={range.from === f && range.to === today} onClick={() => setCustom({ from: f, to: today })}>
                    {m.habits.presets[p.key]}
                  </button>
                );
              })}
            </div>
            {customToggle}
            </div>
            <div className="mx-auto grid w-full max-w-sm grid-cols-2 gap-2">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="meta">{m.habits.from}</span>
                <DatePicker label={m.habits.from} value={range.from} min={oldest} max={range.to} today={today} onChange={(d) => setCustom({ from: d, to: range.to })} />
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <span className="meta">{m.habits.to}</span>
                <DatePicker label={m.habits.to} value={range.to} min={range.from} max={today} today={today} align="right" onChange={(d) => setCustom({ from: range.from, to: d })} />
              </div>
            </div>
          </div>
        ) : (
        <div className="flex items-center gap-1">
          <span className="w-9 shrink-0" aria-hidden />
          <div className="flex flex-1 items-center justify-center gap-1">
          <button type="button" className="stepper-btn" onClick={() => anchor && setAnchor(shiftAnchor(mapPeriod, anchor, -1))} aria-label={m.lite.previous}>
            <ChevronLeft className="h-5 w-5" />
          </button>
          <span className="font-display min-w-[8rem] whitespace-nowrap text-center text-[15px] font-semibold capitalize text-zinc-100">{label}</span>
          <button type="button" className="stepper-btn" disabled={atEnd} onClick={() => anchor && setAnchor(shiftAnchor(mapPeriod, anchor, 1))} aria-label={m.lite.next}>
            <ChevronRight className="h-5 w-5" />
          </button>
          </div>
          {customToggle}
        </div>
        )}
      </div>

      {!ready ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="skeleton h-48" />
          <div className="skeleton h-48" />
        </div>
      ) : visible.length === 0 ? (
        <button type="button" onClick={() => setEditing("new")} className="card flex flex-col items-center gap-3 py-12 text-zinc-500">
          <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-zinc-700">
            <Plus className="h-6 w-6" />
          </span>
          <span className="text-sm font-medium">{m.lite.noHabits}</span>
        </button>
      ) : (
        <div className={layout === "list" ? "card flex flex-col p-1.5" : layout === "grid" ? "grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4" : "grid gap-3 lg:grid-cols-2"}>
          {visible.map((h) => {
            const hi = info.get(h.id) ?? { createdOn: today!, done: new Set<string>(), values: new Map<string, number>() };
            const props = {
              habit: h,
              createdOn: hi.createdOn,
              done: hi.done,
              item: queue.find((q) => q.id === h.id),
              busy: busy === h.id,
              range: range!,
              period: mapPeriod,
              values: hi.values ?? new Map<string, number>(),
              onDay: (date: string, c: DayChange) => setDay(h, date, c),
              today: today!,
              onCheck: check,
              onEdit: () => setEditing(h),
              onChange: (c: { delta: number } | { value: number }) => changeValue(h.id, c),
            };
            return layout === "list" ? <HabitRow key={h.id} {...props} /> : <HabitCard key={h.id} {...props} compact={layout === "grid"} />;
          })}
          {moodDates.length > 0 && layout !== "list" && (
            <MoodCard dates={moodDates} moods={moods} range={range!} period={mapPeriod} today={today!} />
          )}
        </div>
      )}

      {/* Room under the last card so the round button never covers it. */}
      <div className="h-16" aria-hidden />
      <OnBody>
      <button type="button" className="habit-fab" onClick={() => setEditing("new")} aria-label={m.lite.newHabit} title={m.lite.newHabit} data-no-swipe>
        <Plus className="h-6 w-6" strokeWidth={2.6} />
      </button>
      </OnBody>

      <HabitSheet
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={async () => {
          setEditing(null);
          await refresh();
        }}
      />
    </AppShell>
  );
}

/* ------------------------------------------------------------------ cards */

interface CardProps {
  habit: Habit;
  createdOn: string;
  done: Set<string>;
  item?: QueueItem;
  busy: boolean;
  range: { from: string; to: string };
  period: Period;
  today: string;
  onCheck: (item: QueueItem) => void;
  onEdit: () => void;
  onChange: (change: { delta: number } | { value: number }) => void;
  /** Counter value / pomodoros done per day. */
  values: Map<string, number>;
  onDay: (date: string, change: DayChange) => void;
}

function countRange(habit: Habit, createdOn: string, done: Set<string>, range: { from: string; to: string }, today: string) {
  let n = 0;
  let due = 0;
  for (const d of datesBetween(range.from, range.to < today ? range.to : today)) {
    const k = dayKind({ createdOn, frequencyRule: habit.frequencyRule }, done, d, today);
    if (k === "done") n++;
    if (k !== "off") due++;
  }
  return { n, pct: due ? Math.round((n / due) * 100) : 0 };
}

/** Corner button: "+" until today's check-in, a filled check after. Only for habits due today. */
function CheckButton({ item, busy, onCheck, color }: { item?: QueueItem; busy: boolean; onCheck: (i: QueueItem) => void; color: string }) {
  const { m } = useI18n();
  if (!item) return null;
  return (
    <button
      type="button"
      className="corner-check"
      data-on={item.done}
      data-tick={item.trackingType === "binary" || undefined}
      disabled={busy}
      style={{ "--hc": color } as CSSProperties}
      onClick={() => onCheck(item)}
      aria-pressed={item.done}
      aria-label={item.done ? m.today.undoItem(item.title) : m.today.completeItem(item.title)}
    >
      {/* Yes / No habits get a tick box; counters and pomodoros a "+" that adds one. */}
      {item.done || item.trackingType === "binary" ? <Check className="h-4 w-4" strokeWidth={3} /> : <Plus className="h-4 w-4" strokeWidth={2.6} />}
    </button>
  );
}

/** Counter / pomodoro habits due today: today's value as a pill (step it or type it). */
function ValuePill({ habit: h, item, busy, onChange, align }: Pick<CardProps, "habit" | "item" | "busy" | "onChange"> & { align?: "start" | "end" }) {
  if (!item || h.trackingType === "binary") return null;
  return (
    <ProgressPill
      habit={h}
      value={item.progressValue}
      done={item.done}
      busy={busy}
      align={align}
      onDelta={(delta) => onChange({ delta })}
      onSet={(value) => onChange({ value })}
    />
  );
}

/** Bottom row of a habit due today: status, − value +, tick. Archived or not-due habits have none. */
function Controls({
  habit: h,
  item,
  busy,
  onCheck,
  onChange,
  compact,
  align,
  lead,
}: Pick<CardProps, "habit" | "item" | "busy" | "onCheck" | "onChange"> & { compact?: boolean; align?: "start" | "end"; lead?: ReactNode }) {
  if (!item) return <div className="flex min-h-7 items-center">{lead}</div>;
  return (
    <HabitControls
      lead={lead}
      habit={h}
      value={item.progressValue}
      done={item.done}
      busy={busy}
      color={habitColor(h)}
      compact={compact}
      align={align}
      onTick={() => onCheck(item)}
      onDelta={(delta) => onChange({ delta })}
      onSet={(value) => onChange({ value })}
    />
  );
}

function HabitCard({ habit: h, createdOn, done, item, busy, range, period, today, onCheck, onEdit, onChange, values, onDay, compact }: CardProps & { compact?: boolean }) {
  const { m, fmt } = useI18n();
  const color = habitColor(h);
  const [picked, setPicked] = useState<string | null>(null);
  const { n, pct } = countRange(h, createdOn, done, range, today);
  const kindOf = (d: string) => dayKind({ createdOn, frequencyRule: h.frequencyRule }, done, d, today);

  return (
    <section className={`item-in card flex min-w-0 flex-col gap-3 ${compact ? "p-3" : "p-3.5"} sm:p-4 ${h.isArchived ? "opacity-70" : ""}`} style={{ "--hc": color } as CSSProperties}>
      <div className="flex items-center gap-2.5">
        {/* Icon + name drawn the same in the Cards and Grid layouts. */}
        <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 items-center gap-2 text-left sm:gap-2.5" aria-label={`${m.common.edit}: ${h.title}`}>
          <HabitDot icon={h.icon} title={h.title} on={false} size={32} />
          <span className="min-w-0">
            <span className="block line-clamp-2 text-[15px] font-semibold leading-tight max-sm:text-sm" style={{ color: habitTitleColor(h) }}>
              {h.title}
            </span>
            {/* Streak, % of target met and days done share the line under the name. */}
            <span className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-semibold tabular-nums">
              <span className="flex items-center gap-1" style={{ color: h.currentHabitStreak > 0 ? "var(--hc-ink)" : "var(--color-zinc-500)" }} title={m.lite.streak(h.currentHabitStreak)}>
                <Flame className="h-3 w-3" strokeWidth={2.6} />
                {h.currentHabitStreak}
              </span>
              <span className="text-zinc-500" title={m.lite.targetMet(pct)} aria-label={m.lite.targetMet(pct)}>{pct}%</span>
              <span className="flex items-center gap-1" style={{ color: "var(--hc-ink)" }} title={m.lite.daysDone(n)} aria-label={m.lite.daysDone(n)}>
                <CalendarCheck className="h-3 w-3" strokeWidth={2.4} />
                {n}
              </span>
            </span>
          </span>
        </button>
      </div>

      <DotMap period={period} range={range} today={today} color="var(--hc-fill)" kindOf={kindOf} picked={picked} onPick={setPicked} />

      {/* Bottom row: the status and the controls. Picking a day swaps in its editor. */}
      {picked ? (
        <div className="flex min-h-7 items-center justify-between gap-2 text-xs font-semibold tabular-nums">
          <DayEditor
            habit={h}
            date={picked}
            kind={kindOf(picked)}
            value={picked === today && item ? item.progressValue : (values.get(picked) ?? 0)}
            today={today}
            createdOn={createdOn}
            archived={h.isArchived}
            busy={busy}
            onChange={(c) => onDay(picked, c)}
          />
        </div>
      ) : (
        <Controls
          habit={h}
          item={item}
          busy={busy}
          onCheck={onCheck}
          onChange={onChange}
          compact={compact}
        />
      )}
    </section>
  );
}

function HabitRow({ habit: h, createdOn, done, item, busy, range, today, onCheck, onEdit, onChange }: CardProps) {
  const { m } = useI18n();
  const color = habitColor(h);
  const { n } = countRange(h, createdOn, done, range, today);
  return (
    <div className={`item-in flex items-center gap-3 rounded-2xl px-2 py-2 ${h.isArchived ? "opacity-70" : ""}`} style={{ "--hc": color } as CSSProperties}>
      <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`${m.common.edit}: ${h.title}`}>
        <HabitDot icon={h.icon} title={h.title} on={false} size={36} />
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold sm:text-sm" style={{ color: habitTitleColor(h) }}>{h.title}</span>
      </button>
      <ValuePill habit={h} item={item} busy={busy} onChange={onChange} align="end" />
      <span className="flex items-center gap-0.5 text-xs font-semibold tabular-nums text-zinc-500">
        <Flame className="h-3 w-3" strokeWidth={2.6} style={{ color: h.currentHabitStreak > 0 ? "var(--hc-ink)" : undefined }} />
        {h.currentHabitStreak}
      </span>
      <span className="w-9 text-right font-display text-sm font-bold tabular-nums" style={{ color: "var(--hc-ink)" }} title={m.lite.daysDone(n)}>
        {n}
      </span>
      <span className="flex w-9 justify-end">
        <CheckButton item={item} busy={busy} onCheck={(i) => (i.done || i.trackingType === "binary" ? onCheck(i) : onChange({ delta: 1 }))} color={color} />
      </span>
    </div>
  );
}

function MoodCard({ dates, moods, range, period, today }: { dates: string[]; moods: Map<string, number>; range: { from: string; to: string }; period: Period; today: string }) {
  const { m, fmt } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  const avg = Math.round(dates.reduce((a, d) => a + moods.get(d)!, 0) / dates.length);
  return (
    <section className="card flex min-w-0 flex-col gap-3 p-3.5 sm:p-4">
      <div className="flex items-center gap-2.5">
        <MoodFace mood={avg} size={32} />
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-zinc-50">{m.lite.mood}</span>
      </div>
      <DotMap
        period={period}
        range={range}
        today={today}
        color=""
        kindOf={(d) => (moods.has(d) ? MOOD_COLORS[moods.get(d)! - 1]! : "off")}
        picked={picked}
        onPick={setPicked}
      />
      <div className="flex min-h-5 items-center justify-between gap-2 text-xs font-semibold tabular-nums text-zinc-500">
        {picked ? (
          <span className="truncate font-medium text-zinc-400">
            <span className="capitalize">{fmt.weekdayDate(picked)}</span>
            {moods.has(picked) && ` · ${m.lite.moods[moods.get(picked)! - 1]}`}
          </span>
        ) : (
          <span />
        )}
        <span>{dates.length}</span>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ dot map */

/**
 * The period's days as dots. Week: one row of seven. Month: a Monday-first calendar.
 * Year: 53 week columns that scroll sideways, opened at the latest weeks.
 * `kindOf` returns a DayKind, or a colour for a custom-coloured dot (moods).
 */
function DotMap({
  period,
  range,
  today,
  color,
  kindOf,
  picked,
  onPick,
}: {
  period: Period;
  range: { from: string; to: string };
  today: string;
  color: string;
  kindOf: (date: string) => DayKind | string;
  picked: string | null;
  onPick: (d: string | null) => void;
}) {
  const { m, fmt } = useI18n();
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Open the year at today's week (or the end of a past year), again when the card changes width.
    const open = () => {
      const target = el.querySelector<HTMLElement>("[data-today]");
      if (!target) el.scrollLeft = el.scrollWidth;
      else el.scrollLeft += target.getBoundingClientRect().left - el.getBoundingClientRect().left - el.clientWidth + 40;
    };
    open();
    let width = el.clientWidth;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== width) {
        width = el.clientWidth;
        open();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [period, range.from, range.to]);

  const dot = (d: string, extra = "", label?: string) => {
    const k = kindOf(d);
    const custom = k !== "done" && k !== "missed" && k !== "off";
    return (
      <button
        key={d}
        type="button"
        className={`dot ${extra}`}
        data-kind={custom ? "custom" : k}
        data-picked={picked === d || undefined}
        data-today={d === today || undefined}
        style={k === "done" || custom ? ({ "--dot-fill": k === "done" ? color : k, background: "var(--dot-fill)" } as CSSProperties) : undefined}
        onClick={() => onPick(picked === d ? null : d)}
        aria-label={fmt.weekdayDate(d)}
        aria-pressed={picked === d}
      >
        {label}
      </button>
    );
  };

  if (period === "week") {
    return <div className="grid grid-cols-7 gap-1.5 sm:gap-2">{datesBetween(range.from, range.to).map((d) => dot(d, "dot-lg"))}</div>;
  }

  if (period === "month") {
    const lead = (new Date(`${range.from}T00:00:00Z`).getUTCDay() + 6) % 7;
    // Monday-first calendar: weekday letters on top, short cells with the day's number.
    return (
      <div className="month-cal grid grid-cols-7 gap-[3px] min-[400px]:gap-1 sm:gap-1.5">
        {MONDAY_FIRST.map((w) => (
          <span key={w} className="text-center text-[10px] leading-tight text-zinc-500">
            {m.weekdays.tiny[w]}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`l${i}`} />
        ))}
        {datesBetween(range.from, range.to).map((d) => dot(d, "dot-num", String(Number(d.slice(8)))))}
      </div>
    );
  }

  // Year / custom range: each month is its own block of week columns (Monday on top), so a month
  // shows exactly its own days: 28, 29, 30 or 31 dots. Longer than a calendar year: a row of year labels.
  const months = monthBlocks(range.from, range.to);
  const multiYear = range.from.slice(0, 4) !== range.to.slice(0, 4);
  return (
    <div ref={scroller} className="year-scroll no-scrollbar -mx-1 overflow-x-auto px-1" data-no-swipe>
      <div className="flex w-max gap-2">
        {months.map((mo, i) => {
          // The year over the first month, each January and each July, so a scrolled window always shows one.
          const yearStart = multiYear && (i === 0 || /-0[17]$/.test(mo.month)) ? mo.month.slice(0, 4) : null;
          return (
            <div key={mo.month} className="flex flex-col gap-[3px]">
              {multiYear && (
                <span className="h-3 w-0 overflow-visible whitespace-nowrap font-display text-[10px] font-bold leading-none text-zinc-300">{yearStart || ""}</span>
              )}
              <span className="h-3.5 w-0 overflow-visible whitespace-nowrap text-[9px] font-semibold leading-none text-zinc-500">{fmt.monthTiny(`${mo.month}-01`)}</span>
              <div className="flex gap-[3px]">
                {mo.cols.map((week, j) => (
                  <div key={j} className="flex flex-col gap-[3px]">
                    {week.map((d, r) => (d ? dot(d, "dot-sm") : <span key={r} className="dot-sm" />))}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ edit sheet */

interface FormState {
  title: string;
  icon: string | null;
  color: string | null;
  days: WeekdayKey[];
  trackingType: (typeof TRACKING)[number];
  /** The active mode's target. Each mode also keeps its own (below), so switching never mixes them. */
  targetValue: number;
  counterTarget: number;
  pomodoroTarget: number;
  /** Counter only: "glasses", "km"… (empty = plain count). */
  unit: string;
  minimumValue: number;
  effort: Effort;
  traits: TraitKey[];
  customTraits: string[];
  timeBucket: string;
  pomodoroMinutes: number;
  estimatedPomodoros: number;
}

const EMPTY: FormState = {
  title: "",
  icon: null,
  color: null,
  days: [...WEEKDAYS],
  trackingType: "binary",
  targetValue: 1,
  counterTarget: 1,
  pomodoroTarget: 4,
  unit: "",
  minimumValue: 0,
  effort: "medium",
  traits: [],
  customTraits: [],
  timeBucket: "anytime",
  pomodoroMinutes: 25,
  estimatedPomodoros: 0,
};

function toForm(h: Habit): FormState {
  return {
    title: h.title,
    icon: h.icon,
    // Older habits could have an icon colour besides the habit colour: the icon's wins, as on screen.
    color: h.color ?? (parseFlatIcon(h.icon)?.colorIndex ? habitColor({ id: h.id, icon: h.icon }) : null),
    days: parseFrequencyRule(h.frequencyRule),
    trackingType: (TRACKING as readonly string[]).includes(h.trackingType) ? (h.trackingType as FormState["trackingType"]) : "counter",
    targetValue: h.targetValue,
    counterTarget: h.trackingType === "counter" ? h.targetValue : h.counterTarget || 1,
    pomodoroTarget: h.trackingType === "pomodoro" ? h.targetValue : h.estimatedPomodoros || 4,
    unit: h.unit ?? "",
    minimumValue: h.minimumValue ?? 0,
    effort: h.effort as Effort,
    traits: h.traits as TraitKey[],
    customTraits: h.customTraits,
    timeBucket: h.timeBucket,
    pomodoroMinutes: h.pomodoroMinutes,
    estimatedPomodoros: h.estimatedPomodoros,
  };
}

/** New / edit habit: icon and name, colour, days, how it is measured. Archive and delete live here too. */
function HabitSheet({ editing, onClose, onSaved }: { editing: Habit | "new" | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const { m } = useI18n();
  const toast = useToast();
  const confirm = useConfirm();
  const [form, setForm] = useState<FormState>(EMPTY);
  const habit = editing && editing !== "new" ? editing : null;
  const formHue = form.color ?? (habit ? habitColor({ id: habit.id }) : null);

  useEffect(() => {
    if (editing) setForm(editing === "new" ? EMPTY : toForm(editing));
  }, [editing]);

  async function save(e?: FormEvent) {
    e?.preventDefault();
    if (!form.title.trim()) return;
    if (form.days.length === 0) return toast("error", m.habits.pickDay);
    const body = {
      title: form.title,
      icon: form.icon,
      color: form.color,
      frequencyRule: form.days.length === 7 ? "daily" : `days:${form.days.join(",")}`,
      trackingType: form.trackingType,
      targetValue: form.trackingType === "binary" ? 1 : Number(form.targetValue),
      // Kept in every mode (shown only for Counter), so switching away and back keeps it.
      unit: form.unit.trim() || null,
      minimumValue: form.minimumValue > 0 && form.minimumValue < form.targetValue ? form.minimumValue : null,
      effort: form.effort,
      traits: form.traits,
      customTraits: form.customTraits,
      timeBucket: form.timeBucket,
      pomodoroMinutes: Number(form.pomodoroMinutes),
      // The pomodoro target, kept while the habit is in another mode (the counter one is kept by the server).
      estimatedPomodoros: form.trackingType === "pomodoro" ? Number(form.targetValue) : Number(form.pomodoroTarget),
    };
    try {
      if (habit) await api(`/api/habits/${habit.id}`, { method: "PATCH", body });
      else await api("/api/habits", { body });
      await onSaved();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  async function setArchived(isArchived: boolean) {
    if (!habit) return;
    try {
      await api(`/api/habits/${habit.id}`, { method: "PATCH", body: { isArchived } });
      await onSaved();
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  async function remove() {
    if (!habit || !(await confirm(m.habits.confirmDelete(habit.title)))) return;
    try {
      await api(`/api/habits/${habit.id}`, { method: "DELETE" });
      await onSaved();
      toast("info", m.common.deleted);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  return (
    <Sheet
      open={editing !== null}
      stable
      onClose={onClose}
      title={habit ? m.habits.editHabit : m.lite.newHabit}
      footer={
        <div className="flex items-center gap-2">
          <button type="button" className="save-icon-btn" onClick={() => void save()} aria-label={m.common.save} title={m.common.save}>
            <Check className="h-5 w-5" strokeWidth={3} />
          </button>
          <span className="flex-1" />
          {habit && (
            <>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setArchived(!habit.isArchived)}
                aria-label={habit.isArchived ? m.common.restore : m.common.archive}
                title={habit.isArchived ? m.common.restore : m.common.archive}
              >
                {habit.isArchived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
              </button>
              <button type="button" className="icon-btn icon-btn-danger" onClick={remove} aria-label={m.common.delete} title={m.common.delete}>
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      }
    >
      <form onSubmit={save} className="flex flex-col gap-4 pb-2" style={formHue ? ({ "--hc": formHue } as CSSProperties) : undefined}>
        {/* One colour for the name and the icon: picked in the row below, the icon panel has none. */}
        <IconField value={form.icon} onChange={(icon) => setForm({ ...form, icon })} tone={formHue ? "var(--hc-ink)" : "currentColor"}>
          <input
            className="input"
            placeholder={m.habits.titlePlaceholder}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
            maxLength={160}
          />
        </IconField>

        <ColorPicker
          label={m.lite.color}
          colors={HABIT_COLORS}
          themed={false}
          value={form.color}
          onChange={(color) => setForm({ ...form, color })}
          builtIn={habit ? habitColor({ id: habit.id }) : "var(--color-zinc-400)"}
          onBuiltIn={() => setForm({ ...form, color: null })}
        />

        <TraitPicker value={form.traits} customValue={form.customTraits} onChange={(traits, customTraits) => setForm({ ...form, traits, customTraits })} hint={false} />

        <div className="seg" style={{ "--seg-cols": 7, "--seg-cols-wide": 7 } as CSSProperties} role="group" aria-label={m.habits.days} data-no-swipe>
          {WEEKDAYS.map((d) => {
            const on = form.days.includes(d);
            return (
              <button
                type="button"
                key={d}
                aria-pressed={on}
                onClick={() => setForm({ ...form, days: on ? form.days.filter((x) => x !== d) : [...form.days, d] })}
                aria-label={m.weekdays.long[d]}
                className={`seg-btn ${on ? "seg-on" : ""}`}
              >
                {m.weekdays.tiny[d]}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-1.5">
          <Segmented
            value={form.trackingType}
            ariaLabel={m.habits.mode}
            options={TRACKING.map((v) => ({ value: v, label: m.trackingShort[v], title: m.tracking[v] }))}
            onChange={(v) =>
              setForm({
                ...form,
                trackingType: v,
                minimumValue: 0,
                // Each mode brings back its own target: a counter's 8 glasses never become 8 pomodoros.
                targetValue: v === "binary" ? 1 : v === "pomodoro" ? form.pomodoroTarget : form.counterTarget,
              })
            }
          />
        </div>

        {form.trackingType === "counter" && (
          <div className="grid grid-cols-2 gap-3">
            <WheelPicker
              label={m.habits.targetCount}
              unit={form.unit.trim() || "×"}
              value={form.targetValue}
              options={numberOptions(COUNTER_TARGETS(form.targetValue))}
              onChange={(v) => setForm({ ...form, targetValue: v, counterTarget: v })}
            />
            <label className="flex flex-col gap-1">
              <span className="text-xs text-zinc-500">{m.habits.unit}</span>
              <input className="input" placeholder={m.habits.unitPlaceholder} value={form.unit} maxLength={16} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </label>
          </div>
        )}
        {form.trackingType === "pomodoro" && (
          <div className="grid grid-cols-2 gap-3">
            <WheelPicker
              label={m.habits.pomodoroCount}
              unit="×"
              value={form.targetValue}
              options={numberOptions(numberRange(1, 24, 1, [form.targetValue]))}
              onChange={(v) => setForm({ ...form, targetValue: v, pomodoroTarget: v })}
            />
            <WheelPicker
              label={m.habits.pomodoroLength}
              unit={m.common.min}
              value={form.pomodoroMinutes}
              options={numberOptions(numberRange(5, 120, 5, [form.pomodoroMinutes]))}
              onChange={(v) => setForm({ ...form, pomodoroMinutes: v })}
            />
          </div>
        )}
      </form>
    </Sheet>
  );
}

/** Renders on <body>: page wrappers animate with transforms, which would pin a fixed button to them. */
function OnBody({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? createPortal(children, document.body) : null;
}
