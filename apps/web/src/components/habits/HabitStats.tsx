"use client";

import { useState, type CSSProperties } from "react";
import { addDays, isHabitDueOn, weekStartOf, weekdayOf, type WeekdayKey } from "@habit-fire/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Segmented } from "@/components/ui/Segmented";
import { DayDot, MonthGrid } from "@/components/habits/HabitViews";
import { DotMap } from "@/components/habits/DotMap";
import { dayKind } from "@/lib/history";
import { useI18n } from "@/lib/i18n";

type Period = "week" | "month" | "year" | "custom";
const MONDAY_FIRST: readonly WeekdayKey[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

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
 * Per-habit statistics: week, month and year, each with done / due days, rate and the best run.
 * The year is drawn like the Habits page (and Minimalism): 53 week columns, Monday on top, that
 * scroll sideways and open at today. `color` is the habit's own colour for done days.
 */
export function HabitStats({
  rule,
  done,
  today,
  start,
  earliest,
  color,
}: {
  rule: string;
  done: Set<string>;
  today: string;
  start: string;
  earliest: string;
  color: string;
}) {
  const { m, fmt } = useI18n();
  const [period, setPeriod] = useState<Period>("month");
  const [week, setWeek] = useState(() => weekStartOf(today));
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const floor = start > earliest ? start : earliest;
  const [custom, setCustom] = useState(() => ({ from: addDays(today, -89) < floor ? floor : addDays(today, -89), to: today }));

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
        <h2 className="eyebrow">{m.habits.stats}</h2>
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

      {period === "week" && <WeekRow rule={rule} done={done} today={today} start={start} week={week} />}
      {period === "month" && (
        <div className="mx-auto flex w-full max-w-sm flex-col gap-1">
          <WeekdayHeader />
          <MonthGrid rule={rule} done={done} today={today} month={month} />
        </div>
      )}
      {period === "year" && <YearMap rule={rule} done={done} today={today} start={start} from={from} to={to} />}
      {period === "custom" && <CustomRange rule={rule} done={done} today={today} start={start} from={from} to={to} />}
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

function WeekdayHeader() {
  const { m } = useI18n();
  return (
    <div className="grid grid-cols-7 gap-1">
      {MONDAY_FIRST.map((w) => (
        <span key={w} className="text-center text-[10px] leading-tight text-zinc-500">
          {m.weekdays.tiny[w]}
        </span>
      ))}
    </div>
  );
}

/** Seven large day cells for one Monday-first week. */
function WeekRow({ rule, done, today, start, week }: { rule: string; done: Set<string>; today: string; start: string; week: string }) {
  const { m, fmt } = useI18n();
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  return (
    <div className="mx-auto grid w-full max-w-sm grid-cols-7 gap-1.5">
      {days.map((d) => (
        <div key={d} className="flex flex-col items-center gap-1">
          <span className={`text-[10px] leading-tight ${d === today ? "font-semibold text-zinc-200" : "text-zinc-500"}`}>{m.weekdays.tiny[weekdayOf(d)]}</span>
          <DayDot
            date={d}
            rule={rule}
            done={done}
            today={today}
            before={d < start}
            square
            label={String(Number(d.slice(8)))}
            title={`${fmt.weekdayDate(d)}${done.has(d) ? ` · ${m.habits.doneMark}` : ""}`}
          />
        </div>
      ))}
    </div>
  );
}

/**
 * A year (or the part of it inside a custom range) as week columns, the same map as the Habits
 * page cards. Tapping a dot names its day and state; a small legend shows otherwise.
 */
function YearMap({ rule, done, today, start, from, to, label }: { rule: string; done: Set<string>; today: string; start: string; from: string; to: string; label?: string }) {
  const { m, fmt } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);
  const kindOf = (d: string) => dayKind({ createdOn: start, frequencyRule: rule }, done, d, today);
  const pickedKind = picked ? kindOf(picked) : null;
  return (
    <div className="flex min-w-0 flex-col gap-2" role="group" aria-label={m.habits.yearDots(Number(from.slice(0, 4)))}>
      {label && <span className="font-display text-xs font-semibold text-zinc-300">{label}</span>}
      <DotMap period="year" range={{ from, to }} today={today} color="var(--hc-fill)" kindOf={kindOf} picked={picked} onPick={setPicked} />
      <div className="flex min-h-5 items-center gap-3 text-xs tabular-nums">
        {picked ? (
          <span className="truncate font-medium text-zinc-400">
            <span className="capitalize">{fmt.weekdayDate(picked)}</span> ·{" "}
            <span className="font-semibold" style={pickedKind === "done" ? { color: "var(--hc-ink)" } : undefined}>
              {pickedKind === "done" ? m.habits.dayDone : pickedKind === "missed" ? m.habits.dayMissed : m.habits.dayOff}
            </span>
          </span>
        ) : (
          <>
            <Legend kind="done" label={m.habits.dayDone} />
            <Legend kind="missed" label={m.habits.dayMissed} />
            <Legend kind="off" label={m.habits.dayOff} />
          </>
        )}
      </div>
    </div>
  );
}

function Legend({ kind, label }: { kind: "done" | "missed" | "off"; label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-zinc-500">
      <span className="dot dot-sm" data-kind={kind} style={kind === "done" ? { background: "var(--hc-fill)" } : undefined} aria-hidden />
      {label}
    </span>
  );
}

/**
 * A custom range. Up to a year: one small month calendar per month, side by side. Longer than a
 * year: the same day dots as the year view, one block per calendar year, clipped to the range.
 */
function CustomRange({ rule, done, today, start, from, to }: { rule: string; done: Set<string>; today: string; start: string; from: string; to: string }) {
  const { fmt } = useI18n();
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  if (days > 366) {
    const years: number[] = [];
    for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) years.push(y);
    return (
      <div className="flex flex-col gap-4">
        {years.map((y) => (
          <YearMap
            key={y}
            rule={rule}
            done={done}
            today={today}
            start={start}
            from={from > `${y}-01-01` ? from : `${y}-01-01`}
            to={to < `${y}-12-31` ? to : `${y}-12-31`}
            label={String(y)}
          />
        ))}
      </div>
    );
  }
  const months: string[] = [];
  for (let mo = from.slice(0, 7); mo <= to.slice(0, 7); mo = addDays(`${mo}-28`, 7).slice(0, 7)) months.push(mo);
  const clipped = new Set([...done].filter((d) => d >= from && d <= to));
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-4">
      {months.map((mo) => (
        <div key={mo} className="flex min-w-0 flex-col gap-1">
          <span className="text-[11px] font-semibold capitalize text-zinc-300">{fmt.monthYear(`${mo}-01`)}</span>
          <WeekdayHeader />
          <MonthGrid rule={rule} done={clipped} today={today} month={mo} compact before={(d) => d < from || d > to || d < start} />
        </div>
      ))}
    </div>
  );
}
