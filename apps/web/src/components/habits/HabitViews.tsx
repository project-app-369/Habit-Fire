"use client";

import { addDays, isHabitDueOn, weekStartOf, weekdayOf } from "@habit-fire/core";
import { Check, Flame } from "lucide-react";
import { useI18n } from "@/lib/i18n";

/** Week strip: Monday..Sunday of the current week, one dot per day. */
export function WeekStrip({ rule, done, today }: { rule: string; done: Set<string>; today: string }) {
  const { m, fmt } = useI18n();
  const start = weekStartOf(today);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return (
    <div className="grid grid-cols-7 gap-1">
      {days.map((d) => (
        <div key={d} className="flex flex-col items-center gap-1">
          <span className={`text-[10px] leading-tight ${d === today ? "font-semibold text-zinc-200" : "text-zinc-500"}`}>{m.weekdays.tiny[weekdayOf(d)]}</span>
          <DayDot date={d} rule={rule} done={done} today={today} title={`${fmt.weekdayDate(d)}${done.has(d) ? ` · ${m.habits.doneMark}` : ""}`} />
        </div>
      ))}
    </div>
  );
}

/** Month grid: the current calendar month, Monday-first, one square per day. */
export function MonthGrid({
  rule,
  done,
  today,
  month,
  compact = false,
  before,
}: {
  rule: string;
  done: Set<string>;
  today: string;
  month?: string;
  compact?: boolean;
  /** Days to draw faint (outside a chosen range, or before the habit existed). */
  before?: (date: string) => boolean;
}) {
  const { m, fmt } = useI18n();
  const first = `${(month ?? today).slice(0, 7)}-01`;
  const start = weekStartOf(first);
  const cells: string[] = [];
  for (let d = start; d.slice(0, 7) <= first.slice(0, 7) || cells.length % 7 !== 0; d = addDays(d, 1)) cells.push(d);
  return (
    <div className={`grid grid-cols-7 ${compact ? "gap-[3px]" : "gap-1"}`}>
      {cells.map((d) =>
        d.slice(0, 7) === first.slice(0, 7) ? (
          <DayDot
            key={d}
            date={d}
            rule={rule}
            done={done}
            today={today}
            before={before?.(d)}
            square
            label={compact ? undefined : String(Number(d.slice(8)))}
            title={`${fmt.weekdayDate(d)}${done.has(d) ? ` · ${m.habits.doneMark}` : ""}`}
          />
        ) : (
          <span key={d} />
        ),
      )}
    </div>
  );
}

export function DayDot({
  date,
  rule,
  done,
  today,
  before = false,
  square = false,
  label,
  title,
}: {
  date: string;
  rule: string;
  done: Set<string>;
  today: string;
  /** Before the habit existed: drawn faint, never as missed. */
  before?: boolean;
  square?: boolean;
  label?: string;
  title: string;
}) {
  const isDone = done.has(date);
  const future = date > today;
  const due = isHabitDueOn(rule, date);
  const tone = isDone
    ? "bg-accent text-base"
    : future || before
      ? "bg-white/[0.03] text-zinc-600"
      : due
        ? "bg-white/[0.07] text-zinc-400"
        : "bg-transparent text-zinc-600";
  return (
    <span
      title={title}
      className={`flex items-center justify-center text-[10px] font-medium tabular-nums ${square ? "aspect-square w-full rounded-[4px]" : "h-6 w-6 rounded-full"} ${tone} ${
        date === today ? "ring-1 ring-accent/70 ring-offset-1 ring-offset-[var(--surface)]" : ""
      }`}
    >
      {label ?? (isDone && !square ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null)}
    </span>
  );
}

/** Streak count with a flame, dimmed at zero. */
export function StreakBadge({ n }: { n: number }) {
  const { m } = useI18n();
  return (
    <span className={`flex shrink-0 items-center gap-0.5 text-xs font-semibold tabular-nums ${n > 0 ? "text-coin" : "text-zinc-600"}`} title={m.habits.streak(n)}>
      <Flame className="h-3.5 w-3.5" />
      {n}
    </span>
  );
}

/** Round check button: filled when done today. */
export function CheckButton({ done, busy, onClick, label }: { done: boolean; busy?: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={done}
      aria-label={label}
      title={label}
      disabled={busy}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onClick();
      }}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 transition-all active:scale-90 ${
        done ? "border-accent bg-accent text-base" : "border-zinc-600 text-transparent hover:border-accent hover:text-accent/60"
      } ${busy ? "opacity-60" : ""}`}
    >
      <Check className="h-4 w-4" strokeWidth={3} />
    </button>
  );
}
