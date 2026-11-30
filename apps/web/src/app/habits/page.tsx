"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { CalendarCheck, Check, ChevronLeft, ChevronRight, Clock, Flame, LayoutGrid, List, Plus, Rows3 } from "lucide-react";
import { addDays } from "@habit-fire/core";
import { AppShell } from "@/components/AppShell";
import { SubNav } from "@/components/SubNav";
import { Sheet } from "@/components/Sheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { ItemIcon } from "@/components/ui/IconPicker";
import { TraitChips } from "@/components/traits/TraitPicker";
import { EMPTY, HabitForm, frequencyLabel } from "@/components/habits/HabitForm";
import { ProgressPill, habitHue } from "@/components/habits/HabitProgress";
import { useHabits } from "@/components/habits/useHabits";
import { localDay } from "@/components/tasks/taskUi";
import { datesBetween, dayKind, periodRange, shiftAnchor, type DayKind, type Period } from "@/lib/history";
import { isMeasured } from "@/lib/habitActions";
import type { Habit } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

type Layout = "cards" | "grid" | "list";
const LAYOUTS: { key: Layout; icon: typeof Rows3 }[] = [
  { key: "cards", icon: Rows3 },
  { key: "grid", icon: LayoutGrid },
  { key: "list", icon: List },
];
const STORE = "hf_habits_view";
/** Days of history loaded: this year and last, for the year view and its arrows. */
const HISTORY_DAYS = 800;

/** Remembered per browser: a viewing convenience, not account data. */
function readView(): { layout: Layout; period: Period } {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "{}");
    return {
      layout: ["cards", "grid", "list"].includes(v.layout) ? v.layout : "cards",
      period: ["week", "month", "year"].includes(v.period) ? v.period : "week",
    };
  } catch {
    return { layout: "cards", period: "week" };
  }
}

/**
 * Habits page: Week / Month / Year chips and a
 * cards / grid / list switch on top, a period stepper, and each habit with its days as dots.
 * Tapping a habit opens its detail page; only the tick (or the value pill) records anything.
 * The round button at the bottom right adds a habit.
 */
export default function HabitsPage() {
  const { habits, today, doneOf, doneToday, streakOf, toggle, change, valueOf, busy, load } = useHabits(HISTORY_DAYS);
  const { m, fmt } = useI18n();
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [layout, setLayout] = useState<Layout>("cards");
  const [period, setPeriod] = useState<Period>("week");
  const [anchor, setAnchor] = useState<string | null>(null);

  useEffect(() => {
    const v = readView();
    setLayout(v.layout);
    setPeriod(v.period);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ layout, period }));
    } catch {
      /* private mode: the view just isn't remembered */
    }
  }, [layout, period]);
  useEffect(() => {
    if (today && !anchor) setAnchor(today);
  }, [today, anchor]);

  const range = anchor ? periodRange(period, anchor) : null;
  const visible = (habits ?? []).filter((h) => h.isArchived === showArchived);
  const label = !anchor || !range ? "" : period === "year" ? anchor.slice(0, 4) : period === "month" ? fmt.monthYear(anchor.slice(0, 7)) : `${fmt.dayMonth(range.from)} – ${fmt.dayMonth(range.to)}`;
  const atEnd = !today || !range || range.to >= today;
  const earliest = today ? addDays(today, -(HISTORY_DAYS - 1)) : "";
  const atStart = !range || range.from <= earliest;

  return (
    <AppShell>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1" role="tablist" aria-label={m.habits.period}>
            {(["week", "month", "year"] as const).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={period === p}
                className="chip-soft px-3.5"
                data-on={period === p}
                onClick={() => {
                  setPeriod(p);
                  if (today) setAnchor(today);
                }}
              >
                {p === "week" ? m.habits.week : p === "month" ? m.habits.month : m.habits.year}
              </button>
            ))}
          </div>
          <div className="layout-group" role="radiogroup" aria-label={m.habits.layout}>
            {LAYOUTS.map(({ key, icon: Icon }) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={layout === key}
                aria-label={m.habits.layouts[key]}
                title={m.habits.layouts[key]}
                className="layout-btn"
                data-on={layout === key}
                onClick={() => setLayout(key)}
              >
                <Icon className="h-4 w-4" />
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SubNav
            label={m.habits.status}
            items={[
              { key: "active", label: m.habits.active, count: (habits ?? []).filter((h) => !h.isArchived).length },
              { key: "archived", label: m.habits.archived, count: (habits ?? []).filter((h) => h.isArchived).length },
            ]}
            value={showArchived ? "archived" : "active"}
            onChange={(k) => setShowArchived(k === "archived")}
          />
          <div className="flex items-center gap-0.5">
            <button type="button" className="stepper-btn" disabled={atStart} onClick={() => anchor && setAnchor(shiftAnchor(period, anchor, -1))} aria-label={m.habits.prevPeriod}>
              <ChevronLeft className="h-5 w-5" />
            </button>
            <span className="font-display min-w-[8.5rem] text-center text-sm font-semibold capitalize text-zinc-100">{label}</span>
            <button type="button" className="stepper-btn" disabled={atEnd} onClick={() => anchor && setAnchor(shiftAnchor(period, anchor, 1))} aria-label={m.habits.nextPeriod}>
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>

      {habits === null || !today || !range ? (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="skeleton h-48" />
          <div className="skeleton h-48" />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState glyph={showArchived ? "scroll" : "repeat"} title={showArchived ? m.habits.noArchived : m.habits.startFirst}>
          {showArchived ? m.habits.noArchivedBody : m.habits.startFirstBody}
        </EmptyState>
      ) : (
        <ul className={layout === "list" ? "card flex flex-col p-1.5" : layout === "grid" ? "grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3" : "grid gap-3 lg:grid-cols-2"}>
          {visible.map((h) => {
            const props: ItemProps = {
              habit: h,
              color: habitHue(h),
              done: doneOf(h.id),
              checked: doneToday(h.id),
              value: valueOf(h),
              streak: streakOf(h),
              busy: busy === h.id,
              range,
              period,
              today,
              onCheck: () => toggle(h),
              onDelta: (delta) => change(h, { delta }),
              onSet: (value) => change(h, { value }),
            };
            return layout === "list" ? <HabitRow key={h.id} {...props} /> : <HabitCard key={h.id} {...props} compact={layout === "grid"} />;
          })}
        </ul>
      )}

      {/* Room under the last item so the floating button never covers it. */}
      <div className="h-16" aria-hidden />
      <OnBody>
      <div className="layout-fab" data-no-swipe>
        <button
          type="button"
          aria-label={m.habits.fab}
          title={m.habits.fab}
          onClick={() => setCreating(true)}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-[var(--on-accent)] shadow-lg shadow-black/40 transition-transform active:scale-90"
        >
          <Plus className="h-6 w-6" strokeWidth={2.6} />
        </button>
      </div>
      </OnBody>

      <Sheet open={creating} onClose={() => setCreating(false)} title={m.habits.newHabit}>
        {creating && (
          <HabitForm
            habitId={null}
            initial={EMPTY}
            bare
            onCancel={() => setCreating(false)}
            onSaved={() => {
              setCreating(false);
              void load();
            }}
          />
        )}
      </Sheet>
    </AppShell>
  );
}

interface ItemProps {
  habit: Habit;
  color: string;
  done: Set<string>;
  checked: boolean;
  value: number;
  streak: number;
  busy: boolean;
  range: { from: string; to: string };
  period: Period;
  today: string;
  onCheck: () => void;
  onDelta: (delta: number) => void;
  onSet: (value: number) => void;
}

const createdOnOf = (h: Habit) => localDay(h.createdAt);

/** Done days, due days and the best run inside the range (up to today). */
function rangeStats(h: Habit, done: Set<string>, range: { from: string; to: string }, today: string) {
  const createdOn = createdOnOf(h);
  let n = 0;
  let due = 0;
  let run = 0;
  let best = 0;
  for (const d of datesBetween(range.from, range.to < today ? range.to : today)) {
    const k = dayKind({ createdOn, frequencyRule: h.frequencyRule }, done, d, today);
    if (k === "done") {
      n++;
      run++;
      best = Math.max(best, run);
    } else if (k === "missed" && d !== today) run = 0;
    if (k !== "off") due++;
  }
  return { n, due, best, pct: due ? Math.round((n / due) * 100) : 0 };
}

/** Corner tick: "+" until today counts, a filled check after. Archived habits have none. */
function CornerCheck({ habit, checked, busy, onCheck, color }: { habit: Habit; checked: boolean; busy: boolean; onCheck: () => void; color: string }) {
  const m = useI18n().m;
  if (habit.isArchived) return null;
  const label = checked ? m.habits.uncheck(habit.title) : m.habits.check(habit.title);
  return (
    <button
      type="button"
      className="corner-check"
      data-on={checked}
      disabled={busy}
      style={{ "--hc": color } as CSSProperties}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onCheck();
      }}
      aria-pressed={checked}
      aria-label={label}
      title={label}
    >
      {checked ? <Check className="h-4 w-4" strokeWidth={3} /> : <Plus className="h-4 w-4" strokeWidth={2.6} />}
    </button>
  );
}

function IconDisc({ habit, size }: { habit: Habit; size: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: "color-mix(in srgb, var(--hc) 18%, var(--surface))", color: "var(--hc-ink)", fontSize: size * 0.5 }}
    >
      {habit.icon ? <ItemIcon icon={habit.icon} className={habit.isArchived ? "opacity-50 grayscale" : ""} /> : <span className="font-display font-bold">{Array.from(habit.title.trim())[0]?.toLocaleUpperCase()}</span>}
    </span>
  );
}

function HabitCard({ habit: h, color, done, checked, value, streak, busy, range, period, today, onCheck, onDelta, onSet, compact }: ItemProps & { compact?: boolean }) {
  const { m, fmt } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  const { n, due, best, pct } = rangeStats(h, done, range, today);
  const createdOn = createdOnOf(h);
  const kindOf = (d: string) => dayKind({ createdOn, frequencyRule: h.frequencyRule }, done, d, today);
  const pickedKind = picked ? kindOf(picked) : null;
  const measured = isMeasured(h) && !h.isArchived;

  return (
    <li className="min-w-0">
      <section className={`card flex h-full min-w-0 flex-col gap-3 ${compact ? "p-3" : "p-3.5"} sm:p-4 ${h.isArchived ? "opacity-70" : ""}`} style={{ "--hc": color } as CSSProperties}>
        <div className="flex items-start gap-2.5">
          <Link href={`/habits/${h.id}`} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
            <span className={compact ? "max-sm:hidden" : ""}>
              <IconDisc habit={h} size={compact ? 32 : 38} />
            </span>
            <span className="min-w-0">
              <span className={`block font-semibold leading-tight text-zinc-50 ${compact ? "line-clamp-2 text-sm" : "truncate text-[15px]"}`}>
                {compact && h.icon && (
                  <span className="mr-1 sm:hidden">
                    <ItemIcon icon={h.icon} />
                  </span>
                )}
                {h.title}
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold tabular-nums">
                <span className="flex items-center gap-0.5" style={{ color: streak > 0 ? "var(--hc-ink)" : "var(--color-zinc-500)" }} title={m.habits.streak(streak)}>
                  <Flame className="h-3 w-3" strokeWidth={2.6} />
                  {streak}
                </span>
                {!compact && (
                  <>
                    <span className="font-medium text-zinc-500">{frequencyLabel(m, h.frequencyRule)}</span>
                    {h.timeBucket !== "anytime" && (
                      <span className="flex items-center gap-0.5 font-medium text-zinc-500">
                        <Clock className="h-3 w-3" />
                        {m.buckets[h.timeBucket as keyof typeof m.buckets]}
                      </span>
                    )}
                    <TraitChips traits={h.traits} customTraits={h.customTraits} size={12} />
                  </>
                )}
              </span>
            </span>
          </Link>
          <CornerCheck habit={h} checked={checked} busy={busy} onCheck={onCheck} color={color} />
        </div>

        {measured && (
          <div className="-mt-1 flex items-center gap-2">
            <ProgressPill habit={h} value={value} done={checked} busy={busy} color={color} onDelta={onDelta} onSet={onSet} />
            {!compact && (
              <span className="truncate text-xs text-zinc-500">{checked ? m.habits.reached : m.habits.left(Math.max(0, h.targetValue - value))}</span>
            )}
          </div>
        )}

        <DotMap period={period} range={range} today={today} color="var(--hc-fill)" kindOf={kindOf} picked={picked} onPick={setPicked} />

        <div className="mt-auto flex min-h-5 items-center justify-between gap-2 text-xs font-semibold tabular-nums">
          {picked ? (
            <span className="truncate font-medium text-zinc-400">
              <span className="capitalize">{fmt.weekdayDate(picked)}</span> ·{" "}
              <span style={pickedKind === "done" ? { color: "var(--hc-ink)" } : undefined}>
                {pickedKind === "done" ? m.habits.dayDone : pickedKind === "missed" ? m.habits.dayMissed : m.habits.dayOff}
              </span>
            </span>
          ) : (
            <span className="flex min-w-0 items-center gap-2 text-zinc-500">
              <span title={m.habits.statRate}>{pct}%</span>
              {!compact && <span className="truncate font-medium">{m.habits.doneOfDue(n, due)}</span>}
              {!compact && best > 1 && <span className="truncate font-medium">· {m.habits.statBest} {best}</span>}
            </span>
          )}
          <span className="flex shrink-0 items-center gap-1" style={{ color: "var(--hc-ink)" }} title={m.habits.daysDone(n)} aria-label={m.habits.daysDone(n)}>
            <CalendarCheck className="h-3.5 w-3.5" strokeWidth={2.4} />
            {n}
          </span>
        </div>
      </section>
    </li>
  );
}

function HabitRow({ habit: h, color, done, checked, value, streak, busy, range, today, onCheck, onDelta, onSet }: ItemProps) {
  const m = useI18n().m;
  const { n } = rangeStats(h, done, range, today);
  return (
    <li className={`flex items-center gap-2.5 rounded-2xl px-2 py-2 ${h.isArchived ? "opacity-70" : ""}`} style={{ "--hc": color } as CSSProperties}>
      <Link href={`/habits/${h.id}`} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <IconDisc habit={h} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-zinc-100">{h.title}</span>
          <span className="block truncate text-xs text-zinc-500">{frequencyLabel(m, h.frequencyRule)}</span>
        </span>
      </Link>
      {isMeasured(h) && !h.isArchived && <ProgressPill habit={h} value={value} done={checked} busy={busy} color={color} onDelta={onDelta} onSet={onSet} align="end" />}
      <span className="flex items-center gap-0.5 text-xs font-semibold tabular-nums text-zinc-500" title={m.habits.streak(streak)}>
        <Flame className="h-3 w-3" strokeWidth={2.6} style={{ color: streak > 0 ? "var(--hc-ink)" : undefined }} />
        {streak}
      </span>
      <span className="w-7 text-right font-display text-sm font-bold tabular-nums max-sm:hidden" style={{ color: "var(--hc-ink)" }} title={m.habits.daysDone(n)}>
        {n}
      </span>
      <span className="flex w-9 justify-end">
        <CornerCheck habit={h} checked={checked} busy={busy} onCheck={onCheck} color={color} />
      </span>
    </li>
  );
}

/**
 * The period's days as dots. Week: one row of seven with weekday letters. Month: a Monday-first
 * calendar. Year: 53 week columns that scroll sideways, opened at the latest weeks.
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
  kindOf: (date: string) => DayKind;
  picked: string | null;
  onPick: (d: string | null) => void;
}) {
  const { m, fmt } = useI18n();
  const scroller = useRef<HTMLDivElement>(null);
  const days = useMemo(() => datesBetween(range.from, range.to), [range.from, range.to]);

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
  }, [period, range.from]);

  const dot = (d: string, extra = "", label?: string) => {
    const k = kindOf(d);
    return (
      <button
        key={d}
        type="button"
        className={`dot ${extra}`}
        data-kind={k}
        data-picked={picked === d || undefined}
        data-today={d === today || undefined}
        style={k === "done" ? { background: color } : undefined}
        onClick={() => onPick(picked === d ? null : d)}
        aria-label={fmt.weekdayDate(d)}
      >
        {label}
      </button>
    );
  };

  if (period === "week") {
    return (
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {days.map((d, i) => (
          <div key={d} className="flex flex-col items-center gap-1">
            <span className={`text-[10px] leading-tight ${d === today ? "font-semibold text-zinc-200" : "text-zinc-500"}`}>
              {m.weekdays.tiny[WEEKDAYS[i]!]}
            </span>
            {dot(d, "dot-lg")}
          </div>
        ))}
      </div>
    );
  }

  if (period === "month") {
    const lead = (new Date(`${range.from}T00:00:00Z`).getUTCDay() + 6) % 7;
    // Monday-first calendar: weekday letters on top, the day's number in each cell.
    return (
      <div className="month-cal grid grid-cols-7 gap-[3px] min-[400px]:gap-1 sm:gap-1.5">
        {WEEKDAYS.map((w) => (
          <span key={w} className="text-center text-[10px] leading-tight text-zinc-500">
            {m.weekdays.tiny[w]}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`l${i}`} />
        ))}
        {days.map((d) => dot(d, "dot-num", String(Number(d.slice(8)))))}
      </div>
    );
  }

  const first = addDays(range.from, -((new Date(`${range.from}T00:00:00Z`).getUTCDay() + 6) % 7));
  const cols: string[][] = [];
  for (let c = first; c <= range.to; c = addDays(c, 7)) cols.push(Array.from({ length: 7 }, (_, r) => addDays(c, r)));
  return (
    <div ref={scroller} className="-mx-1 overflow-x-auto px-1" data-no-swipe>
      <div className="flex w-max gap-[3px]">
        {cols.map((week) => {
          const monthStart = week.find((d) => d.endsWith("-01") && d >= range.from && d <= range.to);
          return (
            <div key={week[0]} className="flex flex-col gap-[3px]">
              <span className="h-3.5 whitespace-nowrap text-[9px] font-semibold leading-none text-zinc-500">{monthStart ? fmt.monthTiny(monthStart) : ""}</span>
              {week.map((d) => (d < range.from || d > range.to ? <span key={d} className="dot-sm" /> : dot(d, "dot-sm")))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

/** Renders on <body>: page wrappers animate with transforms, which would pin a fixed button to them. */
function OnBody({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? createPortal(children, document.body) : null;
}
