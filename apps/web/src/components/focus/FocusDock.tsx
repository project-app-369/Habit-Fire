"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown, Coffee, Pause, Play, SkipForward, Square, Timer } from "lucide-react";
import { PomodoroRow } from "@/components/ui/PomodoroIcon";
import { MAX_BREAK_MINUTES, MIN_BREAK_MINUTES } from "@habit-fire/core";
import { useT } from "@/lib/i18n";
import { useFocus, type FocusPhase } from "./FocusProvider";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";

export const FOCUS_LENGTHS = [15, 25, 30, 45, 50, 60, 90];
/** Break lengths offered in the timer and in Settings. */
export const BREAK_OPTIONS = numberOptions(numberRange(MIN_BREAK_MINUTES, MAX_BREAK_MINUTES));

export function clock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Circular countdown; the arc empties as the block runs. */
export function TimerRing({
  size,
  stroke,
  progress,
  phase,
  children,
}: {
  size: number;
  stroke: number;
  progress: number;
  phase: FocusPhase;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = phase === "focus" ? "var(--accent)" : "var(--info)";
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border-line)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, progress)))}
          style={{ transition: "stroke-dashoffset 0.3s linear" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

/** Mini player that follows the user across tabs, plus the full-screen focus view. */
export function FocusDock() {
  const f = useFocus();
  const m = useT();
  const PHASE_LABEL = m.focus.phase;
  const formatMinutes = m.common.duration;
  const { timer, remaining, running, sheetOpen, setSheetOpen } = f;
  // The Focus tab draws the timer itself.
  const onFocusTab = usePathname() === "/focus";

  useEffect(() => {
    if (!timer) return;
    const base = "Habit Fire";
    document.title = `${clock(remaining)} · ${PHASE_LABEL[timer.phase]} · ${base}`;
    return () => {
      document.title = base;
    };
  }, [timer, remaining]);

  // Leave room at the bottom of the page so the mini player never hides the last rows.
  const docked = !!timer && !onFocusTab;
  useEffect(() => {
    document.body.toggleAttribute("data-focus-dock", docked);
    return () => document.body.removeAttribute("data-focus-dock");
  }, [docked]);

  if (!timer || onFocusTab) return null;
  const progress = timer.plannedSec ? remaining / timer.plannedSec : 0;
  const isBreak = timer.phase !== "focus";
  const ready = timer.phase === "focus" && !timer.startedAt;

  return (
    <>
      {!sheetOpen && (
        <div className="animate-rise fixed inset-x-3 bottom-[calc(var(--nav-h)+0.25rem+env(safe-area-inset-bottom))] z-40 sm:inset-x-auto sm:right-6 sm:w-80">
          <div className="card flex items-center gap-3 px-3 py-2 shadow-xl">
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
              aria-label={m.focus.openTimer}
            >
              <TimerRing size={40} stroke={4} progress={progress} phase={timer.phase}>
                {isBreak ? <Coffee className="h-4 w-4 text-info" /> : <Timer className="h-4 w-4 text-accent" />}
              </TimerRing>
              <span className="min-w-0">
                <span className={`block font-mono text-lg font-bold tabular-nums ${isBreak ? "text-info" : "text-zinc-100"}`}>{clock(remaining)}</span>
                <span className="block truncate text-[11px] text-zinc-500">
                  {PHASE_LABEL[timer.phase]}
                  {timer.target ? ` · ${timer.target.title}` : ""}
                </span>
              </span>
            </button>
            <button
              type="button"
              className="tap rounded-full p-2 text-zinc-300 hover:bg-base"
              onClick={running ? f.pause : f.resume}
              aria-label={running ? m.focus.pause : m.focus.start}
            >
              {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </button>
            <button type="button" className="tap rounded-full p-2 text-zinc-500 hover:bg-base" onClick={f.stop} aria-label={m.focus.stopTimer}>
              <Square className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {sheetOpen && (
        <div
          className="animate-fade fixed inset-0 z-[60] flex items-end justify-center bg-zinc-50/30 backdrop-blur-sm sm:items-center"
          onClick={() => setSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-label={m.focus.dialog}
            className="sheet-up card relative flex max-h-dvh w-full flex-col items-center gap-5 rounded-b-none px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4 sm:max-w-md sm:rounded-b-xl sm:pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-line sm:hidden" aria-hidden />
            <div className="flex w-full items-center justify-between">
              <p className={`text-xs font-semibold uppercase tracking-wider ${isBreak ? "text-info" : "text-accent"}`}>{PHASE_LABEL[timer.phase]}</p>
              <button type="button" className="icon-btn" onClick={() => setSheetOpen(false)} aria-label={m.focus.minimise} title={m.focus.keepRunning}>
                <ChevronDown className="h-5 w-5" />
              </button>
            </div>

            <p className="max-w-full truncate text-center text-[1rem] font-semibold text-zinc-200">{timer.target?.title ?? m.focus.freeFocus}</p>

            <TimerRing size={232} stroke={10} progress={progress} phase={timer.phase}>
              <span className={`font-mono text-5xl font-bold tabular-nums ${isBreak ? "text-info" : "text-zinc-50"}`}>{clock(remaining)}</span>
              <span className="mt-1 text-xs text-zinc-500">{running ? m.focus.running : ready ? m.focus.ready : m.focus.paused}</span>
            </TimerRing>

            {ready && (
              <WheelPicker
                orientation="horizontal"
                ariaLabel={m.focus.length}
                unit={m.common.min}
                className="w-full max-w-xs"
                value={Math.round(timer.plannedSec / 60)}
                options={numberOptions(numberRange(5, 120, 5, [Math.round(timer.plannedSec / 60)]))}
                onChange={(m) => f.setMinutes(m)}
              />
            )}

            {(ready || timer.phase === "short") && (
              <div className="flex w-full max-w-xs flex-col items-center gap-1">
                <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
                  <Coffee className="h-3.5 w-3.5 text-info" aria-hidden /> {m.focus.breakLength}
                </span>
                <WheelPicker
                  orientation="horizontal"
                  ariaLabel={m.focus.breakLength}
                  unit={m.common.min}
                  className="w-full"
                  value={f.breakMinutes}
                  options={BREAK_OPTIONS}
                  onChange={(v) => f.setBreakMinutes(v)}
                />
              </div>
            )}

            <div className="flex items-center gap-4">
              <button type="button" className="btn btn-ghost h-12 w-12 rounded-full p-0" onClick={f.stop} aria-label={m.focus.stop}>
                <Square className="h-5 w-5" />
              </button>
              <button
                type="button"
                className={`btn h-16 w-16 rounded-full p-0 ${isBreak ? "bg-info text-base" : "btn-primary"}`}
                onClick={running ? f.pause : f.resume}
                aria-label={running ? m.focus.pause : m.focus.start}
              >
                {running ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7 translate-x-0.5" />}
              </button>
              <button
                type="button"
                className="btn btn-ghost h-12 w-12 rounded-full p-0"
                onClick={f.skip}
                aria-label={isBreak ? m.focus.skipBreak : m.focus.skipToBreak}
              >
                <SkipForward className="h-5 w-5" />
              </button>
            </div>

            <div className="flex w-full items-center justify-between border-t border-line pt-4 text-xs text-zinc-500">
              <span className="inline-flex items-center gap-1">
                {m.focus.run(timer.cycle)} {timer.cycle > 0 && <PomodoroRow n={timer.cycle} />}
              </span>
              {f.summary && <span>{m.focus.todayLine(f.summary.pomodoros, formatMinutes(Math.round(f.summary.seconds / 60)))}</span>}
            </div>
            <p className="-mt-2 text-center text-[11px] text-zinc-600">{m.focus.note}</p>
          </div>
        </div>
      )}
    </>
  );
}
