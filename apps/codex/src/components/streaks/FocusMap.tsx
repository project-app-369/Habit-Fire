"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import { Compass, Crosshair, X } from "lucide-react";
import { addDays, monthStartOf, weekStartOf } from "@habit-fire/core";
import type { ActivityData, ActivityDay } from "@/lib/api";
import type { StreakLens } from "./StreakCards";
import { Segmented } from "@/components/ui/Segmented";
import {
  WheelPicker,
  numberOptions,
  numberRange,
} from "@/components/ui/WheelPicker";
import { HEAT } from "@/lib/palette";
const MIN_MINUTES = numberOptions(numberRange(5, 180, 5));
/** Dot colours for focus levels 0..4 (GitHub-style ramp in the accent colour). */
const LEVEL_COLORS = HEAT;
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
/** Width of the sticky weekday label column, including its gap to the grid. */
const LABEL_COL = 34;
/**
 * Sizes the day dots to the card so the map never scrolls sideways. When the whole year
 * fits in one band the dots stay at least 9px; otherwise (phones) the year splits into two
 * equal bands stacked on top of each other, each holding half of the weeks.
 */
function useCellSize(box: RefObject<HTMLDivElement | null>, weekCount: number) {
  const [size, setSize] = useState({ dot: 12, gap: 3, rows: 1 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || weekCount === 0) return;
    const measure = () => {
      const avail = el.clientWidth - LABEL_COL;
      const sizeFor = (cols: number) => {
        const fit = (gap: number) => Math.floor((avail + gap) / cols) - gap;
        const dot = Math.min(22, fit(3));
        return dot >= 12
          ? { dot, gap: 3 }
          : { dot: Math.min(22, fit(2)), gap: 2 };
      };
      const one = sizeFor(weekCount);
      const next =
        one.dot >= 9
          ? { ...one, rows: 1 }
          : { ...sizeFor(Math.ceil(weekCount / 2)), rows: 2 };
      next.dot = Math.max(5, next.dot);
      setSize((prev) =>
        prev.dot === next.dot &&
        prev.gap === next.gap &&
        prev.rows === next.rows
          ? prev
          : next,
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [box, weekCount]);
  return size;
}
export type Lens = "none" | StreakLens | "minutes" | "habit" | "weekday";
const LENSES: {
  key: Lens;
  label: string;
}[] = [
  { key: "none", label: "Off" },
  { key: "runs", label: "Streak runs" },
  { key: "weeks", label: "Goal weeks" },
  { key: "months", label: "Goal months" },
  { key: "minutes", label: "Focus ≥" },
  { key: "habit", label: "Habit" },
  { key: "weekday", label: "Weekday" },
];
const OUTCOME_LABEL: Record<string, string> = {
  lit: "Streak kept",
  shielded: "Shield used",
  broken: "Streak broken",
  rest: "Rest day",
  pending: "In progress",
};
function levelFor(minutes: number, thresholds: readonly number[]) {
  let level = 0;
  thresholds.forEach((t, i) => {
    if (minutes >= t) level = i + 1;
  });
  return level;
}
function longDate(date: string, locale = "vi-VN") {
  const d = new Date(`${date}T00:00:00Z`);
  return d.toLocaleDateString(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
function weekdayIndex(date: string) {
  return (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
}
/**
 * GitHub-style focus map: one dot per day, brightness = focus minutes.
 * The explore bar picks a lens that highlights matching days and dims the rest.
 */
export function FocusMap({
  data,
  lens,
  onLensChange,
}: {
  data: ActivityData;
  lens: Lens;
  onLensChange: (l: Lens) => void;
}) {
  const { t: tx, localeTag } = useLocale();
  const durationHabits = data.habits.filter(
    (h) => h.trackingType === "duration",
  );
  const [source, setSource] = useState<string>("all");
  const [minMinutes, setMinMinutes] = useState(30);
  const [habitId, setHabitId] = useState<string>(data.habits[0]?.id ?? "");
  const [weekday, setWeekday] = useState(0);
  const [runIndex, setRunIndex] = useState<number | null>(null);
  const [hoverMonth, setHoverMonth] = useState<string | null>(null);
  const [hover, setHover] = useState<{
    day: ActivityDay;
    x: number;
    y: number;
    row: number;
    band: number;
  } | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const habitTitle = useMemo(
    () => new Map(data.habits.map((h) => [h.id, h.title])),
    [data.habits],
  );
  const minutesOf = (d: ActivityDay) =>
    source === "all" ? d.focusMinutes : (d.focusByHabit[source] ?? 0);
  // Columns of 7 days (Mon..Sun), starting at data.from (a Monday).
  const weeks = useMemo(() => {
    const cols: (ActivityDay | null)[][] = [];
    for (let i = 0; i < data.days.length; i += 7) {
      const col: (ActivityDay | null)[] = data.days.slice(i, i + 7);
      while (col.length < 7) col.push(null);
      cols.push(col);
    }
    return cols;
  }, [data.days]);
  const { dot: DOT, gap: GAP, rows } = useCellSize(scroller, weeks.length);
  // Week ranges per band: the whole year, or two equal halves on narrow screens.
  const bands = useMemo((): [number, number][] => {
    if (rows === 1) return [[0, weeks.length]];
    const half = Math.ceil(weeks.length / 2);
    return [
      [0, half],
      [half, weeks.length],
    ];
  }, [rows, weeks.length]);
  const monthLabels = useMemo(
    () =>
      weeks.map((col, i) => {
        const firstOfMonth = col.find((d) => d && d.date.endsWith("-01"));
        if (i === 0 && !firstOfMonth) return null;
        if (!firstOfMonth) return null;
        return {
          month: monthStartOf(firstOfMonth.date),
          label: MONTHS[Number(firstOfMonth.date.slice(5, 7)) - 1]!,
        };
      }),
    [weeks],
  );
  const runs = useMemo(
    () => [...data.runs].sort((a, b) => b.length - a.length),
    [data.runs],
  );
  const metWeeks = useMemo(
    () =>
      new Set(
        data.streaks.weekly.periods.filter((p) => p.met).map((p) => p.start),
      ),
    [data.streaks.weekly.periods],
  );
  const metMonths = useMemo(
    () =>
      new Set(
        data.streaks.monthly.periods.filter((p) => p.met).map((p) => p.start),
      ),
    [data.streaks.monthly.periods],
  );
  const highlight = useMemo((): Set<string> | null => {
    if (hoverMonth)
      return new Set(
        data.days
          .filter((d) => monthStartOf(d.date) === hoverMonth)
          .map((d) => d.date),
      );
    const pick = (fn: (d: ActivityDay) => boolean) =>
      new Set(data.days.filter(fn).map((d) => d.date));
    switch (lens) {
      case "runs": {
        const chosen =
          runIndex != null
            ? [runs[runIndex]!]
            : runs.filter((r) => r.length >= 3);
        const set = new Set<string>();
        for (const r of chosen)
          for (let d = r.start; d <= r.end; d = addDays(d, 1)) set.add(d);
        return set;
      }
      case "weeks":
        return pick((d) => metWeeks.has(weekStartOf(d.date)));
      case "months":
        return pick((d) => metMonths.has(monthStartOf(d.date)));
      case "minutes":
        return pick((d) => minutesOf(d) >= minMinutes);
      case "habit":
        return pick(
          (d) =>
            d.habitIds.includes(habitId) || (d.focusByHabit[habitId] ?? 0) > 0,
        );
      case "weekday":
        return pick((d) => weekdayIndex(d.date) === weekday);
      default:
        return null;
    }
    // minutesOf depends on source
  }, [
    hoverMonth,
    lens,
    runIndex,
    runs,
    metWeeks,
    metMonths,
    minMinutes,
    habitId,
    weekday,
    source,
    data.days,
  ]); // eslint-disable-line react-hooks/exhaustive-deps
  const highlighted = highlight
    ? data.days.filter((d) => highlight.has(d.date))
    : [];
  const highlightedMinutes = highlighted.reduce((a, d) => a + minutesOf(d), 0);
  useEffect(() => setRunIndex(null), [lens]);
  const pinnedDay = pinned ? data.days.find((d) => d.date === pinned) : null;
  const pinnedWeek = pinned ? weekStartOf(pinned) : null;
  function showHover(
    e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
    day: ActivityDay,
    row: number,
    band: number,
  ) {
    const el = e.currentTarget;
    setHover({ day, x: el.offsetLeft + DOT / 2, y: el.offsetTop, row, band });
  }
  return (
    <section className="card flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="eyebrow">
          <Crosshair className="h-3.5 w-3.5" />
          <LocaleText text={" Focus map \u00B7 "} />
          {data.totals.focusMinutes.toLocaleString(localeTag)}
          <LocaleText text={" min this year"} />
        </h2>
      </div>
      {durationHabits.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-zinc-400">
            <LocaleText text={"Brightness from"} />
          </span>
          <Segmented
            ariaLabel={tx("Brightness from")}
            size="sm"
            maxPerRow={2}
            maxPerRowWide={4}
            value={source}
            options={[
              { value: "all", label: "All focus habits" },
              ...durationHabits.map((h) => ({
                value: h.id,
                label: <span className="truncate normal-case">{h.title}</span>,
                title: h.title,
              })),
            ]}
            onChange={setSource}
          />
        </div>
      )}

      <div
        ref={scroller}
        className="flex flex-col gap-3 pt-1"
        onMouseLeave={() => setHover(null)}
      >
        {bands.map(([from, to], band) => (
          <div key={band} className="relative flex gap-2">
            <div
              className="flex shrink-0 flex-col pt-[18px] text-[10px] text-zinc-500"
              style={{ gap: GAP, width: LABEL_COL - 8 }}
            >
              {WEEKDAYS.map((w, i) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => {
                    setWeekday(i);
                    onLensChange("weekday");
                  }}
                  className={`flex items-center leading-none transition-colors hover:text-zinc-200 ${lens === "weekday" && weekday === i ? "text-accent" : ""}`}
                  style={{ height: DOT }}
                  title={`Highlight every ${w}`}
                >
                  {i % 2 === 0 ? (
                    w
                  ) : (
                    <span className="opacity-0 hover:opacity-100">{w}</span>
                  )}
                </button>
              ))}
            </div>
            <div className="relative">
              <div
                className="flex h-[18px] text-[10px] text-zinc-500"
                style={{ gap: GAP }}
              >
                {monthLabels.slice(from, to).map((m, j) => {
                  const i = from + j;
                  // A band that starts mid-month still names that month.
                  if (
                    !m &&
                    j === 0 &&
                    band > 0 &&
                    !monthLabels.slice(i + 1, i + 3).some(Boolean)
                  ) {
                    const d = weeks[i]![0]!;
                    m = {
                      month: monthStartOf(d.date),
                      label: MONTHS[Number(d.date.slice(5, 7)) - 1]!,
                    };
                  }
                  return (
                    <span key={i} className="relative" style={{ width: DOT }}>
                      {m && (
                        <span
                          className={`absolute left-0 top-0 cursor-default whitespace-nowrap transition-colors hover:text-zinc-100 ${hoverMonth === m.month ? "text-accent" : ""}`}
                          onMouseEnter={() => setHoverMonth(m.month)}
                          onMouseLeave={() => setHoverMonth(null)}
                        >
                          {<LocaleText text={m.label} />}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
              <div
                className="relative flex"
                style={{ gap: GAP }}
                role="grid"
                aria-label={tx("Focus minutes per day")}
              >
                {weeks.slice(from, to).map((col, j) => {
                  const ci = from + j;
                  const colWeek = col[0] ? weekStartOf(col[0].date) : null;
                  return (
                    <div
                      key={ci}
                      role="row"
                      className={`flex flex-col rounded-[4px] transition-shadow duration-300 ${colWeek && colWeek === pinnedWeek ? "shadow-[0_0_0_2px_rgb(255_184_77/0.35)]" : ""}`}
                      style={{ gap: GAP }}
                    >
                      {col.map((day, ri) => {
                        if (!day)
                          return (
                            <span
                              key={ri}
                              style={{ width: DOT, height: DOT }}
                            />
                          );
                        const minutes = minutesOf(day);
                        const level = levelFor(minutes, data.thresholds);
                        const on = !highlight || highlight.has(day.date);
                        const lit = Boolean(highlight && on);
                        const isPinned = pinned === day.date;
                        const isToday = day.date === data.today;
                        return (
                          <span
                            key={day.date}
                            className="animate-dot-in block"
                            style={{ animationDelay: `${ci * 9 + ri * 4}ms` }}
                          >
                            <button
                              type="button"
                              role="gridcell"
                              aria-label={`${longDate(day.date, localeTag)}: ${minutes} focus minutes, ${day.completedCount} completions`}
                              aria-pressed={isPinned}
                              onMouseEnter={(e) => showHover(e, day, ri, band)}
                              onFocus={(e) => showHover(e, day, ri, band)}
                              onBlur={() => setHover(null)}
                              onClick={() =>
                                setPinned(isPinned ? null : day.date)
                              }
                              className={`relative block rounded-[3px] outline-none transition-all duration-300 ease-out hover:scale-125 focus-visible:ring-2 focus-visible:ring-coin ${on ? "opacity-100" : "scale-[0.7] opacity-20"} ${lit && level >= 3 ? "animate-pulse-soft" : ""} ${isPinned ? "z-10 scale-125 ring-2 ring-coin" : ""} ${isToday && !isPinned ? "ring-1 ring-zinc-400/70" : ""}`}
                              style={{
                                width: DOT,
                                height: DOT,
                                background: LEVEL_COLORS[level],
                                boxShadow:
                                  lit && level < 3
                                    ? "0 0 0 1px rgb(255 184 77 / 0.6)"
                                    : undefined,
                              }}
                            >
                              {minutes === 0 && day.completedCount > 0 && (
                                <span
                                  className="absolute inset-[4px] rounded-full bg-zinc-500/70"
                                  aria-hidden
                                />
                              )}
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              {hover && hover.band === band && (
                <div
                  className="animate-fade pointer-events-none absolute z-20 w-max max-w-56 -translate-x-1/2 rounded-lg border border-line bg-base/95 px-2.5 py-1.5 text-[11px] shadow-xl"
                  style={{
                    left: hover.x,
                    top:
                      hover.row >= 3
                        ? hover.y + 18 - 52
                        : hover.y + 18 + DOT + 6,
                  }}
                >
                  <p className="font-semibold text-zinc-100">
                    {longDate(hover.day.date, localeTag)}
                  </p>
                  <p className="text-zinc-400">
                    <span className="text-accent">
                      {minutesOf(hover.day)}
                      <LocaleText text={" min"} />
                    </span>
                    <LocaleText text={" focus \u00B7 "} />
                    {hover.day.completedCount}
                    <LocaleText text={" done"} />
                  </p>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-zinc-500">
        <span className="flex items-center gap-1">
          <LocaleText text={"Less"} />
          {LEVEL_COLORS.map((c, i) => (
            <span
              key={c}
              className="rounded-[3px]"
              style={{ width: DOT, height: DOT, background: c }}
              title={i === 0 ? "0 min" : `${data.thresholds[i - 1]}+ min`}
            />
          ))}
          <LocaleText text={"More"} />
          <span className="ml-2 text-zinc-600">
            ({data.thresholds.map((t) => `${t}`).join(" / ")}
            <LocaleText text={" min)"} />
          </span>
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className="relative inline-block rounded-[3px] bg-[var(--heat-0)]"
            style={{ width: DOT, height: DOT }}
          >
            <span className="absolute inset-[4px] rounded-full bg-zinc-500/70" />
          </span>
          <LocaleText text={"done, no focus time"} />
        </span>
      </div>

      <ExploreBar
        lens={lens}
        onLensChange={onLensChange}
        minMinutes={minMinutes}
        setMinMinutes={setMinMinutes}
        habits={data.habits}
        habitId={habitId}
        setHabitId={setHabitId}
        weekday={weekday}
        setWeekday={setWeekday}
        runs={runs}
        runIndex={runIndex}
        setRunIndex={setRunIndex}
        summary={
          highlight
            ? { days: highlighted.length, minutes: highlightedMinutes }
            : null
        }
      />

      {pinnedDay && (
        <DayDetail
          key={pinnedDay.date}
          day={pinnedDay}
          data={data}
          habitTitle={habitTitle}
          onClose={() => setPinned(null)}
        />
      )}
    </section>
  );
}
function ExploreBar(props: {
  lens: Lens;
  onLensChange: (l: Lens) => void;
  minMinutes: number;
  setMinMinutes: (n: number) => void;
  habits: ActivityData["habits"];
  habitId: string;
  setHabitId: (id: string) => void;
  weekday: number;
  setWeekday: (n: number) => void;
  runs: ActivityData["runs"];
  runIndex: number | null;
  setRunIndex: (i: number | null) => void;
  summary: {
    days: number;
    minutes: number;
  } | null;
}) {
  const { t: tx, localeTag } = useLocale();
  const { lens, onLensChange } = props;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-base/60 p-3">
      <div className="flex flex-col gap-1.5">
        <span className="flex items-center gap-1 text-xs font-semibold text-zinc-300">
          <Compass className="h-3.5 w-3.5 text-coin" />
          <LocaleText text={" Explore"} />
        </span>
        <Segmented
          ariaLabel={tx("Explore lens")}
          size="sm"
          value={lens}
          options={LENSES.map((l) => ({ value: l.key, label: l.label }))}
          onChange={onLensChange}
        />
      </div>

      {lens !== "none" && (
        <div
          key={lens}
          className="animate-rise flex flex-wrap items-center gap-2 text-xs text-zinc-400"
        >
          {lens === "minutes" && (
            <div className="flex w-full items-center gap-2">
              <span className="shrink-0">
                <LocaleText text={"Days with at least"} />
              </span>
              <WheelPicker
                orientation="horizontal"
                ariaLabel={tx("Minimum focus minutes")}
                unit={tx("min")}
                className="min-w-0 flex-1 sm:max-w-xs"
                value={props.minMinutes}
                options={MIN_MINUTES}
                onChange={props.setMinMinutes}
              />
            </div>
          )}
          {lens === "habit" && (
            <Segmented
              ariaLabel={tx("Habit")}
              size="sm"
              maxPerRow={2}
              maxPerRowWide={4}
              value={props.habitId}
              options={props.habits.map((h) => ({
                value: h.id,
                label: (
                  <span className="truncate normal-case">
                    {h.icon ? `${h.icon} ` : ""}
                    {h.title}
                    {h.isArchived ? " (archived)" : ""}
                  </span>
                ),
                title: h.title,
              }))}
              onChange={props.setHabitId}
            />
          )}
          {lens === "weekday" && (
            <Segmented
              ariaLabel={tx("Weekday")}
              size="sm"
              maxPerRow={7}
              value={props.weekday}
              options={WEEKDAYS.map((w, i) => ({ value: i, label: w }))}
              onChange={props.setWeekday}
            />
          )}
          {lens === "runs" && (
            <Segmented
              ariaLabel={tx("Streak run")}
              size="sm"
              maxPerRow={3}
              maxPerRowWide={6}
              value={props.runIndex ?? -1}
              options={[
                { value: -1, label: "All 3+ day runs" },
                ...props.runs.slice(0, 5).map((r, i) => ({
                  value: i,
                  label: `${i === 0 ? "🏆 " : ""}${r.length}d · ${MONTHS[Number(r.start.slice(5, 7)) - 1]} ${Number(r.start.slice(8))}`,
                  title: `${r.start} → ${r.end}`,
                })),
              ]}
              onChange={(i) => props.setRunIndex(i < 0 ? null : i)}
            />
          )}
          {lens === "weeks" && (
            <span>
              <LocaleText
                text={"Weeks with at least the weekly goal of active days."}
              />
            </span>
          )}
          {lens === "months" && (
            <span>
              <LocaleText
                text={"Months with at least the monthly goal of active days."}
              />
            </span>
          )}
        </div>
      )}

      <p className="text-[11px] text-zinc-500">
        {props.summary ? (
          <>
            <span className="font-semibold text-zinc-200">
              {props.summary.days}
            </span>
            <LocaleText text={" days highlighted \u00B7"} />{" "}
            <span className="font-semibold text-accent">
              {props.summary.minutes.toLocaleString()}
            </span>
            <LocaleText
              text={
                " focus min. Hover a month to spotlight it, click a dot for details."
              }
            />
          </>
        ) : (
          "Pick a lens to highlight days. Hover a month or click a weekday label to spotlight it, click a dot for details."
        )}
      </p>
    </div>
  );
}
function DayDetail({
  day,
  data,
  habitTitle,
  onClose,
}: {
  day: ActivityDay;
  data: ActivityData;
  habitTitle: Map<string, string>;
  onClose: () => void;
}) {
  const { t: tx, localeTag } = useLocale();
  const week = data.streaks.weekly.periods.find(
    (p) => p.start === weekStartOf(day.date),
  );
  const month = data.streaks.monthly.periods.find(
    (p) => p.start === monthStartOf(day.date),
  );
  const focus = Object.entries(day.focusByHabit).sort((a, b) => b[1] - a[1]);
  const maxFocus = Math.max(60, ...focus.map(([, m]) => m));
  return (
    <div className="animate-rise grid gap-4 rounded-lg border border-coin/30 bg-base/60 p-4 sm:grid-cols-[1fr_1fr]">
      <div className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-zinc-100">
              {longDate(day.date)}
            </p>
            <p className="text-xs text-zinc-500">
              {day.outcome
                ? (OUTCOME_LABEL[day.outcome] ?? day.outcome)
                : tx("No record")}{" "}
              · {day.completedCount}/{day.dueCount || day.completedCount}
              <LocaleText text={" done"} />
              {day.taskCount > 0 &&
                ` · ${day.taskCount} task${day.taskCount > 1 ? "s" : ""}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-500 hover:bg-surface hover:text-zinc-200"
            aria-label={tx("Close day details")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="stat-value text-3xl text-accent">
          {day.focusMinutes}{" "}
          <span className="text-sm font-medium text-zinc-400">
            <LocaleText text={"focus min"} />
          </span>
        </p>
        <div className="flex flex-col gap-1.5">
          {focus.length === 0 && (
            <p className="text-xs text-zinc-500">
              <LocaleText text={"No focus time logged."} />
            </p>
          )}
          {focus.map(([id, minutes]) => (
            <div key={id} className="text-xs">
              <div className="flex justify-between text-zinc-300">
                <span className="truncate">
                  {habitTitle.get(id) ?? tx("Habit")}
                </span>
                <span className="text-zinc-500">
                  {minutes}
                  <LocaleText text={" min"} />
                </span>
              </div>
              <div className="meter mt-1 bg-surface">
                <div
                  className="bar-fill meter-fill"
                  style={{ width: `${(minutes / maxFocus) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2 text-xs">
        <p className="eyebrow">
          <LocaleText text={"Completed"} />
        </p>
        <ul className="stagger flex flex-wrap gap-1.5">
          {day.habitIds.length === 0 && (
            <li className="text-zinc-500">
              <LocaleText text={"No habits completed."} />
            </li>
          )}
          {day.habitIds.map((id) => (
            <li
              key={id}
              className="rounded-full border border-line bg-surface px-2 py-0.5 text-zinc-300"
            >
              {habitTitle.get(id) ?? tx("Habit")}
            </li>
          ))}
        </ul>
        {week && (
          <p className="mt-1 text-zinc-400">
            <LocaleText text={"Week: "} />
            <span className={week.met ? "font-semibold text-coin" : ""}>
              {week.activeDays}/{week.target}
              <LocaleText text={" active days"} />
            </span>
            {week.met ? " ✓" : week.inProgress ? tx(" (in progress)") : ""}
          </p>
        )}
        {month && (
          <p className="text-zinc-400">
            <LocaleText text={"Month: "} />
            <span className={month.met ? "font-semibold text-info" : ""}>
              {month.activeDays}/{month.target}
              <LocaleText text={" active days"} />
            </span>
            {month.met ? " ✓" : month.inProgress ? tx(" (in progress)") : ""}
          </p>
        )}
      </div>
    </div>
  );
}
