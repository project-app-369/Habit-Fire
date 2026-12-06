"use client";

import type { CSSProperties, ReactNode } from "react";
import { Check, Minus, Plus } from "lucide-react";
import { ProgressPill } from "@/components/habits/HabitProgress";
import { isMeasured, type HabitLike } from "@/lib/habitActions";
import { useI18n } from "@/lib/i18n";

/**
 * The bottom row of a habit card: one line, no status words (the tick and the value already say it).
 * Yes / No: the tick alone, on the right. Counter / Pomodoro: − value + fills the line, then a tick that fills the day to its target.
 * Tapping the value still opens the number box (counter) or the Pomodoro panel.
 * `compact` (narrow tiles) only makes − and + smaller. `lead` sits at the start of the line.
 */
export function HabitControls({
  habit,
  value,
  done,
  busy,
  color,
  compact,
  align = "start",
  lead,
  onTick,
  onDelta,
  onSet,
}: {
  habit: HabitLike;
  value: number;
  done: boolean;
  busy?: boolean;
  color: string;
  compact?: boolean;
  align?: "start" | "end";
  lead?: ReactNode;
  onTick: () => void;
  onDelta: (delta: number) => void;
  onSet: (value: number) => void;
}) {
  const { m } = useI18n();
  const measured = isMeasured(habit);
  const tickLabel = done ? m.habits.uncheck(habit.title) : m.habits.check(habit.title);

  const tick = (
    <button
      type="button"
      className="corner-check"
      data-on={done}
      data-tick={!measured || undefined}
      disabled={busy}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onTick();
      }}
      aria-pressed={done}
      aria-label={tickLabel}
      title={tickLabel}
    >
      <Check className="h-4 w-4" strokeWidth={3} />
    </button>
  );

  const stepper = measured && (
    <div className="habit-stepper" data-compact={compact || undefined}>
      <button type="button" className="ctl-step" disabled={busy || value <= 0} onClick={() => onDelta(-1)} aria-label={m.habits.minusOne(habit.title)} title={m.habits.minusOne(habit.title)}>
        <Minus className="h-4 w-4" strokeWidth={2.6} />
      </button>
      <ProgressPill habit={habit} value={value} done={done} busy={busy} onDelta={onDelta} onSet={onSet} align={align} />
      <button type="button" className="ctl-step" disabled={busy} onClick={() => onDelta(1)} aria-label={m.habits.addOne(habit.title)} title={m.habits.addOne(habit.title)}>
        <Plus className="h-4 w-4" strokeWidth={2.6} />
      </button>
    </div>
  );

  return (
    <div className="habit-controls" data-compact={compact || undefined} style={{ "--hc": color } as CSSProperties}>
      <div className="habit-controls-line">
        {lead}
        {stepper}
        {tick}
      </div>
    </div>
  );
}
