"use client";

import { useState } from "react";
import { addDays, isHabitDueOn, weekStartOf, weekdayOf, type WeekdayKey } from "@habit-fire/core";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Segmented } from "@/components/ui/Segmented";
import { DayDot, MonthGrid } from "@/components/habits/HabitViews";
import { useI18n } from "@/lib/i18n";

type Period = "week" | "month" | "year";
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
 * The year is drawn as dots, one row per month, so a whole year fits a phone without scrolling.
 */
export function HabitStats({ rule, done, today, start, earliest }: { rule: string; done: Set<string>; today: string; start: string; earliest: string }) {
  const { m, fmt } = useI18n();
  const [period, setPeriod] = useState<Period>("month");
  const [week, setWeek] = useState(() => weekStartOf(today));
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [year, setYear] = useState(() => Number(today.slice(0, 4)));
  const floor = start > earliest ? start : earliest;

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
    <section className="card flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="eyebrow">{m.habits.stats}</h2>
        <Segmented
          size="sm"
          className="sm:w-72"
          ariaLabel={m.habits.stats}
          value={period}
          onChange={setPeriod}
          options={[
            { value: "week", label: m.habits.week },
            { value: "month", label: m.habits.month },
            { value: "year", label: m.habits.year },
          ]}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <button type="button" className="icon-btn" aria-label={m.habits.prevPeriod} disabled={!canPrev} onClick={prev}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="font-display text-sm font-semibold capitalize">{title}</span>
        <button type="button" className="icon-btn" aria-label={m.habits.nextPeriod} disabled={!canNext} onClick={next}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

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
      {period === "year" && <YearDots rule={rule} done={done} today={today} start={start} year={year} />}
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

/** A year as dots: one row per month, one dot per day, with the month's done count on the right. */
function YearDots({ rule, done, today, start, year }: { rule: string; done: Set<string>; today: string; start: string; year: number }) {
  const { m, fmt } = useI18n();
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
  return (
    <div className="flex flex-col gap-1.5" role="img" aria-label={m.habits.yearDots(year)}>
      {months.map((mo) => {
        const first = `${mo}-01`;
        const len = Number(addDays(addDays(`${mo}-28`, 7).slice(0, 7) + "-01", -1).slice(8));
        const count = Array.from({ length: len }, (_, i) => `${mo}-${String(i + 1).padStart(2, "0")}`).filter((d) => done.has(d)).length;
        return (
          <div key={mo} className="flex items-center gap-2">
            <span className="w-8 shrink-0 text-[10px] leading-tight text-zinc-500">{fmt.monthTiny(first)}</span>
            <div className="year-dots min-w-0 flex-1">
              {Array.from({ length: len }, (_, i) => {
                const d = `${mo}-${String(i + 1).padStart(2, "0")}`;
                const isDone = done.has(d);
                const future = d > today;
                const before = d < start;
                const tone = isDone ? "bg-accent" : future || before ? "bg-white/[0.04]" : isHabitDueOn(rule, d) ? "bg-white/[0.14]" : "bg-white/[0.06]";
                return (
                  <span
                    key={d}
                    title={`${fmt.weekdayDate(d)}${isDone ? ` · ${m.habits.doneMark}` : ""}`}
                    className={`aspect-square w-full rounded-full ${tone} ${d === today ? "ring-1 ring-accent ring-offset-1 ring-offset-[var(--surface)]" : ""}`}
                  />
                );
              })}
            </div>
            <span className="w-6 shrink-0 text-right text-[10px] font-semibold tabular-nums leading-tight text-zinc-400">{count || ""}</span>
          </div>
        );
      })}
    </div>
  );
}
