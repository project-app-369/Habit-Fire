"use client";

import { useEffect } from "react";
import { ChevronDown, Coffee, Pause, Play, SkipForward, Square, Timer } from "lucide-react";
import { formatMinutes } from "@habit-fire/core";
import { useFocus, type FocusPhase } from "./FocusProvider";

export const FOCUS_LENGTHS = [15, 25, 30, 45, 50, 60, 90];

const PHASE_LABEL: Record<FocusPhase, string> = { focus: "Focus", short: "Short break", long: "Long break" };

export function clock(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Circular countdown; the arc empties as the block runs. */
export function TimerRing({ size, stroke, progress, phase, children }: { size: number; stroke: number; progress: number; phase: FocusPhase; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = phase === "focus" ? "var(--ember-orange)" : "var(--inferno-blue)";
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border-slag)" strokeWidth={stroke} />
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
  const { timer, remaining, running, sheetOpen, setSheetOpen } = f;

  useEffect(() => {
    if (!timer) return;
    const base = "Habit Fire";
    document.title = `${clock(remaining)} ${timer.phase === "focus" ? "🍅" : "☕"} · ${base}`;
    return () => {
      document.title = base;
    };
  }, [timer, remaining]);

  // Leave room at the bottom of the page so the mini player never hides the last rows.
  const docked = !!timer;
  useEffect(() => {
    document.body.toggleAttribute("data-focus-dock", docked);
    return () => document.body.removeAttribute("data-focus-dock");
  }, [docked]);

  if (!timer) return null;
  const progress = timer.plannedSec ? remaining / timer.plannedSec : 0;
  const isBreak = timer.phase !== "focus";
  const ready = timer.phase === "focus" && !timer.startedAt;

  return (
    <>
      {!sheetOpen && (
        <div className="animate-rise fixed inset-x-3 bottom-[calc(var(--nav-h)+0.25rem+env(safe-area-inset-bottom))] z-40 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-80">
          <div className="card flex items-center gap-3 px-3 py-2 shadow-2xl shadow-black/60">
            <button type="button" onClick={() => setSheetOpen(true)} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label="Open focus timer">
              <TimerRing size={40} stroke={4} progress={progress} phase={timer.phase}>
                {isBreak ? <Coffee className="h-4 w-4 text-inferno" /> : <Timer className="h-4 w-4 text-ember" />}
              </TimerRing>
              <span className="min-w-0">
                <span className={`block font-mono text-lg font-bold tabular-nums ${isBreak ? "text-inferno" : "text-zinc-100"}`}>{clock(remaining)}</span>
                <span className="block truncate text-[11px] text-zinc-500">
                  {PHASE_LABEL[timer.phase]}
                  {timer.target ? ` · ${timer.target.title}` : ""}
                </span>
              </span>
            </button>
            <button type="button" className="tap rounded-full p-2 text-zinc-300 hover:bg-obsidian" onClick={running ? f.pause : f.resume} aria-label={running ? "Pause" : "Start"}>
              {running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </button>
            <button type="button" className="tap rounded-full p-2 text-zinc-500 hover:bg-obsidian" onClick={f.stop} aria-label="Stop timer">
              <Square className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {sheetOpen && (
        <div className="animate-fade fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center" onClick={() => setSheetOpen(false)}>
          <div
            role="dialog"
            aria-label="Focus timer"
            className="sheet-up card relative flex max-h-dvh w-full flex-col items-center gap-5 rounded-b-none px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4 sm:max-w-md sm:rounded-b-xl sm:pb-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-slag sm:hidden" aria-hidden />
            <div className="flex w-full items-center justify-between">
              <p className={`text-xs font-semibold uppercase tracking-wider ${isBreak ? "text-inferno" : "text-ember"}`}>{PHASE_LABEL[timer.phase]}</p>
              <button type="button" className="tap rounded-md p-1.5 text-zinc-500 hover:text-zinc-200" onClick={() => setSheetOpen(false)} aria-label="Minimise" title="Keep running in the background">
                <ChevronDown className="h-5 w-5" />
              </button>
            </div>

            <p className="max-w-full truncate text-center text-base font-semibold text-zinc-200">{timer.target?.title ?? "Free focus"}</p>

            <TimerRing size={232} stroke={10} progress={progress} phase={timer.phase}>
              <span className={`font-mono text-5xl font-bold tabular-nums ${isBreak ? "text-inferno" : "text-zinc-50"}`}>{clock(remaining)}</span>
              <span className="mt-1 text-xs text-zinc-500">{running ? "running" : ready ? "ready" : "paused"}</span>
            </TimerRing>

            {ready && (
              <div className="thin-scroll flex max-w-full gap-1.5 overflow-x-auto" data-no-swipe>
                {FOCUS_LENGTHS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => f.setMinutes(m)}
                    className={`tap-chip shrink-0 rounded-full border px-3 text-xs ${timer.plannedSec === m * 60 ? "border-ember bg-ember/15 text-ember" : "border-slag text-zinc-400"}`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-4">
              <button type="button" className="btn btn-ghost h-12 w-12 rounded-full p-0" onClick={f.stop} aria-label="Stop">
                <Square className="h-5 w-5" />
              </button>
              <button
                type="button"
                className={`btn h-16 w-16 rounded-full p-0 ${isBreak ? "bg-inferno text-obsidian" : "btn-primary"}`}
                onClick={running ? f.pause : f.resume}
                aria-label={running ? "Pause" : "Start"}
              >
                {running ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7 translate-x-0.5" />}
              </button>
              <button type="button" className="btn btn-ghost h-12 w-12 rounded-full p-0" onClick={f.skip} aria-label={isBreak ? "Skip break" : "Skip to break"}>
                <SkipForward className="h-5 w-5" />
              </button>
            </div>

            <div className="flex w-full items-center justify-between border-t border-slag pt-4 text-xs text-zinc-500">
              <span>
                Run: {"🍅".repeat(Math.min(timer.cycle, 8)) || "no pomodoros yet"}
              </span>
              {f.summary && (
                <span>
                  Today: {f.summary.pomodoros} 🍅 · {formatMinutes(Math.round(f.summary.seconds / 60))}
                </span>
              )}
            </div>
            <p className="-mt-2 text-center text-[11px] text-zinc-600">Stopping after a minute or more still saves the focus time. Full pomodoros count toward the task.</p>
          </div>
        </div>
      )}
    </>
  );
}
