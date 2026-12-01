"use client";

import { useState, type CSSProperties } from "react";
import { addDays, isHabitDueOn, weekStartOf } from "@habit-fire/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Segmented } from "@/components/ui/Segmented";
import { DayEditor } from "@/components/habits/DayEditor";
import { DotMap } from "@/components/habits/DotMap";
import { dayKind } from "@/lib/history";
import type { DayChange, HabitLike } from "@/lib/habitActions";
import { useI18n } from "@/lib/i18n";

type Period = "week" | "month" | "year" | "custom";

const PRESETS = [
  { key: "m3", days: 91 },
  { key: "y1", days: 365 },
  { key: "y2", days: 730 },
  { key: "all", days: 0 },
] as const;

/** What the stats need to let a tapped day be changed. */
export interface DayEditing {
  habit: HabitLike;
  /** First day that can be changed: the day the habit was created. */
  createdOn: string;
  archived?: boolean;
  busy?: boolean;
  valueOn: (date: string) => number;
  onChange: (date: string, change: DayChange) => void;
}

/** Done / due counts and the longest run of due days done in [from, to], clipped to [start, today]. */
export function periodStats(rule: string, done: Set<string>, from: string, to: string, start: string, today: string) {
  let due = 0;
  let hits = 0;
  let run = 0;
  let best = 0;
  const a = from < start ? start : from;
  const b = to > today ? today : to;
  for (let d = a; d <= b; d = addDays(d, 1)) {
    const isDue = isHabitDueOn(rule, d);
    const isDone = done.has(d);
    if (isDue) due++;
    if (isDone) hits++;
    if (isDone) best = Math.max(best, ++run);
    else if (isDue && d !== today) run = 0;
  }
  return { due, hits, best, rate: due > 0 ? Math.min(100, Math.round((Math.min(hits, due) / due) * 100)) : 0 };
}

/**
 * Per-habit statistics: week, month, year and a custom range, each with done / due days, rate
 * and the best run. Year and custom range are drawn like the Habits page (and Minimalism): week
 * columns, Monday on top, that scroll sideways and open at today; a custom range may span
 * several years. `color` is the habit's own colour for done days. With `day`, tapping today or
 * a past day lets it be changed.
 */
export function HabitStats({
  rule,
  done,
  today,
  start,
  earliest,
  color,
  day,
}: {
  rule: string;
  done: Set<string>;
  today: string;
  start: string;
  earliest: string;
  color: string;
  day?: DayEditing;
}) {
  const { m, fmt } = useI18n();
  const [period, setPeriod] = useState<Period>("month");
  const [week, setWeek] = useState(() => weekStartOf(today));
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const floor = start > earliest ? start : earliest;
  const [custom, setCustom] = useState(() => ({ from: addDays(today, -90) < floor ? floor : addDays(today, -90), to: today }));

  let from: string;
  let to: string;
  let title: string;
  let canPrev: boolean;
  let canNext: boolean;
  let prev: () => void;
  let next: () => void;
  if (period === "week") {
    from = week;
    to = addDays(week, 6);
    title = `${fmt.dayMonth(from)} – ${fmt.dayMonth(to)}`;
    canPrev = from > floor;
    canNext = to < today;
    prev = () => setWeek(addDays(week, -7));
    next = () => setWeek(addDays(week, 7));
  } else if (period === "month") {
    from = `${month}-01`;
    to = addDays(addDays(`${month}-28`, 7).slice(0, 7) + "-01", -1);
    title = fmt.monthYear(from);
    canPrev = from > floor;
    canNext = to < today;
    prev = () => setMonth(addDays(from, -1).slice(0, 7));
    next = () => setMonth(addDays(to, 1).slice(0, 7));
  } else if (period === "custom") {
    from = custom.from;
    to = custom.to;
    title = `${fmt.longDate(from)} – ${fmt.longDate(to)}`;
    canPrev = canNext = false;
    prev = next = () => {};
  } else {
    from = `${year}-01-01`;
    to = `${year}-12-31`;
    title = String(year);
    canPrev = from > floor;
    canNext = to < today;
    prev = () => setYear(year - 1);
    next = () => setYear(year + 1);
  }
  const s = periodStats(rule, done, from, to, start, today);

  return (
    <section className="card flex flex-col gap-3 p-4" style={{ "--hc": color } as CSSProperties}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="eyebrow shrink-0 whitespace-nowrap">{m.habits.stats}</h2>
        <Segmented
          size="sm"
          className="sm:w-96"
          ariaLabel={m.habits.stats}
          value={period}
          onChange={setPeriod}
          options={[
            { value: "week", label: m.habits.week },
            { value: "month", label: m.habits.month },
            { value: "year", label: m.habits.year },
            { value: "custom", label: m.habits.custom },
          ]}
        />
      </div>

      {period === "custom" ? (
        <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label={m.habits.custom}>
          {PRESETS.filter((p) => !p.days || addDays(today, -(p.days - 1)) > floor).map((p) => {
            // Presets reaching past the habit's first day are left out: "All" already covers them.
            const f = p.days ? addDays(today, -(p.days - 1)) : floor;
            return (
              <button key={p.key} type="button" className="chip-soft px-3" data-on={custom.from === f && custom.to === today} onClick={() => setCustom({ from: f, to: today })}>
                {m.habits.presets[p.key]}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="meta">{m.habits.from}</span>
            <input
              type="date"
              className="input min-w-0"
              value={custom.from}
              min={floor}
              max={custom.to}
              onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value < floor ? floor : e.target.value })}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1">
            <span className="meta">{m.habits.to}</span>
            <input
              type="date"
              className="input min-w-0"
              value={custom.to}
              min={custom.from}
              max={today}
              onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value > today ? today : e.target.value })}
            />
          </label>
        </div>
        </div>
      ) : (
      <div className="flex items-center justify-between gap-2">
        <button type="button" className="icon-btn" aria-label={m.habits.prevPeriod} disabled={!canPrev} onClick={prev}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="font-display text-sm font-semibold capitalize">{title}</span>
        <button type="button" className="icon-btn" aria-label={m.habits.nextPeriod} disabled={!canNext} onClick={next}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      )}

      <div className="grid grid-cols-3 divide-x divide-line rounded-lg border border-line text-center">
        <Stat label={m.habits.statDone} value={`${s.hits}/${s.due}`} />
        <Stat label={m.habits.statRate} value={`${s.rate}%`} />
        <Stat label={m.habits.statBest} value={String(s.best)} />
      </div>

      <PeriodMap
        key={`${period}:${from}`}
        period={period === "custom" ? "year" : period}
        from={from}
        to={to}
        rule={rule}
        done={done}
        today={today}
        start={start}
        day={day}
      />
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-center gap-0.5 px-1 py-2">
      <span className="stat-value text-lg leading-tight">{value}</span>
      <span className="meta leading-tight">{label}</span>
    </div>
  );
}

/**
 * The period's days, the same maps as the Habits page: week dots with the day's number, a
 * month of short numbered cells, and week columns for a year or any custom range (several
 * years scroll sideways as one map). Tapping a day shows it and, for today or an earlier day,
 * lets it be changed; otherwise a small legend shows.
 */
function PeriodMap({
  period,
  from,
  to,
  rule,
  done,
  today,
  start,
  day,
}: {
  period: "week" | "month" | "year";
  from: string;
  to: string;
  rule: string;
  done: Set<string>;
  today: string;
  start: string;
  day?: DayEditing;
}) {
  const { m, fmt } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  const kindOf = (d: string) => dayKind({ createdOn: start, frequencyRule: rule }, done, d, today);
  const label = period === "year" && from.slice(0, 4) === to.slice(0, 4) && from.endsWith("-01-01") ? m.habits.yearDots(Number(from.slice(0, 4))) : m.habits.rangeDots(fmt.longDate(from), fmt.longDate(to));
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${period === "year" ? "" : "mx-auto w-full max-w-md"}`} role="group" aria-label={label}>
      <DotMap period={period} range={{ from, to }} today={today} color="var(--hc-fill)" kindOf={kindOf} picked={picked} onPick={setPicked} numbered />
      <div className="flex min-h-7 items-center gap-3 text-xs tabular-nums">
        {picked && day ? (
          <DayEditor
            habit={day.habit}
            date={picked}
            kind={kindOf(picked)}
            value={day.valueOn(picked)}
            today={today}
            createdOn={day.createdOn}
            archived={day.archived}
            busy={day.busy}
            onChange={(c) => day.onChange(picked, c)}
          />
        ) : picked ? (
          <span className="truncate font-medium text-zinc-400">
            <span className="capitalize">{fmt.weekdayDate(picked)}</span> · {kindOf(picked) === "done" ? m.habits.dayDone : kindOf(picked) === "missed" ? m.habits.dayMissed : m.habits.dayOff}
          </span>
        ) : (
          <>
            <Legend kind="done" label={m.habits.dayDone} />
            <Legend kind="missed" label={m.habits.dayMissed} />
            <Legend kind="off" label={m.habits.dayOff} />
            {day && <span className="ml-auto truncate text-zinc-500 max-sm:hidden">{m.habits.editHint}</span>}
          </>
        )}
      </div>
    </div>
  );
}

function Legend({ kind, label }: { kind: "done" | "missed" | "off"; label: string }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5 text-zinc-500">
      <span className="dot dot-sm" data-kind={kind} style={kind === "done" ? { background: "var(--hc-fill)" } : undefined} aria-hidden />
      {label}
    </span>
  );
}
