"use client";

import { Check } from "lucide-react";
import { ProgressPill } from "@/components/habits/HabitProgress";
import { isMeasured, type DayChange, type HabitLike } from "@/lib/habitActions";
import type { DayKind } from "@/lib/history";
import { useI18n } from "@/lib/i18n";

/**
 * The picked day under a dot map: its date and state, and (for today or a past day since the
 * habit began) a way to change it. Binary: a done / not done toggle. Counter / pomodoro: the
 * day's value pill (step it or type it; reaching the target makes the day count). Future days
 * and days before the habit existed can only be looked at.
 */
export function DayEditor({
  habit,
  date,
  kind,
  value,
  today,
  createdOn,
  archived,
  busy,
  onChange,
}: {
  habit: HabitLike;
  date: string;
  kind: DayKind;
  value: number;
  today: string;
  createdOn: string;
  archived?: boolean;
  busy?: boolean;
  onChange: (change: DayChange) => void;
}) {
  const { m, fmt } = useI18n();
  const future = date > today;
  const editable = !archived && !future && date >= createdOn;
  const done = kind === "done";
  const state = future ? m.habits.dayFuture : done ? m.habits.dayDone : kind === "missed" ? m.habits.dayMissed : m.habits.dayOff;

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
      <span className="min-w-0 text-xs font-medium leading-snug tabular-nums text-zinc-400">
        <span className="capitalize">{fmt.weekdayDate(date)}</span> ·{" "}
        <span className="font-semibold" style={done ? { color: "var(--hc-ink)" } : undefined}>
          {state}
        </span>
      </span>
      {editable &&
        (isMeasured(habit) ? (
          <ProgressPill
            habit={habit}
            value={value}
            done={done}
            busy={busy}
            align="end"
            label={date === today ? undefined : m.habits.valueOnDay}
            focus={date === today}
            onDelta={(d) => onChange({ value: Math.max(0, value + d) })}
            onSet={(v) => onChange({ value: v })}
          />
        ) : (
          <button
            type="button"
            className="day-toggle"
            data-on={done}
            disabled={busy}
            aria-pressed={done}
            onClick={() => onChange({ done: !done })}
          >
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
            {done ? m.habits.markNotDone : m.habits.markDone}
          </button>
        ))}
    </div>
  );
}
