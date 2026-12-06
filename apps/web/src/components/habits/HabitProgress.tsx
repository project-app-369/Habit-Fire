"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, Minus, Play, Plus } from "lucide-react";
import { useFocus } from "@/components/focus/FocusProvider";
import { useT } from "@/lib/i18n";
import { progressText, type HabitLike } from "@/lib/habitActions";
import { itemHue, traitColor } from "@/lib/palette";

/** A habit's colour on the Habits page: its flat icon's colour, else its first trait's. */
export function habitHue(h: { icon: string | null; traits: readonly string[] }): string {
  return itemHue(h) ?? traitColor(null);
}

/**
 * Today's value of a counter or pomodoro habit as a pill. Counter: tapping it turns the pill into
 * a number box with a save (tick) button. Pomodoro: tapping opens a small panel to step the count,
 * type it, or start a focus block on the habit. Reaching the target completes the day; going back
 * under it undoes the day.
 */
export function ProgressPill({
  habit,
  value,
  done,
  busy,
  color,
  onDelta,
  onSet,
  align = "start",
  label,
  focus: canFocus = true,
}: {
  habit: HabitLike;
  value: number;
  done: boolean;
  busy?: boolean;
  color?: string;
  onDelta: (delta: number) => void;
  onSet: (value: number) => void;
  align?: "start" | "end";
  /** Panel title; "today's value" unless another day is being edited. */
  label?: string;
  /** Offer "start focus" on a pomodoro habit (only for today). */
  focus?: boolean;
}) {
  const m = useT();
  const focus = useFocus();
  const [open, setOpen] = useState(false);
  /** The panel opens to the side with room (a pill in a right-hand tile would push it off screen). */
  const [toLeft, setToLeft] = useState(align === "end");
  const [draft, setDraft] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(String(value));
    const r = box.current?.getBoundingClientRect();
    if (r) setToLeft(align === "end" ? r.right - 240 >= 8 : r.left + 240 > window.innerWidth - 8);
    const close = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", close);
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", esc);
    };
  }, [open, value]);

  const typed = Number(draft);
  const valid = draft.trim() !== "" && Number.isInteger(typed) && typed >= 0 && typed <= 100_000;
  const pct = Math.min(100, Math.round((value / habit.targetValue) * 100));
  const stop = (e: React.SyntheticEvent) => {
    // Pills sit inside links to the habit's detail: only the pill acts here.
    e.preventDefault();
    e.stopPropagation();
  };

  if (habit.trackingType === "counter") {
    const save = () => {
      if (valid && typed !== value) onSet(typed);
      setOpen(false);
    };
    return (
      <div ref={box} className="relative inline-flex" style={color ? ({ "--hc": color } as CSSProperties) : undefined} onClick={stop}>
        {open ? (
          <form
            className="progress-edit animate-fade"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
            data-no-swipe
          >
            <input
              autoFocus
              className="progress-edit-input"
              inputMode="numeric"
              pattern="[0-9]*"
              enterKeyHint="done"
              aria-label={label ?? m.habits.enterValue}
              value={draft}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
            />
            <span className="text-[11px] font-semibold opacity-70">/{habit.targetValue}{habit.trackingType === "counter" && habit.unit ? ` ${habit.unit}` : ""}</span>
            <button type="submit" className="progress-edit-save" disabled={busy || !valid} aria-label={m.common.save} title={m.common.save}>
              <Check className="h-3.5 w-3.5" strokeWidth={3} />
            </button>
          </form>
        ) : (
          <button
            type="button"
            className="progress-pill"
            data-on={done}
            aria-label={`${habit.title}: ${progressText(m, habit, value)}`}
            onClick={() => setOpen(true)}
          >
            {done && <Check className="h-3 w-3" strokeWidth={3} />}
            {progressText(m, habit, value)}
          </button>
        )}
      </div>
    );
  }

  return (
    <div ref={box} className="relative inline-flex" style={color ? ({ "--hc": color } as CSSProperties) : undefined} onClick={stop}>
      <button
        type="button"
        className="progress-pill"
        data-on={done}
        aria-expanded={open}
        aria-label={`${habit.title}: ${progressText(m, habit, value)}`}
        onClick={() => setOpen((o) => !o)}
      >
        {done && <Check className="h-3 w-3" strokeWidth={3} />}
        {progressText(m, habit, value)}
      </button>
      {open && (
        <div
          className={`animate-fade absolute top-full z-30 mt-1.5 flex w-60 flex-col gap-2 rounded-2xl border border-line bg-surface p-2.5 shadow-xl ${toLeft ? "right-0" : "left-0"}`}
          role="dialog"
          aria-label={label ?? m.habits.enterValue}
          data-no-swipe
        >
          <div className="meter h-1.5">
            <span className="meter-fill" style={{ width: `${pct}%`, background: "var(--hc-fill, var(--accent))" }} />
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" className="icon-btn" disabled={busy || value <= 0} onClick={() => onDelta(-1)} aria-label={m.habits.minusOne(habit.title)}>
              <Minus className="h-4 w-4" />
            </button>
            <input
              className="input min-w-0 flex-1 py-1 text-center font-semibold tabular-nums"
              inputMode="numeric"
              pattern="[0-9]*"
              aria-label={label ?? m.habits.enterValue}
              value={draft}
              onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                if (valid) {
                  onSet(typed);
                  setOpen(false);
                }
              }}
            />
            <button type="button" className="icon-btn" disabled={busy} onClick={() => onDelta(1)} aria-label={m.habits.addOne(habit.title)}>
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate text-xs text-zinc-500">
              {habit.trackingType === "pomodoro" ? `/${habit.targetValue} × ${habit.pomodoroMinutes}′` : `/${habit.targetValue}${habit.unit ? ` ${habit.unit}` : ""}`}
            </span>
            {habit.trackingType === "pomodoro" && canFocus && (
              <button
                type="button"
                className="icon-btn"
                aria-label={m.habits.startFocus}
                title={m.habits.startFocus}
                onClick={() => {
                  focus.start({ kind: "habit", id: habit.id, title: habit.title }, habit.pomodoroMinutes);
                  setOpen(false);
                }}
              >
                <Play className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              className="icon-btn icon-btn-primary"
              disabled={busy || !valid || typed === value}
              aria-label={m.common.save}
              title={m.common.save}
              onClick={() => {
                onSet(typed);
                setOpen(false);
              }}
            >
              <Check className="h-4 w-4" strokeWidth={3} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
